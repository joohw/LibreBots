# Deployment Guide for Windows Host

## Target: D:\multi-agent-server on Windows with Docker Desktop

This guide configures the platform to use the owner's existing Magpie configuration at `%USERPROFILE%\.config\magpie`.

## Prerequisites

- Windows with Docker Desktop installed and running
- Existing Magpie config at `%USERPROFILE%\.config\magpie` (with providers already configured)
- Git for cloning the repository

## Step 1: Clone Repository

```powershell
cd D:\
git clone <repo-url> multi-agent-server
cd multi-agent-server
```

## Step 2: Configure Environment

Create `.env` file from template:

```powershell
copy .env.example .env
```

Edit `.env` and configure:

```env
# Database (default is fine)
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_DB=multi_agent
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres

# Redis (default is fine)
REDIS_URL=redis://redis:6379

# API (default is fine)
API_PORT=3000

# Magpie Configuration
# Web key for accessing Magpie UI
MAGPIE_WEB_KEY=<generate-random-key-or-use-default>

# IMPORTANT: Mount host Magpie config directory
# Windows path: C:\Users\<YourUsername>\.config\magpie
# This preserves your existing API provider configuration
MAGPIE_HOST_CONFIG_PATH=C:/Users/<YourUsername>/.config/magpie

# Magpie Network Binding
# Default: localhost only (safe for initial testing)
MAGPIE_BIND_ADDRESS=0.0.0.0:3425
MAGPIE_PUBLIC_URL=http://localhost:3425

# For LAN/mobile access (future):
# MAGPIE_GATEWAY_PORT=0.0.0.0:3425
# MAGPIE_WEB_PORT=0.0.0.0:3430
# MAGPIE_PUBLIC_URL=http://<your-lan-ip>:3425
# Default: localhost binding (safe)
MAGPIE_GATEWAY_PORT=127.0.0.1:3425
MAGPIE_WEB_PORT=127.0.0.1:3430

# After creating gateway key in Magpie UI:
MAGPIE_GATEWAY_KEY=<your-gateway-key-from-magpie>

# Docker (default is fine)
DOCKER_NETWORK=multi-agent-platform_default
```

**Important**: Replace `<YourUsername>` with your Windows username.

## Step 3: Update docker-compose.yml for Host Config Mount

Edit `docker-compose.yml` and modify the `magpie` service:

```yaml
  magpie:
    image: ghcr.io/yetone/magpie:stable
    container_name: multi-agent-magpie
    command: ["web", "--addr", "0.0.0.0:3430", "--no-open"]
    environment:
      MAGPIE_PUBLIC_URL: ${MAGPIE_PUBLIC_URL:-http://localhost:3425}
      MAGPIE_WEB_KEY: ${MAGPIE_WEB_KEY:-magpie-dev-key-change-me}
      MAGPIE_ADDR: ${MAGPIE_BIND_ADDRESS:-0.0.0.0:3425}
    volumes:
      # Mount host Magpie config (preserves existing providers)
      - ${MAGPIE_HOST_CONFIG_PATH}:/config
    ports:
      - "${MAGPIE_GATEWAY_PORT:-127.0.0.1:3425}:3425"
      - "${MAGPIE_WEB_PORT:-127.0.0.1:3430}:3430"
    healthcheck:
      test: ["CMD", "sh", "-c", "wget -q -O /dev/null http://localhost:3425/health || exit 1"]
      interval: 10s
      timeout: 5s
      retries: 3
      start_period: 10s
```

The key change is:
```yaml
    volumes:
      - ${MAGPIE_HOST_CONFIG_PATH}:/config
```

This mounts your existing `%USERPROFILE%\.config\magpie` directory, preserving all configured providers.

## Step 4: Build Echo Runtime

```powershell
cd deploy
.\build-echo-runtime.cmd
cd ..
```

This builds the echo bot Docker image needed for testing.

## Step 5: Start Services

```powershell
docker compose up -d
```

Wait 30 seconds for services to initialize, then check status:

```powershell
docker compose ps
```

All services should show "Up" or "Up (healthy)".

## Step 6: Create Gateway Key in Magpie

1. Open Magpie UI: http://localhost:3430
2. Navigate to **Gateway** → **Gateway keys**
3. Click **Add Gateway Key**
4. Name it: `platform-gateway`
5. Copy the generated key

