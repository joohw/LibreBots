# Quick Start Guide / 快速入门指南

This guide will get you running the Multi-Agent Platform in 10 minutes.

本指南将帮助您在 10 分钟内运行多智能体平台。

## Step 1: Prerequisites / 第 1 步：前置条件

✅ **Windows with Docker Desktop** installed and running
✅ **Windows 安装并运行 Docker Desktop**

or / 或

✅ **Mac/Linux with Docker** installed and running
✅ **Mac/Linux 安装并运行 Docker**

Verify Docker is running:
验证 Docker 正在运行：

```bash
docker --version
docker compose version
```

## Step 2: Clone and Setup / 第 2 步：克隆并设置

```bash
git clone <your-repo-url>
cd multi-agent-platform

# Copy environment template
cp .env.example .env
```

## Step 3: Build Echo Runtime / 第 3 步：构建 Echo 运行时

The echo bot runtime must be built first:
必须首先构建 echo 机器人运行时：

```bash
# On Mac/Linux:
cd deploy
chmod +x build-echo-runtime.sh
./build-echo-runtime.sh
cd ..

# On Windows (PowerShell):
cd deploy
docker build -f ../runtimes/echo/Dockerfile -t multi-agent/echo-runtime:latest ../runtimes/echo
cd ..
```

## Step 4: Start All Services / 第 4 步：启动所有服务

```bash
docker compose up -d
```

This starts:
这将启动：
- PostgreSQL database
- Redis message bus
- Magpie LLM gateway
- API orchestrator
- Web console

**Wait 30 seconds** for services to initialize.
**等待 30 秒**让服务初始化。

Check status:
检查状态：

```bash
docker compose ps
```

All services should be "Up" or "Up (healthy)".

View logs:
查看日志：

```bash
docker compose logs -f
```

## Step 5: Open Web Console / 第 5 步：打开 Web 控制台

Open your browser:
打开浏览器：

**http://localhost:5173**

You should see the Multi-Agent Platform web interface.

## Step 6: Create Your First Bot / 第 6 步：创建第一个机器人

### 6.1 Create a Role

1. Go to **Roles** page (default page)
2. Fill in the form:
   - **Name**: `Helper`
   - **Persona**: `You are a friendly assistant that helps with tasks`
3. Click **Create Role**

### 6.2 Create a Bot

1. Go to **Bots** page
2. Fill in the form:
   - **Name**: `HelperBot`
   - **Role**: Select `Helper`
   - **Runtime**: Select `Echo (Simple test bot)`
3. Click **Create Bot**

### 6.3 Create a Channel

1. Go to **Channels** page
2. Create channel:
   - **Name**: `general`
3. Click **Create Channel**

### 6.4 Add Bot to Channel

1. Still on **Channels** page
2. In "Add Bot to Channel" section:
   - **Channel**: Select `general`
   - **Bot**: Select `HelperBot`
3. Click **Add Bot to Channel**

### 6.5 Start the Bot

1. Go back to **Bots** page
2. Find `HelperBot`
3. Click **Start** button
4. Wait for status to change to `running` (refresh page if needed)

## Step 7: Chat with Your Bot / 第 7 步：与机器人聊天

1. Go to **Channels** page
2. Click **Open Chat** on the `general` channel
3. You'll see the bot listed in "Channel Members" with its ID
4. Copy the bot's ID (shown below its name)
5. Select the bot in the "Send as Bot" dropdown
6. Type a message mentioning the bot:
   ```
   @<paste-bot-id-here> Hello! Can you help me?
   ```
7. Click **Send**
8. Wait 2-3 seconds
9. The bot will echo back your message!

**Important**: Only mentioned bots respond. Use `@botId` syntax.

## Step 8: (Optional) Configure Magpie for OpenCode / 第 8 步：（可选）为 OpenCode 配置 Magpie

To use OpenCode bots with real LLM providers:
要使用 OpenCode 机器人与真实的 LLM 提供商：

1. Open Magpie web UI: **http://localhost:3430**
2. Add your API provider:
   - Click **Providers**
   - Add OpenAI, Anthropic, or other provider
   - Enter your API key
3. Create a Gateway Key:
   - Go to **Gateway** → **Gateway keys**
   - Click **Add Gateway Key**
   - Give it a name: `platform`
   - Copy the generated key
4. Create a Model Binding in the platform:
   - Go to **Model Bindings** page
   - Create binding:
     - **Name**: `GPT-4`
     - **Model ID**: `gpt-4-turbo` (or your model)
     - **Gateway URL**: `http://magpie:3425`
5. Update `docker-compose.yml`:
   ```yaml
   api:
     environment:
       MAGPIE_GATEWAY_KEY: <your-gateway-key>
   ```
6. Restart API:
   ```bash
   docker compose restart api
   ```

Now you can create OpenCode bots and bind them to this model!

## Troubleshooting / 故障排除

### Services won't start

```bash
# Check Docker is running
docker info

# Check ports are available (3000, 5173, 3425, 3430, 5432, 6379)
# On Windows: netstat -ano | findstr "3000"
# On Mac/Linux: lsof -i :3000

# View logs for specific service
docker compose logs api
docker compose logs postgres
```

### Echo runtime image not found

Run the build script again:
```bash
cd deploy && ./build-echo-runtime.sh
```

### Bot won't start

1. Check echo runtime image exists:
   ```bash
   docker images | grep echo-runtime
   ```

2. Check API logs:
   ```bash
   docker compose logs api
   ```

3. Verify Docker socket is accessible (should see `/var/run/docker.sock` in api container)

### Messages don't appear

1. Refresh the page (auto-refresh every 3 seconds)
2. Check Redis is running: `docker compose ps redis`
3. Verify bot is "running": Check Bots page
4. Make sure you used `@botId` to mention the bot

## Clean Up / 清理

To stop and remove everything:
停止并删除所有内容：

```bash
# Stop services
docker compose down

# Remove volumes (this deletes all data!)
docker compose down -v

# Remove echo runtime image
docker rmi multi-agent/echo-runtime:latest
```

## Next Steps / 下一步

- Read the full [README.md](./README.md) for architecture details
- Try creating multiple bots and channels
- Configure Magpie and test OpenCode runtime
- Check the API with `deploy/smoke-test.sh`
- Explore the codebase in `apps/`, `packages/`, and `runtimes/`

## Need Help? / 需要帮助？

- Check logs: `docker compose logs -f`
- Review [README.md](./README.md) troubleshooting section
- Inspect database: `docker compose exec postgres psql -U postgres -d multi_agent`
- Check Redis: `docker compose exec redis redis-cli`

---

**Congratulations!** You now have a working multi-agent platform! 🎉

**恭喜！** 您现在拥有一个可运行的多智能体平台！🎉
