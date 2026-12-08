import { createClient } from 'redis';

export type RedisClient = ReturnType<typeof createClient>;

export async function createRedisClient(): Promise<RedisClient> {
  const client = createClient({
    url: process.env.REDIS_URL || 'redis://localhost:6379'
  });

  client.on('error', (err) => console.error('Redis Client Error', err));
  await client.connect();

  return client;
}

export class MessageBus {
  constructor(private redis: RedisClient) {}

  async publishMessage(channelId: string, message: any): Promise<void> {
    const streamKey = `channel:${channelId}:messages`;
    await this.redis.xAdd(streamKey, '*', message);
  }

  async subscribeToChannel(channelId: string, botId: string, callback: (message: any) => void): Promise<void> {
    const streamKey = `channel:${channelId}:messages`;
    const consumerGroup = `channel:${channelId}:consumers`;
    const consumerId = `bot:${botId}`;

    try {
      await this.redis.xGroupCreate(streamKey, consumerGroup, '0', {
        MKSTREAM: true
      });
    } catch (err: any) {
      if (!err.message.includes('BUSYGROUP')) {
        throw err;
      }
    }

    const processMessages = async () => {
      while (true) {
        try {
          const messages = await this.redis.xReadGroup(
            consumerGroup,
            consumerId,
            [{ key: streamKey, id: '>' }],
            { COUNT: 1, BLOCK: 1000 }
          );

          if (messages && messages.length > 0) {
            for (const stream of messages) {
              for (const msg of stream.messages) {
                callback(msg.message);
                await this.redis.xAck(streamKey, consumerGroup, msg.id);
              }
            }
          }
        } catch (err) {
          console.error('Error reading from stream:', err);
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    };

    processMessages();
  }
}
