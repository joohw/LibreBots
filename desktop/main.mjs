import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, session } from 'electron';

const address = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const defaultAddress = 'http://127.0.0.1:5173';
const guideURL = new URL('./connect.html', import.meta.url);
const guidePreload = fileURLToPath(new URL('./connect-preload.cjs', import.meta.url));
const hasOverlay = process.platform !== 'darwin';
const titleBarCSS = readFileSync(new URL('./title-bar.css', import.meta.url), 'utf8')
  + (hasOverlay ? '' : '\n:root { --desktop-leading-controls: 80px; }');

function appWindowOptions() {
  return {
    width: 1280,
    height: 800,
    title: 'LibreBots',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    ...(hasOverlay && {
      titleBarOverlay: { color: '#00000000', symbolColor: '#818181', height: 34 },
    }),
  };
}

function styleAppWindow(window) {
  window.on('page-title-updated', event => event.preventDefault());
  window.webContents.on('dom-ready', () => {
    void window.webContents.insertCSS(titleBarCSS).catch(error => console.error(error.message));
  });
}

function isChannelWindow(url) {
  return /^\/channels\/[^/]+\/?$/.test(new URL(url).pathname);
}

function parseServerURL(value) {
  if (typeof value !== 'string') return null;
  const url = URL.parse(value);
  return url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url : null;
}

function serverSettingsPath() {
  return join(app.getPath('userData'), 'librebots-server.json');
}

function savedAddress() {
  try {
    return JSON.parse(readFileSync(serverSettingsPath(), 'utf8')).address;
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error.message);
  }
}

function rememberServer(server) {
  const path = serverSettingsPath();
  const temporaryPath = `${path}.${process.pid}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify({ address: server.href }));
  renameSync(temporaryPath, path);
}

let serverOrigin;
app.on('web-contents-created', (_event, contents) => {
  const isServerURL = value => serverOrigin !== undefined && parseServerURL(value)?.origin === serverOrigin;
  contents.setWindowOpenHandler(({ url }) => {
    if (!isServerURL(url)) return { action: 'deny' };
    return isChannelWindow(url)
      ? { action: 'allow', overrideBrowserWindowOptions: appWindowOptions() }
      : { action: 'allow' };
  });
  contents.on('did-create-window', (window, { url }) => {
    if (isChannelWindow(url)) styleAppWindow(window);
  });
  contents.on('will-navigate', event => {
    if (!isServerURL(event.url)) event.preventDefault();
  });
  contents.on('will-redirect', event => {
    if (event.isMainFrame && !isServerURL(event.url)) event.preventDefault();
  });
});

async function connect(owner, server) {
  serverOrigin = server.origin;
  const window = new BrowserWindow({
    ...appWindowOptions(),
    ...owner.getNormalBounds(),
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  styleAppWindow(window);
  const cancel = () => {
    if (!window.isDestroyed()) window.destroy();
  };
  owner.once('closed', cancel);

  try {
    await window.loadURL(server.href);
  } catch (error) {
    cancel();
    return `无法连接服务器（${error.code ?? '页面加载失败'}）。请检查地址和服务器状态后重试。`;
  } finally {
    owner.off('closed', cancel);
  }
  window.setBounds(owner.getNormalBounds());
  if (owner.isMaximized()) window.maximize();
  if (owner.isFullScreen()) window.setFullScreen(true);
  window.show();
  owner.destroy();
}

const invalidAddress = '请输入不含用户名或密码的 HTTP 或 HTTPS 地址。';
let guide;
let connecting = false;

async function start() {
  const owner = new BrowserWindow({
    ...appWindowOptions(),
    show: false,
    webPreferences: { preload: guidePreload, sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  guide = owner;
  owner.once('closed', () => { guide = undefined; });
  owner.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  owner.webContents.on('will-navigate', event => event.preventDefault());

  const configured = address || process.env.LIBREBOTS_URL || savedAddress();
  const server = parseServerURL(configured);
  const error = server ? await connect(owner, server) : configured ? invalidAddress : undefined;
  if (owner.isDestroyed()) return;
  await owner.loadFile(fileURLToPath(guideURL), {
    query: { address: server?.href ?? defaultAddress, error: error ?? '' },
  });
  if (!owner.isDestroyed()) owner.show();
}

ipcMain.handle('connect-server', async (event, value) => {
  const owner = guide;
  if (!owner || event.sender !== owner.webContents || !event.senderFrame) return;
  const frameURL = new URL(event.senderFrame.url);
  frameURL.search = '';
  if (event.senderFrame !== owner.webContents.mainFrame || frameURL.href !== guideURL.href) return;
  const server = parseServerURL(value);
  if (!server) return invalidAddress;
  if (connecting) return '正在连接服务器。';
  connecting = true;
  try {
    const error = await connect(owner, server);
    if (error) return error;
    try {
      rememberServer(server);
    } catch (error) {
      console.error(`无法记住服务器地址：${error.message}`);
    }
  } finally {
    connecting = false;
  }
});

app.on('activate', () => {
  if (app.isReady() && BrowserWindow.getAllWindows().length === 0) void start();
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  return start();
});
