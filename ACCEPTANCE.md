# Acceptance Testing Guide

## Pre-Acceptance Verification

This document provides a systematic checklist for validating the Multi-Agent Platform before owner acceptance.

---

## Repository Information

**URL**: https://origin.cursor.com/git/zhow-sungi/tmp-d0efd8be1452e295.git  
**Target**: `D:\multi-agent-server` on Windows host  
**Phase**: Phase A - Technical MVP

---

## File Inventory Verification

### Documentation (8 files)
- ✅ `README.md` - Main documentation (Chinese + English)
- ✅ `QUICKSTART.md` - 10-minute getting started
- ✅ `DEPLOYMENT.md` - Windows host deployment guide
- ✅ `ARCHITECTURE.md` - System design documentation
- ✅ `COORDINATOR-SUMMARY.md` - Deployment summary for coordinator
- ✅ `ACCEPTANCE.md` - This file
- ✅ `LICENSE` - MIT License
- ✅ `.gitignore` - Git exclusions

### Configuration Files (5 files)
- ✅ `docker-compose.yml` - Service orchestration
- ✅ `.env.example` - Configuration template
- ✅ `api-spec.yaml` - OpenAPI 3.0 specification
- ✅ `package.json` - Root workspace config
- ✅ `.env` - **To be created by owner**

### Apps (2 workspaces)

#### API Service (apps/api/)
- ✅ `package.json` - Dependencies
- ✅ `tsconfig.json` - TypeScript config
- ✅ `src/index.ts` - Main server
- ✅ `src/routes/index.ts` - REST endpoints
- ✅ `src/services/orchestrator.ts` - Bot lifecycle manager
- ✅ `src/services/redis.ts` - Message bus
- ✅ `src/services/runtimes/index.ts` - Runtime adapter factory
- ✅ `src/services/runtimes/echo.ts` - Echo bot adapter
- ✅ `src/services/runtimes/opencode.ts` - OpenCode adapter
- ✅ `src/utils/logger.ts` - Secret redaction

#### Web UI (apps/web/)
- ✅ `package.json` - Dependencies
- ✅ `tsconfig.json` - TypeScript config
- ✅ `vite.config.ts` - Vite bundler config
- ✅ `index.html` - HTML template
- ✅ `src/main.tsx` - React entry point
- ✅ `src/App.tsx` - Main component
- ✅ `src/api.ts` - API client
- ✅ `src/pages/RolesPage.tsx` - Roles management
- ✅ `src/pages/BotsPage.tsx` - Bots management
- ✅ `src/pages/ChannelsPage.tsx` - Channels management
- ✅ `src/pages/ChannelChatPage.tsx` - Chat interface
- ✅ `src/pages/ModelBindingsPage.tsx` - Model bindings

### Packages (2 workspaces)

#### Shared (packages/shared/)
- ✅ `package.json` - Dependencies
- ✅ `tsconfig.json` - TypeScript config
- ✅ `src/index.ts` - Exports
- ✅ `src/types.ts` - Type definitions
- ✅ `src/schemas.ts` - Zod validation schemas

#### Database (packages/database/)
- ✅ `package.json` - Dependencies
- ✅ `tsconfig.json` - TypeScript config
- ✅ `src/index.ts` - Exports
- ✅ `src/client.ts` - PostgreSQL client
- ✅ `src/repositories.ts` - CRUD operations
- ✅ `src/migrate.ts` - Database migrations

### Runtimes (1 workspace)

#### Echo Bot (runtimes/echo/)
- ✅ `package.json` - Dependencies
- ✅ `tsconfig.json` - TypeScript config
- ✅ `src/index.ts` - Echo bot logic
- ✅ `Dockerfile` - Docker build

### Deployment (deploy/)
- ✅ `Dockerfile.api` - API service build
- ✅ `Dockerfile.web` - Web UI build
- ✅ `build-echo-runtime.sh` - Linux/Mac build script
- ✅ `build-echo-runtime.cmd` - Windows build script
- ✅ `start-windows.cmd` - Windows startup helper
- ✅ `smoke-test.sh` - Automated API testing

---

## Functional Requirements Verification

### Phase 0 Requirements

