# Architecture Documentation

## System Overview

The Multi-Agent Platform is a self-hosted control plane that orchestrates multiple bot instances with different runtimes, coordinating them through a message bus with channel-based communication.

## Core Principles

1. **Control/Data Plane Separation**: The API orchestrator manages bot lifecycle; bots execute independently
2. **Security by Design**: Bots never hold raw vendor API keys; only gateway credentials
3. **Isolation**: Each bot runs in its own container with dedicated workspace
4. **Explicit Collaboration**: @mention-based message delivery (no broadcast bots)

## Component Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Web Console                              │
│                      (React + Vite)                              │
│                     Port: 5173                                   │
└──────────────────────┬──────────────────────────────────────────┘
                       │ HTTP REST API
                       │
┌──────────────────────▼──────────────────────────────────────────┐
│                    API / Orchestrator                            │
│                  (Node.js + Express)                             │
│                       Port: 3000                                 │
│                                                                  │
│  Components:                                                     │
│  - REST API endpoints                                            │
│  - Bot Orchestrator (lifecycle management)                       │
│  - Runtime Adapters (echo, opencode, stubs)                      │
│  - Docker API client                                             │
│  - Redis Streams client                                          │
│  - Structured logging with secret redaction                      │
└──┬─────────────┬──────────────┬─────────────┬──────────────────┘
   │             │              │             │
   │ SQL         │ Streams      │ Docker API  │ Gateway
   │             │              │             │
   ▼             ▼              ▼             ▼
┌────────┐  ┌────────┐  ┌──────────────┐  ┌──────────┐
│Postgres│  │ Redis  │  │Docker Engine │  │  Magpie  │
│        │  │Streams │  │              │  │ Gateway  │
│Port:   │  │Port:   │  │Unix Socket   │  │Port:3425 │
│5432    │  │6379    │  │or TCP        │  │Web: 3430 │
└────────┘  └────────┘  └──────┬───────┘  └──────────┘
                                │
                                │ Creates & manages
                                ▼
                    ┌─────────────────────────┐
                    │   Bot Containers        │
                    │                         │
                    │  ┌──────────────────┐   │
                    │  │  Echo Runtime    │   │
                    │  │  - Echoes msgs   │   │
                    │  │  - Redis client  │   │
                    │  └──────────────────┘   │
                    │                         │
                    │  ┌──────────────────┐   │
                    │  │ OpenCode Runtime │   │
                    │  │ - Code assistant │   │
                    │  │ - Magpie client  │   │
                    │  └──────────────────┘   │
                    │                         │
                    │  Each bot has:          │
                    │  - Dedicated volume     │
                    │  - Redis connection     │
                    │  - Environment vars     │
                    └─────────────────────────┘
```

## Data Model

### Entity Relationships

```
┌──────────┐
│  Roles   │
│          │
│ id       │◄─────────┐
│ name     │          │
│ persona  │          │
└──────────┘          │
                      │ 1:N
                      │
                 ┌────┴──────┐
                 │   Bots    │
                 │           │
                 │ id        │
                 │ name      │
                 │ role_id   │◄──────────┐
                 │ runtime   │           │
                 │ status    │           │ N:1
                 │ container │           │
                 │ workspace │      ┌────┴─────────┐
                 │ model_id  │◄─────│ModelBindings │
                 └─────┬─────┘      │              │
                       │            │ id           │
                       │ N:M        │ name         │
                       │            │ magpie_model │
                       │            │ gateway_url  │
                 ┌─────▼──────┐     └──────────────┘
                 │  Channels  │
                 │            │
                 │ id         │
                 │ name       │◄──────────┐
                 └─────┬──────┘           │
                       │                  │
                       │ 1:N              │
                       │                  │ N:1
                 ┌─────▼──────┐           │
                 │  Messages  │           │
                 │            │           │
                 │ id         │───────────┘
                 │ channel_id │
                 │ author_id  │
                 │ content    │
                 │ mentions[] │
                 └────────────┘
