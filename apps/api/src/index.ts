import express from 'express';
import cors from 'cors';
import pino from 'pino';
import { DatabaseClient } from '@multi-agent/database';
import { createRedisClient } from './services/redis';
import { BotOrchestrator } from './services/orchestrator';
import { createRoutes } from './routes';
import { redactSecrets } from './utils/logger';
import { startScheduler } from './services/scheduler';
import { createDesktopStream } from './services/desktop-stream';

const logger = pino({
  transport: {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'SYS:standard',
      ignore: 'pid,hostname'
    }
  },
  serializers: {
    req: (req) => ({
      method: req.method,
      url: req.url,
      headers: redactSecrets(req.headers)
    }),
    res: (res) => ({
      statusCode: res.statusCode
    })
  }
});

async function main() {
  const app = express();
  const port = parseInt(process.env.API_PORT || '3000');

  app.use(cors());
  const parseJson = express.json();
  const parseMessage = express.json({ limit: '17mb' });
  app.use((req, res, next) => {
    const parser = req.method === 'POST' && /^\/api\/channels\/[^/]+\/messages\/?$/.test(req.path)
      ? parseMessage : parseJson;
    parser(req, res, next);
  });

  const db = new DatabaseClient();
  const redis = await createRedisClient();
  const orchestrator = new BotOrchestrator(db, redis, logger);

  await orchestrator.initialize();
  const stopScheduler = startScheduler(orchestrator, logger);

  app.use((req, res, next) => {
    logger.info({ req });
    next();
  });

  const desktop = createDesktopStream();
  app.use('/api/desktop', desktop.router);
  app.use('/api', createRoutes(db, orchestrator, logger));

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    logger.error({ err, req }, 'Request error');
    res.status(err.status || 500).json({
      error: err.message || 'Internal server error'
    });
  });

  const server = app.listen(port, '0.0.0.0', () => {
    logger.info(`API server listening on port ${port}`);
  });
  desktop.attach(server);

  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, shutting down gracefully');
    desktop.close();
    await stopScheduler();
    await orchestrator.shutdown();
    await db.close();
    await redis.quit();
    process.exit(0);
  });
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