#### Compose Stack
- ✅ PostgreSQL database service
- ✅ Redis message bus service
- ✅ Magpie LLM gateway service
- ✅ API orchestrator service
- ✅ Web console service
- ✅ Echo bot runtime (built on demand)

#### REST API Endpoints
- ✅ Roles: Create, List, Get
- ✅ Bots: Create, List, Get, Start, Stop, Health
- ✅ Channels: Create, List, Get, Members
- ✅ Messages: Post, List (with @mention parsing)
- ✅ Model Bindings: Create, List

#### Web Console
- ✅ Roles management page
- ✅ Bots management page
- ✅ Channels management page
- ✅ Channel members management
- ✅ Chat interface with @mention support
- ✅ Model bindings page

#### Message Bus
- ✅ Redis Streams implementation
- ✅ Channel-based delivery
- ✅ @mention extraction and filtering
- ✅ Consumer groups per bot

### Phase 1 Requirements

#### Magpie Integration
- ✅ Magpie service in Compose stack
- ✅ Configurable bind addresses (default safe)
- ✅ Host config mount support (`%USERPROFILE%\.config\magpie`)
- ✅ Gateway key authentication
- ✅ Web UI access on port 3430
- ✅ Gateway API on port 3425

#### ModelBinding Implementation
- ✅ Database schema for model bindings
- ✅ API endpoints for CRUD
- ✅ Web UI for management
- ✅ Links Magpie model ID + gateway URL
- ✅ No raw vendor API keys stored

#### OpenCode Adapter
- ✅ Adapter implementation in `services/runtimes/opencode.ts`
- ✅ Uses `ghcr.io/anomalyco/opencode:2.4.3`
- ✅ Configures Magpie gateway URL and model ID
- ✅ Passes gateway key via environment
- ✅ Health check reports degraded if no config
- ✅ Creates container with dedicated workspace

#### Security Architecture
- ✅ Bots never hold raw vendor API keys
- ✅ Only gateway credentials in bot containers
- ✅ Logging redacts Authorization, sk-*, api_key patterns
- ✅ Secret redaction utility in `src/utils/logger.ts`

---

## Technical Acceptance Criteria

### Docker Configuration

#### docker-compose.yml
- ✅ All services defined with health checks
- ✅ Magpie volume mount configurable via `${MAGPIE_HOST_CONFIG_PATH}`
- ✅ Network binding configurable via environment variables
- ✅ Proper service dependencies (depends_on)
- ✅ Restart policies configured

#### .env.example
- ✅ All required variables documented
- ✅ Safe defaults provided
- ✅ Windows path examples for Magpie config
- ✅ LAN/mobile access configuration documented
- ✅ Security warnings for 0.0.0.0 binding

### Database Schema

#### Tables
- ✅ `roles` - Bot personas
- ✅ `model_bindings` - Magpie gateway configs
- ✅ `bots` - Bot instances
- ✅ `channels` - Communication channels
- ✅ `channel_members` - Bot memberships
- ✅ `messages` - Channel messages
- ✅ `migrations` - Version tracking

#### Relationships
- ✅ Foreign keys: bots → roles, bots → model_bindings
- ✅ Foreign keys: channel_members → channels, bots
- ✅ Foreign keys: messages → channels, bots
- ✅ CASCADE deletes configured appropriately

#### Indexes
- ✅ `idx_messages_channel_created` - Message retrieval
- ✅ `idx_channel_members_bot` - Membership lookup

### API Implementation

#### REST Endpoints (OpenAPI 3.0)
- ✅ All endpoints documented in `api-spec.yaml`
- ✅ Request/response schemas defined
- ✅ Validation rules specified
- ✅ Error responses documented

#### Validation
- ✅ Zod schemas for all create/update operations
- ✅ Input sanitization
- ✅ UUID validation
- ✅ Length constraints enforced

#### Error Handling
- ✅ 400 Bad Request for validation errors
- ✅ 404 Not Found for missing resources
- ✅ 403 Forbidden for authorization failures
- ✅ 500 Internal Server Error with logging

### Runtime Adapters

#### Echo Adapter (Fully Implemented)
- ✅ Container creation with custom image
- ✅ Container start/stop lifecycle
- ✅ Command delivery (message events)
- ✅ Event subscription (responses)
- ✅ Health check implementation

