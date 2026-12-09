# LibreBots

A self-hosted multi-agent control plane that enables collaborative bot systems with pluggable runtimes, Magpie LLM gateway integration, and channel-based communication.

一个自托管的多智能体控制平面，支持可插拔运行时、Magpie LLM 网关集成和基于频道的协作通信。

## Current Status: Phase A (Technical MVP)

**Focus**: Core APIs, message bus, Docker orchestration, Magpie integration, OpenCode adapter, minimal debug UI.

This is a **technical foundation** for acceptance testing. Polished UI, animations, and advanced prompts are **Phase B/C** (future work).

## Features / 特性

### Phase A (Current - Technical MVP)
- **REST API** - Complete OpenAPI spec for roles, bots, channels, messages
- **Role-Based Bots** - Each bot has a defined persona/role
- **Channel Collaboration** - Bots join channels and communicate via @mentions
- **Pluggable Runtimes** - Echo (implemented), OpenCode (implemented), stubs for Claude Code/Codex/Pi
- **Magpie Integration** - Built-in Magpie gateway; reuses host config to avoid re-entering API keys
- **Docker Native** - Everything runs in Docker with isolated bot workspaces
- **Security** - Bots never hold raw API keys; only Magpie gateway credentials
- **Message Bus** - Redis Streams for reliable @mention-gated delivery
- **Debug UI** - Minimal utilitarian web console to exercise APIs (create/start/chat)

### Phase B (Future - LAN/Mobile UI)
- Polished Grok-Bot-like UI for LAN and mobile clients
- Real-time WebSocket/SSE message delivery
- Responsive design for mobile devices

### Phase C (Future - Enhancements)
- Animation and character personality
- Advanced prompt tuning and tool optimization
- Bot pool reuse and scaling optimizations

---

## Quick Start / 快速开始

### Prerequisites / 前置要求

- Docker Desktop installed (Windows, Mac, or Linux)
- Docker Desktop 已安装 (Windows, Mac 或 Linux)

### 1. Clone and Setup / 克隆和设置

```bash
# Clone the repository
git clone https://github.com/joohw/LibreBots.git`ncd LibreBots

# Copy environment file
cp .env.example .env
```

### 2. Start the Platform / 启动平台

```bash
# Build the echo runtime first
cd deploy
chmod +x build-echo-runtime.sh
./build-echo-runtime.sh
cd ..

# Start the headless platform and its API
docker compose up -d

# Optional: serve the Web UI and proxy /api to the API service
docker compose --profile web up -d --build web