```

## Message Flow

### Bot Message Delivery (with @mention)

```
1. User posts message via Web UI
   POST /api/channels/{id}/messages
   Body: { authorBotId, content: "Hello @bot-uuid-123" }

2. API extracts mentions using regex: /@([a-f0-9-]{36})/g

3. API saves message to Postgres

4. For each mentioned bot:
   a. Check bot is channel member
   b. Check bot is running
   c. Send command to bot via Redis Stream

   Stream: bot:{botId}:commands
   Message: {
     type: 'message',
     channelId,
     messageId,
     content,
     mentions
   }

5. Bot receives command from stream
   - Processes message
   - Generates response

6. Bot publishes event to Redis Stream
   Stream: bot:{botId}:events
   Message: {
     type: 'response',
     channelId,
     content: 'Bot response'
   }

7. Orchestrator watches event stream
   - Publishes to channel message stream
   - Optionally saves to Postgres

8. Web UI polls /api/channels/{id}/messages
   - Displays new messages (3s interval)
```

## Runtime Adapter Interface

Each runtime must implement:

```typescript
interface RuntimeAdapter {
  // Create container for bot
  create(bot: Bot, modelBinding: ModelBinding | null): Promise<string>;
  
  // Start the container
  start(bot: Bot, containerId: string): Promise<void>;
  
  // Stop and remove container
  stop(bot: Bot, containerId: string): Promise<void>;
  
  // Send command to bot
  send(bot: Bot, containerId: string, command: BotCommand): Promise<void>;
  
  // Subscribe to bot events
  onEvent(bot: Bot, containerId: string, 
          callback: (event: BotEvent) => void): Promise<void>;
  
  // Health check
  health(bot: Bot, containerId: string): Promise<any>;
}
```

### Implemented Adapters

#### Echo Adapter
- **Purpose**: Testing and demonstration
- **Image**: Custom built from `runtimes/echo`
- **Behavior**: Echoes messages when mentioned
- **Dependencies**: Redis only

#### OpenCode Adapter
- **Purpose**: Real coding assistant
- **Image**: `ghcr.io/anomalyco/opencode:2.4.3`
- **Behavior**: Code completion and assistance
- **Dependencies**: Magpie gateway (via ModelBinding)
- **Health**: Reports degraded if no gateway key

### Stubbed Adapters

- `claude_code`: Throws "not yet implemented"
- `codex`: Throws "not yet implemented"  
- `pi`: Throws "not yet implemented"

## Security Architecture

### Secret Handling

1. **Vendor API Keys**: Never stored in platform database
2. **Magpie Storage**: Provider keys stored in Magpie config volume
3. **Gateway Keys**: Stored in environment (docker-compose.yml)
4. **Bot Access**: Bots receive only gateway URL + key
5. **Logging**: All secrets redacted via regex patterns

### Redaction Rules

```typescript
const sensitiveKeys = ['authorization', 'api_key', 'apikey', 
                       'token', 'secret', 'password'];

// Patterns redacted in logs:
- Authorization: Bearer <token> → Authorization: Bearer [REDACTED]
- sk-<key> → [REDACTED]
- Any header/env matching sensitive keys → [REDACTED]
```

## Scaling Considerations

### Current MVP Limitations

1. **Single API Instance**: No horizontal scaling
2. **Bot Per Container**: No pool reuse
3. **Polling UI**: Not websocket-based
4. **Local Volumes**: No distributed storage

### Future Improvements

1. **API Clustering**: Load balance multiple API instances
2. **Bot Pool**: Reuse containers for same runtime+role
3. **WebSocket**: Real-time message delivery to UI
4. **Shared Storage**: NFS/EFS for bot workspaces
5. **Queue Prioritization**: SLA-based message routing
6. **Observability**: OpenTelemetry tracing

## Deployment Topology

### Development (Current)

```
Docker Desktop
├── Network: multi-agent-platform_default (bridge)
├── Volumes:
│   ├── postgres_data
│   ├── redis_data
│   └── magpie_config
└── Containers:
    ├── postgres (postgres:16-alpine)
    ├── redis (redis:7-alpine)
    ├── magpie (ghcr.io/yetone/magpie:stable)
    ├── api (custom build)
    ├── web (custom build)
    └── bot-* (spawned by api)