## Step 7: Update .env with Gateway Key

Edit `.env` and add:

```env
MAGPIE_GATEWAY_KEY=<paste-key-here>
```

Restart API service:

```powershell
docker compose restart api
```

## Step 8: Access Platform

- **Web UI**: http://localhost:5173
- **API**: http://localhost:3000/api
- **Magpie Gateway**: http://localhost:3425
- **Magpie Web**: http://localhost:3430

## Directory Structure on Host

```
D:\multi-agent-server\
├── apps/
│   ├── api/              # API orchestrator
│   └── web/              # Minimal debug UI
├── packages/
│   ├── shared/           # Types and schemas
│   └── database/         # DB client and repos
├── runtimes/
│   ├── echo/             # Echo bot runtime
│   └── opencode/         # (uses upstream image)
├── deploy/
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   ├── build-echo-runtime.cmd
│   └── smoke-test.sh
├── docker-compose.yml    # Service definitions
├── .env                  # Your configuration (create from .env.example)
├── .env.example          # Template
├── api-spec.yaml         # OpenAPI specification
├── README.md
├── QUICKSTART.md
├── DEPLOYMENT.md         # This file
└── ARCHITECTURE.md
```

## Volume Mounts Summary

### Critical Volume Mounts in docker-compose.yml:

1. **Magpie Config** (uses host directory):
   ```yaml
   volumes:
     - ${MAGPIE_HOST_CONFIG_PATH}:/config
   ```
   - Host path: `C:/Users/<YourUsername>/.config/magpie`
   - Container path: `/config`
   - Purpose: Preserves existing Magpie providers and credentials

2. **PostgreSQL Data** (Docker volume):
   ```yaml
   volumes:
     - postgres_data:/var/lib/postgresql/data
   ```

3. **Redis Data** (Docker volume):
   ```yaml
   volumes:
     - redis_data:/data
   ```

4. **Docker Socket** (API service):
   ```yaml
   volumes:
     - /var/run/docker.sock:/var/run/docker.sock
   ```
   - Purpose: Allows API to manage bot containers

5. **Bot Workspaces** (created dynamically):
   - Format: `bot_workspace_<timestamp>_<random>`
   - Created per bot on first start
   - Mounted to bot containers at `/workspace`

## Environment Variables Reference

### Required Variables in .env:

| Variable | Purpose | Example |
|----------|---------|---------|
| `MAGPIE_HOST_CONFIG_PATH` | Host Magpie config directory | `C:/Users/Owner/.config/magpie` |
| `MAGPIE_GATEWAY_KEY` | Magpie gateway auth (after setup) | `gk-abc123...` |
| `MAGPIE_WEB_KEY` | Magpie web UI auth | `magpie-dev-key-change-me` |

### Optional Variables (for LAN/mobile access):

| Variable | Purpose | Default | LAN Value |
|----------|---------|---------|-----------|
| `MAGPIE_BIND_ADDRESS` | Gateway listen address | `0.0.0.0:3425` | `0.0.0.0:3425` |
| `MAGPIE_GATEWAY_PORT` | Gateway port binding | `127.0.0.1:3425` | `0.0.0.0:3425` |
| `MAGPIE_WEB_PORT` | Web UI port binding | `127.0.0.1:3430` | `0.0.0.0:3430` |
| `MAGPIE_PUBLIC_URL` | Gateway URL for clients | `http://localhost:3425` | `http://<lan-ip>:3425` |

**Security Note**: Binding `0.0.0.0` exposes services to your entire LAN. Only use for trusted networks and ensure gateway key authentication is enabled.

## Testing the Deployment

### Quick Smoke Test

```powershell
# Run automated smoke test (requires bash/WSL or Git Bash)
bash deploy/smoke-test.sh
```

Or manually test via curl:

```powershell
# Health check
curl http://localhost:3000/api/health

# Create a role
curl -X POST http://localhost:3000/api/roles `
  -H "Content-Type: application/json" `
  -d '{"name":"Test Role","persona":"A test role"}'

# List roles
curl http://localhost:3000/api/roles
```

### Via Web UI

1. Open http://localhost:5173
2. Create a role
3. Create a bot (echo runtime)
4. Create a channel
5. Add bot to channel
6. Start bot
7. Open channel chat
8. Post message with @mention
9. Verify bot response

## Troubleshooting

### Magpie Config Mount Issues

