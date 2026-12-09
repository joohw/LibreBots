# Agent desktop

The workspace image includes XFCE, Chromium, a terminal, Chinese fonts, and a
1440×900 virtual display (`DISPLAY=:99`). All bots and channels share the existing
`multi-agent-workspace` computer and `/workspace` bind mount. This is a shared
computer, not a separate desktop per bot or channel.

Build and start the workspace and API, then rebuild/restart the Web service:

```sh
docker compose up -d --build agent-workspace api
docker compose --profile web up -d --build web
```

For local Web development, restart Vite after updating its WebSocket proxy. The
Electron application loads the same Web UI and automatically gets the desktop
viewer. Open a chat and click **Desktop** in the header.

The viewer connects through `/api/desktop/stream` using a single-use ticket valid
for 30 seconds. Proxies must forward WebSocket Upgrade requests on this route.
HTTP and WebSocket traffic should share the same frontend origin. If a proxy
changes Host and strips Sec-Fetch-Site, configure `DESKTOP_ALLOWED_ORIGINS` with
the exact frontend origins. HTTPS frontends automatically use WSS.

Two internal x11vnc listeners export the same display: 5901 enforces view-only
access and 5900 accepts input. Neither port is published to the host. The API
bridges WebSocket to TCP with backpressure. Deploy the API and workspace on a
trusted private network and protect external access using your authenticated
reverse proxy; this feature does not add user accounts to LibreBots.

Taking control grants one live connection exclusive access. Acquisition fails
while an Agent workspace tool is running or another viewer has control. New
Agent terminal and computer calls are blocked until that connection closes.
Closing the viewer, returning control, or a failed heartbeat releases ownership.
Other viewers continue watching. Agent thinking and unrelated tools continue.
Already launched GUI apps keep running; background automation launched through
an unrestricted shell cannot be suspended by this tool-call gate.

Agents get the `computer` MCP tool for screenshots, mouse movement/clicks,
scrolling, text paste, and key combinations. Each action returns an image of the
same streamed desktop. Models must support image tool results. Shell commands
also inherit `DISPLAY=:99`; launch GUI apps there when needed. Chromium uses
`--no-sandbox` inside the workspace container, which is the execution boundary.
Only `/workspace` persists by default; browser profiles and desktop settings
reset when the container is recreated.

Checks:

```sh
npm run build --workspace @multi-agent/api
node --test apps/api/tests/desktop-stream.test.cjs
npm run build --workspace @multi-agent/web
docker compose exec agent-workspace xdpyinfo -display :99
```