# Check logs
docker compose logs -f
```

Services will be available at:
服务将在以下地址可用：

- **Web UI** (optional): http://localhost:5173
- **API**: http://localhost:3000
- **Magpie Web**: http://localhost:3430
- **Magpie Gateway**: http://localhost:3425

可以在浏览器或 [Electron 桌面端](desktop/README.md) 打开 Web 地址。[Expo 客户端](expo/README.md) 的原生频道列表和聊天通过 API 连接服务器。客户端关闭后，服务器上的 Bot、定时任务和 API 继续运行。

聊天顶部的“桌面”可以观看共享工作容器中的 XFCE 桌面，并取得或交还键鼠控制权。桌面包含 Chromium、终端和文件管理器；Agent 的 `computer` 工具操作同一个画面。首次使用需重建工作容器，详见[远程桌面部署说明](deploy/DESKTOP.md)。

首次打开 Web UI 会进入 `/setup`：选择语言，通过 Codex / ChatGPT、Claude 或 Gemini 订阅登录，或添加 API Key。每个接入右侧显示模型数量，可展开查看模型名称和 ID。完成设置时自动验证可用模型，优先复用上次验证过的模型。订阅授权、回调地址提交和 API Key 保存复用 Magpie 的管理接口；原始凭证由 Magpie 保管。验证成功后进入控制台，完成状态保存在数据库并由所有设备共享。之后可从模型设置中的“账户与模型配置”再次打开此页。

On first launch, `/setup` offers language selection and a list of all added connections. Use **Add connection** to add Codex / ChatGPT, Claude or Gemini subscriptions, or API keys for OpenAI-compatible, Responses, Anthropic and Gemini APIs. Each connection shows a model count and expands to list its model names and IDs. Finishing setup automatically verifies an available model, preferring the previously verified one. Magpie handles OAuth, callback validation and credential storage. All connections are retained and completion is shared across devices. Model settings links back to account setup afterward.

账户配置需要服务端专用的 `MAGPIE_ADMIN_KEY`。在 Magpie 创建单独的网关密钥，用 `magpie gateway-key admin <id> local` 授予管理权限，并用 `magpie gateway-key models <id> none` 关闭它的模型调用权限。若 API 与 Magpie 位于不同主机或容器网络，按 Magpie 的连接要求将该专用密钥的管理范围设为 `any`。将密钥写入服务器 `.env` 后重建 API 容器；它不会发送到前端。模型调用使用独立的 `MAGPIE_GATEWAY_KEY`，需要允许调用所选模型。

“添加接入”也提供 OpenRouter、OpenCode Go 和火山方舟的独立入口，直接复用 Magpie 的供应商预设。火山方舟需要明确选择按量付费、Coding Plan 或 Agent Plan，接口地址和默认模型按所选服务从 Magpie 读取；可手动填写模型 ID 或已有推理接入点 ID。其余兼容服务可使用“自定义 API Key”。

`SETUP_ALLOWED_ORIGINS` 可配置代理后允许访问账户配置的前端来源（逗号分隔完整 URL）；同源请求默认可用。后端只开放引导所需的操作，不代理任意 Magpie 管理路径。

### 3. Configure Magpie / 配置 Magpie

Before OpenCode bots can make LLM calls, configure Magpie:
在 OpenCode 机器人可以进行 LLM 调用之前，需要配置 Magpie：

1. Open Magpie web UI: http://localhost:3430
   打开 Magpie 网页界面：http://localhost:3430

2. Add your LLM providers (OpenAI, Anthropic, etc.)
   添加您的 LLM 提供商（OpenAI、Anthropic 等）

3. Create a gateway key:
   创建网关密钥：
   - Go to Gateway → Gateway keys
   - Click "Add Gateway Key"
   - Copy the generated key

4. Update docker-compose.yml with the gateway key:
   使用网关密钥更新 docker-compose.yml：
   ```yaml
   api:
     environment:
       MAGPIE_GATEWAY_KEY: your-gateway-key-here
   ```

5. Restart the API service:
   重启 API 服务：
   ```bash
   docker compose restart api
   ```

### 4. Demo Walkthrough / 演示流程

#### Create a Role / 创建角色

1. Open Web UI: http://localhost:5173
2. Go to "Roles" page (default)
3. Create a role:
   - **Name**: Code Reviewer
   - **Persona**: You are a helpful code review assistant. You provide constructive feedback on code quality.

#### Create Bots / 创建机器人

1. Go to "Bots" page
2. Create an Echo bot:
   - **Name**: EchoBot
   - **Role**: Code Reviewer
   - **Runtime**: Echo
3. Create another bot:
   - **Name**: TestBot
   - **Role**: Code Reviewer
   - **Runtime**: Echo

#### Create a Channel / 创建频道

1. Go to "Channels" page
2. Create a channel:
   - **Name**: code-review
3. Add both bots to the channel:
   - Select "code-review" channel
   - Add "EchoBot"
   - Add "TestBot"

#### Start Bots / 启动机器人

1. Go back to "Bots" page
2. Click "Start" on both bots
3. Wait for status to change to "running"
4. Check health to verify they're operational

#### Chat with @Mentions / 使用 @提及 聊天

1. Go to "Channels" page
2. Click "Open Chat" on the "code-review" channel
3. Copy a bot's ID from the members list
4. Send a message mentioning the bot:
   ```
   @<bot-id> Hello! Can you help me review this code?
   ```
5. Watch the bot echo back your message!

**Note**: Only mentioned bots receive and respond to messages.
**注意**：只有被提及的机器人才会接收和响应消息。

---

## Scheduled Bot tasks / Bot 定时任务

打开 **设置 → 定时任务** 选择 Bot 和频道，或在该频道直接要求指定 Bot 管理自己的任务。提示词应包含每次执行所需的完整信息。API 使用 [定时任务接口](./api-spec.yaml)。

- 单次任务使用带 UTC 偏移的时间戳，例如 `2027-01-01T09:00:00+08:00`。周期任务使用五字段 Cron 和 IANA 时区，例如 `0 9 * * 1-5` 配合 `Asia/Shanghai`。周期计算沿用该时区的夏令时规则。数据库按绝对时间保存触发点。
- 网页关闭后，API 常驻进程继续调度。API 停机后，过期的单次任务在恢复时补跑。周期任务合并停机期间错过的触发点，执行一次最早尚未处理的到期项，再推进到当前时间之后的下一次。
- 暂停或移除任务会取消尚未认领的执行。已开始的执行可以完成并投递。恢复周期任务从下一次未来触发开始，恢复已过期且尚未触发的单次任务会立即补跑。
- 执行记录单独显示 Agent 和结果投递状态。可恢复失败分阶段最多尝试三次。进程在 Agent 完成与保存输出之间退出时，租约恢复可能重跑该 Agent，任务提示词应考虑外部副作用。频道消息与投递状态在同一数据库事务中提交。
- 定时任务使用 Echo、Codex、Claude Code 和 OpenCode 的消息驱动执行方式。Bot 必须有目标频道权限。调度与聊天共享单个 API 进程的频道队列。

## Architecture / 架构

### Components / 组件

```
┌─────────────────────────────────────────────────────────────┐
│                        Web Console                           │
│                    (React + Vite)                            │
└──────────────────────┬──────────────────────────────────────┘
                       │ HTTP