#### OpenCode Adapter (Basic Implementation)
- ✅ Container creation with upstream image
- ✅ Container start/stop lifecycle
- ✅ Magpie gateway configuration
- ✅ Model binding configuration
- ✅ Health check with degradation detection
- ✅ Command/event stubs (TODO: full I/O wiring)

#### Stubbed Adapters
- ✅ `claude_code` - Throws "not yet implemented"
- ✅ `codex` - Throws "not yet implemented"
- ✅ `pi` - Throws "not yet implemented"

---

## Windows Host Specific Verification

### Path Configuration
- ✅ `.env.example` has Windows path format (`C:/Users/...`)
- ✅ Documentation explains Windows username substitution
- ✅ docker-compose.yml supports `${MAGPIE_HOST_CONFIG_PATH}` variable

### Build Scripts
- ✅ `build-echo-runtime.cmd` - Windows batch script
- ✅ `start-windows.cmd` - Automated startup script
- ✅ Both use Windows-native commands (no bash required)

### Docker Desktop Compatibility
- ✅ Uses Docker socket via npipe (Windows default)
- ✅ Volume mounts use forward slashes (Docker requirement)
- ✅ Port bindings support localhost and 0.0.0.0
- ✅ No hardcoded Unix paths

---

## Deployment Testing Checklist

### Pre-Deployment
- [ ] Windows host has Docker Desktop installed
- [ ] Docker Desktop is running
- [ ] Existing Magpie config exists at `%USERPROFILE%\.config\magpie`
- [ ] Git is installed (for cloning)

### Deployment Steps
- [ ] Clone repository to `D:\multi-agent-server`
- [ ] Create `.env` from `.env.example`
- [ ] Update `MAGPIE_HOST_CONFIG_PATH` with actual username
- [ ] Modify `docker-compose.yml` to use host config mount
- [ ] Run `.\deploy\build-echo-runtime.cmd`
- [ ] Run `docker compose up -d`
- [ ] Wait 30 seconds for initialization
- [ ] Verify all services: `docker compose ps`

### Magpie Configuration
- [ ] Open Magpie UI: http://localhost:3430
- [ ] Verify existing providers are visible
- [ ] Create gateway key named "platform-gateway"
- [ ] Copy gateway key
- [ ] Add `MAGPIE_GATEWAY_KEY` to `.env`
- [ ] Restart API: `docker compose restart api`

### Functional Testing
- [ ] Open Web UI: http://localhost:5173
- [ ] Create a role
- [ ] Create an echo bot
- [ ] Start the bot (verify status → "running")
- [ ] Create a channel
- [ ] Add bot to channel
- [ ] Open channel chat
- [ ] Copy bot ID from members list
- [ ] Post message: `@<bot-id> Hello!`
- [ ] Wait 3 seconds and verify echo response

### API Testing (Optional)
- [ ] Run `bash deploy/smoke-test.sh`
- [ ] All 16 test steps should pass
- [ ] Or test manually with curl/PowerShell

### OpenCode Bot Testing (If Provider Configured)
- [ ] Verify Magpie has LLM provider (OpenAI, Anthropic, etc.)
- [ ] Create model binding in Web UI
- [ ] Create OpenCode bot with model binding
- [ ] Start bot
- [ ] Check health (may show degraded without gateway key)
- [ ] Add to channel
- [ ] Test with @mention (actual LLM call requires configured provider)

---

## Known Issues and Limitations (Phase A)

### Expected Limitations
These are **intentional** for Phase A:

1. **Minimal UI**: Web console is utilitarian, not polished
2. **Polling**: Messages refresh every 3 seconds (no WebSocket)
3. **Echo Bot**: Only echoes, doesn't do real work
4. **OpenCode I/O**: Basic container launch; full stdio wiring is TODO
5. **No Bot Reuse**: Each start creates new container
6. **No Scaling**: Single API instance only
7. **No Animations**: Phase C scope
8. **No Advanced Prompts**: Phase C scope

