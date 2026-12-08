import { createClient } from 'redis';

const BOT_ID = process.env.BOT_ID || 'unknown';
const BOT_NAME = process.env.BOT_NAME || 'EchoBot';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

console.log(`Echo bot ${BOT_NAME} (${BOT_ID}) starting...`);

async function main() {
  const redis = createClient({ url: REDIS_URL });
  
  redis.on('error', (err) => {
    console.error('Redis error:', err);
  });

  await redis.connect();
  console.log('Connected to Redis');

  const eventStreamKey = `bot:${BOT_ID}:events`;

  async function handleMessage(channelId: string, messageId: string, content: string, mentions: string[]) {
    console.log(`Received message in channel ${channelId}: ${content}`);
    
    const isMentioned = mentions.includes(BOT_ID);
    if (!isMentioned) {
      console.log('Bot not mentioned, ignoring message');
      return;
    }

    console.log('Bot was mentioned! Echoing back...');
    
    const response = `Echo from ${BOT_NAME}: ${content}`;
    
    await redis.xAdd(eventStreamKey, '*', {
      type: 'response',
      channelId,
      content: response,
      timestamp: new Date().toISOString()
    });

    console.log(`Echoed response: ${response}`);
  }

  const commandStreamKey = `bot:${BOT_ID}:commands`;
  const consumerGroup = `bot:${BOT_ID}:consumer`;
  const consumerId = 'main';

  try {
    await redis.xGroupCreate(commandStreamKey, consumerGroup, '0', {
      MKSTREAM: true
    });
  } catch (err: any) {
    if (!err.message.includes('BUSYGROUP')) {
      throw err;
    }
  }

  console.log('Listening for commands...');

  while (true) {
    try {
      const messages = await redis.xReadGroup(
        consumerGroup,
        consumerId,
        [{ key: commandStreamKey, id: '>' }],
        { COUNT: 1, BLOCK: 5000 }
      );

      if (messages && messages.length > 0) {
        for (const stream of messages) {
          for (const msg of stream.messages) {
            const data = msg.message;
            
            if (data.type === 'message') {
              await handleMessage(
                data.channelId,
                data.messageId,
                data.content,
                JSON.parse(data.mentions || '[]')
              );
            } else if (data.type === 'stop') {
              console.log('Stop command received');
              await redis.xAck(commandStreamKey, consumerGroup, msg.id);
              await redis.quit();
              process.exit(0);
            }

            await redis.xAck(commandStreamKey, consumerGroup, msg.id);
          }
        }
      }

      await redis.xAdd(eventStreamKey, '*', {
        type: 'health',
        status: 'healthy',
        timestamp: new Date().toISOString()
      }, { TRIM: { strategy: 'MAXLEN', threshold: 100, strategyModifier: '~' } });

    } catch (err) {
      console.error('Error processing commands:', err);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
}

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down...');
  process.exit(0);
});

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