┌──────────────────────▼──────────────────────────────────────┐
│                     API / Orchestrator                       │
│          (Express + Docker API + Redis Streams)              │
└──┬─────────────┬────────────────┬──────────────────────────┘
   │             │                │
   │ DB          │ Message Bus    │ Container Mgmt
   ▼             ▼                ▼
┌──────┐    ┌────────┐    ┌──────────────────────────────────┐
│ Postgres│  │ Redis  │    │   Bot Containers                 │
│         │  │Streams │    │  ┌────────┐  ┌──────────────┐   │
│ Roles   │  │        │    │  │ Echo   │  │  OpenCode    │   │
│ Bots    │  │Channel │    │  │Runtime │  │  Runtime     │   │
│Channels │  │Messages│    │  └────────┘  └──────────────┘   │
│Messages │  └────────┘    │                                  │
└─────────┘                │  Each has own workspace volume   │
                           └──────────────────────────────────┘
                                        │
                                        │ LLM Gateway
                                        ▼
                                   ┌──────────┐
                                   │  Magpie  │
                                   │ Gateway  │
                                   └────┬─────┘
                                        │
                                        ▼
                                  LLM Providers
```

### Design Principles / 设计原则

1. **Control Plane / Data Plane Separation**
   - API orchestrates; bots execute
   - Bots don't communicate directly
   - All collaboration via message bus

2. **Security by Design**
   - Bots never hold raw vendor API keys
   - Only Magpie gateway credentials in containers
   - Secrets redacted in logs

3. **Isolation**
   - Each bot runs in its own container
   - Each bot has its own workspace volume
   - Runtime adapters enforce boundaries

4. **@Mention Gating**
   - Messages only delivered to mentioned bots
   - No broadcast/always-on bots in MVP
   - Explicit collaboration model

---

## Runtime Adapters / 运行时适配器

### Echo (Implemented)

Simple test bot that echoes back messages when mentioned.

**Use Case**: Testing channel membership and message routing.

### OpenCode (Implemented)

Integration with [OpenCode](https://github.com/anomalyco/opencode) coding assistant.

**Docker Image**: `ghcr.io/anomalyco/opencode:2.4.3`

**Configuration**:
- Requires model binding to Magpie gateway
- Uses Magpie's OpenAI-compatible endpoint
- Graceful degradation if no gateway key configured

**Health Check**: Reports degraded status if Magpie not configured.

### Planned Runtimes (Stubs)

- **Claude Code**: Anthropic's coding agent
- **Codex**: OpenAI's code model
- **Pi** ([earendil-works/pi](https://github.com/earendil-works/pi)): Another coding assistant

Stubs exist in the codebase; implementation requires adapter development.

---

## API Reference / API 参考

### Roles

- `POST /api/roles` - Create a role
- `GET /api/roles` - List all roles
- `GET /api/roles/:id` - Get role by ID

### Model Bindings

- `POST /api/model-bindings` - Create a model binding
- `GET /api/model-bindings` - List all bindings

### Bots

- `POST /api/bots` - Create a bot
- `GET /api/bots` - List all bots
- `GET /api/bots/:id` - Get bot by ID
- `POST /api/bots/:id/start` - Start a bot
- `POST /api/bots/:id/stop` - Stop a bot
- `GET /api/bots/:id/health` - Check bot health

### Channels

- `POST /api/channels` - Create a channel
- `GET /api/channels` - List all channels
- `GET /api/channels/:id` - Get channel by ID
- `POST /api/channels/:id/members` - Add bot to channel
- `GET /api/channels/:id/members` - List channel members
- `POST /api/channels/:id/messages` - Post a message
- `GET /api/channels/:id/messages` - Get channel messages

---

## Development / 开发

### Project Structure / 项目结构

```
LibreBots/
├── apps/
│   ├── api/              # Express API + orchestrator
│   └── web/              # React web console
├── packages/
│   ├── shared/           # Shared types and schemas
│   └── database/         # Database client and repos
├── runtimes/
│   ├── echo/             # Echo bot runtime
│   └── opencode/         # (uses upstream image)
├── deploy/
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   └── build-echo-runtime.sh
├── docker-compose.yml
└── README.md
```

### Building / 构建

```bash
# Build all packages
npm run build

