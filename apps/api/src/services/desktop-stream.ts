import { randomBytes } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import { connect } from 'node:net';
import type { Duplex } from 'node:stream';
import { Router, static as serveStatic } from 'express';
import { dirname, resolve } from 'node:path';
import { desktopViewerHtml } from './desktop-viewer';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { WorkspaceAccess, workspaceAccess } from './workspace-access';

function trustedRequest(req: IncomingMessage) {
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  if (!origin) return !site || site === 'none'; // Local API clients.
  try {
    const allowed = (process.env.DESKTOP_ALLOWED_ORIGINS || '').split(',').map((value) => value.trim());
    return site === 'same-origin' || new URL(origin).host === req.headers.host || allowed.includes(origin);
  } catch { return false; }
}

export function createDesktopStream(options: {
  host?: string; controlPort?: number; viewPort?: number; access?: WorkspaceAccess;
} = {}) {
  const host = options.host ?? process.env.WORKSPACE_DESKTOP_HOST ?? 'multi-agent-workspace';
  const access = options.access ?? workspaceAccess;
  const tickets = new Map<string, { control: boolean; expires: number; origin?: string }>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024, perMessageDeflate: false });
  const router = Router();

  router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    // The public viewer shell is safe to navigate to from a native WebView or
    // an external link. Its session requests still require a trusted origin.
    if (!(req.method === 'GET' && req.path === '/viewer') && !trustedRequest(req)) {
      return res.status(403).json({ error: 'desktop.forbidden' });
    }
    next();
  });
  router.get('/', (_req, res) => res.json({ controlled: access.controlled, width: 1440, height: 900 }));
  router.get('/viewer', (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'self'");
    res.type('html').send(desktopViewerHtml(req.query.lang === 'zh-CN' ? 'zh-CN' : 'en'));
  });
  router.use('/client', serveStatic(resolve(dirname(require.resolve('@novnc/novnc')), '..'), { index: false, dotfiles: 'deny' }));
  router.post('/sessions', (req, res) => {
    if (typeof req.body?.control !== 'boolean') return res.status(400).json({ error: 'desktop.invalidRequest' });
    if (req.body.control && access.busy) return res.status(409).json({ error: 'desktop.busy' });
    for (const [key, ticket] of tickets) if (ticket.expires <= Date.now()) tickets.delete(key);
    if (tickets.size >= 100) return res.status(429).json({ error: 'desktop.busy' });
    const token = randomBytes(32).toString('hex');
    tickets.set(token, { control: req.body.control, expires: Date.now() + 30_000, origin: req.headers.origin });
    res.status(201).json({ path: `/api/desktop/stream?ticket=${token}` });
  });

  function reject(socket: Duplex, status: string) {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }
  function attach(server: Server) {
    server.on('upgrade', (req, socket, head) => {
      const url = new URL(req.url || '/', 'http://localhost');
      if (url.pathname !== '/api/desktop/stream') return reject(socket, '404 Not Found');
      const token = url.searchParams.get('ticket') || '';
      const ticket = tickets.get(token);
      tickets.delete(token); // Single-use, including failed upgrades.
      // The HTTP ticket request already validated the frontend origin. Compare
      // against that origin here: WebSocket requests/proxies need not preserve
      // the same Fetch Metadata headers or Host as their HTTP counterpart.
      if (!ticket || ticket.expires <= Date.now() || req.headers.origin !== ticket.origin) {
        return reject(socket, '403 Forbidden');
      }
      if (ticket.control) {
        try { access.acquire(token); }
        catch { return reject(socket, '409 Conflict'); }
      }
      let upgraded = false;
      socket.once('close', () => { if (!upgraded) access.release(token); });
      try {
        wss.handleUpgrade(req, socket, head, (ws) => {
          upgraded = true;
          const tcp = connect({ host, port: ticket.control ? (options.controlPort ?? 5900) : (options.viewPort ?? 5901) });
          const stream = createWebSocketStream(ws);
          let alive = true;
          let closed = false;
          const cleanup = () => {
            if (closed) return;
            closed = true;
            clearInterval(heartbeat);
            // Stop forwarding input before returning control to an Agent.
            tcp.destroy();
            stream.destroy();
            access.release(token);
          };
          const heartbeat = setInterval(() => {
            if (!alive) { ws.terminate(); cleanup(); return; }
            alive = false;
            ws.ping();
          }, 15_000);
          heartbeat.unref();
          ws.on('pong', () => { alive = true; });
          ws.on('close', cleanup);
          ws.on('error', cleanup);
          stream.on('error', () => { ws.terminate(); cleanup(); });
          tcp.setTimeout(10_000);
          tcp.once('connect', () => { tcp.setTimeout(0); tcp.pipe(stream).pipe(tcp); });
          tcp.on('timeout', () => { ws.close(1011, 'Desktop unavailable'); cleanup(); });
          tcp.on('error', () => { ws.close(1011, 'Desktop unavailable'); cleanup(); });
          tcp.on('close', () => { ws.close(); cleanup(); });
          stream.on('close', cleanup);
        });
      } catch { access.release(token); socket.destroy(); }
    });
  }

  return { router, attach, close: () => { for (const client of wss.clients) client.terminate(); wss.close(); tickets.clear(); } };
}