```

### Production (Recommended)

```
Kubernetes Cluster
├── Namespace: multi-agent
├── Storage:
│   ├── PersistentVolume: postgres-pv
│   ├── PersistentVolume: redis-pv
│   └── PersistentVolume: magpie-config
├── Deployments:
│   ├── postgres-deployment (StatefulSet)
│   ├── redis-deployment (StatefulSet)
│   ├── magpie-deployment
│   ├── api-deployment (3+ replicas)
│   └── web-deployment (2+ replicas)
├── Services:
│   ├── postgres-service (ClusterIP)
│   ├── redis-service (ClusterIP)
│   ├── magpie-service (ClusterIP)
│   ├── api-service (ClusterIP)
│   └── web-service (LoadBalancer)
└── Ingress:
    └── HTTPS + TLS termination
```

## Configuration Management

### Environment Variables

#### API Service

| Variable | Purpose | Default |
|----------|---------|---------|
| `POSTGRES_HOST` | Database host | `postgres` |
| `POSTGRES_PORT` | Database port | `5432` |
| `POSTGRES_DB` | Database name | `multi_agent` |
| `POSTGRES_USER` | Database user | `postgres` |
| `POSTGRES_PASSWORD` | Database password | `postgres` |
| `REDIS_URL` | Redis connection | `redis://redis:6379` |
| `API_PORT` | API listen port | `3000` |
| `DOCKER_NETWORK` | Bot network | `multi-agent-platform_default` |
| `MAGPIE_GATEWAY_KEY` | Gateway auth | _(empty)_ |

#### Magpie Service

| Variable | Purpose | Default |
|----------|---------|---------|
| `MAGPIE_PUBLIC_URL` | External URL | `http://localhost:3425` |
| `MAGPIE_WEB_KEY` | Web UI auth | `magpie-dev-key-change-me` |

## Monitoring & Observability

### Health Endpoints

- **API**: `GET /api/health` → `{ status: 'ok', timestamp }`
- **Postgres**: `pg_isready` via healthcheck
- **Redis**: `redis-cli ping` via healthcheck
- **Magpie**: `curl /health` via healthcheck

### Logging

All services log to stdout/stderr:
- API: Structured JSON via Pino
- Bots: Console logs
- Infrastructure: Docker default driver

Recommended: Aggregate with Loki, Fluentd, or CloudWatch.

### Metrics

Not implemented in MVP. Recommended:
- Prometheus exporter for API
- Bot execution duration tracking
- Message queue depth monitoring
- Container resource usage

## Testing Strategy

### Smoke Test

`deploy/smoke-test.sh` validates:
1. API health endpoint
2. Create role
3. Create bot
4. Create channel
5. Add bot to channel
6. Start bot
7. Post message with @mention
8. Verify message delivery

### Manual Testing Checklist

- [ ] All services start: `docker compose ps`
- [ ] Web UI loads: http://localhost:5173
- [ ] Can create role
- [ ] Can create bot (echo)
- [ ] Can start bot
- [ ] Bot status changes to "running"
- [ ] Can create channel
- [ ] Can add bot to channel
- [ ] Can post message with @mention
- [ ] Bot echoes message back
- [ ] Can stop bot
- [ ] Magpie UI accessible: http://localhost:3430

### Integration Testing (TODO)

- API endpoint tests
- Database migration tests
- Redis stream delivery tests
- Bot lifecycle tests
- Multi-bot channel tests

---

## References

- [README.md](./README.md) - User documentation
- [QUICKSTART.md](./QUICKSTART.md) - Setup guide
- [docker-compose.yml](./docker-compose.yml) - Service definitions
- [packages/shared/src/types.ts](./packages/shared/src/types.ts) - Type definitions