# Build specific workspace
npm run build --workspace=@multi-agent/api

# Build echo runtime
cd deploy && ./build-echo-runtime.sh
```

### Testing / 测试

See `deploy/smoke-test.sh` for curl-based smoke tests.

---

## Windows Host Deployment

For deployment on Windows host at `D:\multi-agent-server` using existing Magpie config:

**See [DEPLOYMENT.md](./DEPLOYMENT.md) for complete Windows-specific setup instructions.**

Key points:
- Mounts host Magpie config at `%USERPROFILE%\.config\magpie` (preserves existing providers)
- No need to re-enter API keys
- Configurable bind addresses for future LAN/mobile access
- Detailed volume mount and environment variable reference

## Troubleshooting / 故障排除

### Bots Won't Start

1. Check if echo runtime image exists:
   ```bash
   docker images | grep echo-runtime
   ```
   If missing, run `deploy/build-echo-runtime.sh` (or `.cmd` on Windows)

2. Check API logs:
   ```bash
   docker compose logs api
   ```

### OpenCode Bot Degraded

The bot is running but can't make LLM calls:

1. Verify Magpie is running:
   ```bash
   curl http://localhost:3425/health
   ```

2. Check if gateway key is configured:
   ```bash
   docker compose exec api env | grep MAGPIE_GATEWAY_KEY
   ```

3. Create a model binding in the Web UI
4. Verify Magpie has providers configured (open http://localhost:3430)

### Messages Not Delivered

1. Verify bot is a member of the channel
2. Ensure bot is mentioned with `@<bot-id>`
3. Check bot is in "running" status
4. Check Redis connection:
   ```bash
   docker compose logs redis
   ```

### Magpie Config Not Found (Windows)

If using host config mount:

1. Verify `.env` has: `MAGPIE_HOST_CONFIG_PATH=C:/Users/<Username>/.config/magpie`
2. Check path exists: `dir "%USERPROFILE%\.config\magpie"`
3. Ensure docker-compose.yml uses `${MAGPIE_HOST_CONFIG_PATH}:/config`

---

## AI 图片与文件消息

AI 可通过频道 MCP 工具 `send_channel_files` 发送工作区文件，支持图片、图表、截图和普通附件：

```json
{"paths":["/workspace/chart.png"],"content":"这是生成的图表"}
```

文件会以 Bot 身份保存为当前频道的一条消息；图片直接预览，其他文件可下载，刷新后仍可读取。支持 Codex、Claude Code 和 OpenCode 的频道 MCP 工具链。文件必须位于 `/workspace`，最多 6 个，单个不超过 6 MB、合计不超过 12 MB。网络图片先下载至工作区，再调用此工具。`computer` 返回的截图包含已保存的路径，AI 需要调用发送工具才能把它交付给用户。

实现参考 OpenBot 的 [`attach_files_to_response`](https://github.com/nightly-labs/openbot/blob/main/src/backend/agent/attachment-gateway.ts) 文件交付机制。

可用本地 Docker 工作区和 PostgreSQL 执行集成验证：设置 `CHANNEL_FILES_TEST_DB=1`，编译 API 后运行 `node --test apps/api/tests/channel-files.test.cjs`。测试创建并清理独立数据库。

## Production Considerations / 生产考虑

For production deployment:

1. **Change default passwords** in `.env`
2. **Use a reverse proxy** (nginx, Caddy) for TLS
3. **Persist Magpie config** with a bind mount instead of volume
4. **Set up monitoring** for containers and message queues
5. **Enable Magpie authentication** beyond the web key
6. **Use Docker secrets** for sensitive env vars
7. **Implement bot pool reuse** for cost efficiency

---

## License / 许可证

MIT License

---

## Credits / 致谢

- [Magpie](https://github.com/yetone/magpie) by yetone - LLM gateway
- [OpenCode](https://github.com/anomalyco/opencode) by anomalyco - Coding assistant runtime
- Inspired by Grok Build's Cloud Agent architecture