**Problem**: Magpie starts but shows no providers

**Solution**: 
1. Check `.env` has correct path: `MAGPIE_HOST_CONFIG_PATH=C:/Users/<YourUsername>/.config/magpie`
2. Verify path exists and contains Magpie files:
   ```powershell
   dir "%USERPROFILE%\.config\magpie"
   ```
3. Check docker-compose.yml uses `${MAGPIE_HOST_CONFIG_PATH}:/config`

### Docker Socket Permission Issues

**Problem**: API cannot create bot containers

**Solution**: Ensure Docker Desktop is running and "Expose daemon on tcp://localhost:2375 without TLS" is disabled (we use Unix socket via npipe on Windows).

### Bot Won't Start

1. Check echo runtime image exists:
   ```powershell
   docker images | findstr echo-runtime
   ```
2. Rebuild if missing:
   ```powershell
   cd deploy
   .\build-echo-runtime.cmd
   ```

### Gateway Key Not Working

1. Verify key is set in `.env`:
   ```powershell
   docker compose exec api env | findstr MAGPIE_GATEWAY_KEY
   ```
2. Restart API after adding key:
   ```powershell
   docker compose restart api
   ```

## LAN/Mobile Access Configuration (Future)

To enable LAN or mobile device access:

1. Find your Windows machine's LAN IP:
   ```powershell
   ipconfig
   # Look for IPv4 Address under your active network adapter
   ```

2. Update `.env`:
   ```env
   MAGPIE_GATEWAY_PORT=0.0.0.0:3425
   MAGPIE_WEB_PORT=0.0.0.0:3430
   MAGPIE_PUBLIC_URL=http://192.168.1.100:3425  # Your LAN IP
   ```

3. Restart services:
   ```powershell
   docker compose down
   docker compose up -d
   ```

4. Access from mobile/LAN device:
   - Web UI: `http://192.168.1.100:5173`
   - Magpie: `http://192.168.1.100:3430`

**Security**: Ensure your network is trusted and gateway key authentication is enabled.

## Stopping Services

```powershell
# Stop all services
docker compose down

# Stop and remove all data (WARNING: destructive)
docker compose down -v
```

**Note**: The `-v` flag removes Docker volumes but does NOT delete your host Magpie config at `%USERPROFILE%\.config\magpie`.

## Next Steps

1. Verify services are running
2. Create gateway key in Magpie UI
3. Update `.env` with gateway key
4. Create model binding in platform UI
5. Test echo bot with @mentions
6. Create OpenCode bot with model binding
7. Test OpenCode bot (if Magpie has LLM provider configured)

## Support

- **API Documentation**: See `api-spec.yaml` (OpenAPI 3.0)
- **Architecture**: See `ARCHITECTURE.md`
- **Quick Start**: See `QUICKSTART.md`
- **Main README**: See `README.md`

---

## Summary for Coordinator

### Exact Paths Required:

1. **Repository Clone**: `D:\multi-agent-server`

2. **Host Magpie Config Mount**:
   - Host path: `%USERPROFILE%\.config\magpie` (Windows)
   - In .env as: `MAGPIE_HOST_CONFIG_PATH=C:/Users/<Username>/.config/magpie`
   - Mounted to container: `/config`

3. **Docker Volumes** (auto-created):
   - `postgres_data` (Postgres database)
   - `redis_data` (Redis persistence)
   - Bot workspace volumes (dynamic, per-bot)

### Required .env Variables:

```env
# Critical for host Magpie config reuse:
MAGPIE_HOST_CONFIG_PATH=C:/Users/<Username>/.config/magpie

# After Magpie setup:
MAGPIE_GATEWAY_KEY=<from-magpie-ui>

# Network binding (default safe, configurable for LAN):
MAGPIE_GATEWAY_PORT=127.0.0.1:3425
MAGPIE_WEB_PORT=127.0.0.1:3430
MAGPIE_PUBLIC_URL=http://localhost:3425

# Optional web key (or use default):
MAGPIE_WEB_KEY=magpie-dev-key-change-me
```

### docker-compose.yml Modification:

Change magpie service volumes from:
```yaml
volumes:
  - magpie_config:/config
```

To:
```yaml
volumes:
  - ${MAGPIE_HOST_CONFIG_PATH}:/config
```

This preserves existing Magpie providers without re-entering API keys.