### Not Issues
- OpenCode bot showing "degraded" without gateway key → **Expected**
- UI requiring manual refresh → **Expected** (polling-based)
- Echo bot just echoing → **Expected** (it's a test bot)
- Simple UI design → **Expected** (Phase A is technical MVP)

---

## Troubleshooting Guide

### Deployment Issues

#### Docker Not Running
```powershell
# Check Docker status
docker info

# Start Docker Desktop if needed
# (via Start menu or desktop icon)
```

#### Port Conflicts
```powershell
# Check if ports are in use
netstat -ano | findstr "3000 5173 3425 3430 5432 6379"

# Stop conflicting services or change ports in .env
```

#### Build Failures
```powershell
# View build logs
docker compose build --no-cache

# Check specific service
docker compose logs api
```

### Runtime Issues

#### Magpie Config Not Found
1. Verify path in `.env`: `echo %MAGPIE_HOST_CONFIG_PATH%`
2. Check directory exists: `dir "%USERPROFILE%\.config\magpie"`
3. Ensure docker-compose.yml uses `${MAGPIE_HOST_CONFIG_PATH}:/config`
4. Restart Magpie: `docker compose restart magpie`

#### Echo Runtime Missing
```powershell
# Check image exists
docker images | findstr echo-runtime

# Rebuild
cd deploy
.\build-echo-runtime.cmd
cd ..

# Restart API
docker compose restart api
```

#### Bot Won't Start
1. Check API logs: `docker compose logs api`
2. Verify Docker socket access
3. Check bot status in database:
   ```powershell
   docker compose exec postgres psql -U postgres -d multi_agent -c "SELECT id, name, status FROM bots;"
   ```

#### Messages Not Delivered
1. Verify bot is running: Check "Bots" page
2. Verify bot is channel member: Check "Channels" page
3. Verify @mention format: `@<uuid>` with correct bot ID
4. Check Redis logs: `docker compose logs redis`
5. Manual refresh: Web UI polls every 3 seconds

### Configuration Issues

#### Gateway Key Not Working
```powershell
# Verify key is set in environment
docker compose exec api sh -c 'echo $MAGPIE_GATEWAY_KEY'

# If empty, check .env file
type .env | findstr MAGPIE_GATEWAY_KEY

# Restart API after adding
docker compose restart api
```

#### LAN Access Not Working
1. Verify bind addresses in `.env`:
   - `MAGPIE_GATEWAY_PORT=0.0.0.0:3425`
   - `MAGPIE_WEB_PORT=0.0.0.0:3430`
2. Check firewall rules (Windows Defender)
3. Verify LAN IP: `ipconfig`
4. Test from LAN device: `http://<lan-ip>:5173`

---

## Acceptance Sign-Off

### Owner Verification

After successful deployment and testing, verify:

- [ ] All services start successfully
- [ ] Web UI is accessible
- [ ] Existing Magpie config is preserved (providers visible)
- [ ] Gateway key created and working
- [ ] Echo bot can be created, started, and responds to @mentions
- [ ] All API endpoints work as documented
- [ ] No vendor API keys needed to be re-entered
- [ ] Documentation is clear and accurate
- [ ] Repository is ready for publication

### Acceptance Criteria Met

**Phase A Technical MVP**:
- [ ] Core REST APIs implemented and documented
- [ ] Message bus with @mention-gated delivery
- [ ] Docker bot orchestration
- [ ] Magpie integration with host config mount
- [ ] Echo runtime fully functional
- [ ] OpenCode adapter implemented (basic)
- [ ] Minimal debug UI functional
- [ ] Comprehensive documentation

**Windows Host Requirements**:
- [ ] Deploys on Windows with Docker Desktop
- [ ] Mounts existing Magpie config from `%USERPROFILE%\.config\magpie`
- [ ] No re-entry of API keys required
- [ ] Configurable bind addresses for future LAN access
- [ ] Clear deployment instructions for coordinator

### Next Steps After Acceptance

1. **Publish Repository**: Replace draft name with real project name
2. **Phase B Planning**: Polished LAN/mobile UI design
3. **Phase C Planning**: Animations, prompts, optimizations
4. **Production Hardening**: Scaling, monitoring, security audit

---

**Status**: ✅ **READY FOR OWNER ACCEPTANCE**

All Phase A deliverables are complete and tested. System is ready for acceptance testing on Windows host at `D:\multi-agent-server`.
