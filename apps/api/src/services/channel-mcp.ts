import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import express from 'express';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema, Tool } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

interface ChannelActions {
  manageScheduledTasks(command: unknown): Promise<unknown>;
  history(limit: number, before?: string): Promise<unknown>;
  readAttachment(attachmentId: string, offset: number): Promise<unknown>;
  runWorkspaceCommand(command: string): Promise<unknown>;
  listMembers(): Promise<unknown>;
  listBots(): Promise<unknown>;
  createChannel(input: CreateBotChannelInput): Promise<unknown>;
  sendMessage(recipientBotId: string, content: string): Promise<unknown>;
}

const createChannelInput = z.object({
  name: z.string().trim().min(1).max(100),
  botIds: z.array(z.string().uuid().transform((id) => id.toLowerCase())).min(1).max(6)
    .refine((ids) => new Set(ids).size === ids.length, 'Select distinct bot IDs'),
  includeUser: z.boolean(),
  openingMessage: z.string().trim().min(1).max(4000).optional()
}).strict();

export type CreateBotChannelInput = z.infer<typeof createChannelInput>;

const tools: Tool[] = [
  {
    name: 'manage_scheduled_tasks',
    description: 'Manage your own tasks in this channel at the direct request of the user. Create requires job.name, job.prompt, job.timezone (IANA), and job.schedule. Use {kind:"once",at:"ISO timestamp with UTC offset"} or {kind:"cron",expression:"five-field cron"}. Update accepts any subset of those fields and an id. Pause, resume, remove, and runs use an id. List needs only action. List first to resolve a task name.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { enum: ['create', 'list', 'update', 'pause', 'resume', 'remove', 'runs'] },
        id: { type: 'string', format: 'uuid' },
        job: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            prompt: { type: 'string' },
            timezone: { type: 'string' },
            schedule: {
              oneOf: [
                { type: 'object', properties: { kind: { const: 'once' }, at: { type: 'string' } },
                  required: ['kind', 'at'], additionalProperties: false },
                { type: 'object', properties: { kind: { const: 'cron' }, expression: { type: 'string' } },
                  required: ['kind', 'expression'], additionalProperties: false }
              ]
            }
          },
          additionalProperties: false
        }
      },
      required: ['action'],
      additionalProperties: false
    }
  },
  {
    name: 'run_workspace_command',
    description: 'Execute a Bash command on the shared agent computer. Every command starts in /workspace. Files in /workspace persist and are shared by all agents. The command has up to 25 seconds to run.',
    inputSchema: {
      type: 'object',
      properties: { command: { type: 'string', minLength: 1, maxLength: 16000 } },
      required: ['command'],
      additionalProperties: false
    }
  },
  {
    name: 'read_channel_attachment',
    description: 'Read text from a PDF or UTF-8 text attachment in the current channel. Use the attachment ID from the assignment or channel history. Pass nextOffset as offset to continue.',
    inputSchema: {
      type: 'object',
      properties: {
        attachmentId: { type: 'string', format: 'uuid' },
        offset: { type: 'integer', minimum: 0 }
      },
      required: ['attachmentId'],
      additionalProperties: false
    }
  },
  {
    name: 'channel_history',
    description: 'Read recent messages in your current channel, oldest first. Pass the oldest message ID as before to read earlier messages.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer', minimum: 1, maximum: 30 }, before: { type: 'string', format: 'uuid' } },
      additionalProperties: false
    }
  },
  {
    name: 'list_channel_members',
    description: 'List the current channel members with their names and bot IDs.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'list_bots',
    description: 'List all available bots with names and IDs, including bots outside the current channel.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  },
  {
    name: 'create_channel',
    description: 'Create a new channel with the selected bots. Set includeUser to false for a channel the user can watch without sending messages. If you are a member, optionally post an opening message and activate the other bots.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 100 },
        botIds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 6, uniqueItems: true },
        includeUser: { type: 'boolean' },
        openingMessage: { type: 'string', minLength: 1, maxLength: 4000 }
      },
      required: ['name', 'botIds', 'includeUser'],
      additionalProperties: false
    }
  },
  {
    name: 'send_channel_message',
    description: 'Post a public message in the current channel and notify one other bot using its member ID.',
    inputSchema: {
      type: 'object',
      properties: { recipientBotId: { type: 'string' }, content: { type: 'string', minLength: 1, maxLength: 4000 } },
      required: ['recipientBotId', 'content'],
      additionalProperties: false
    }
  }
];
export const channelToolNames = tools.map(({ name }) => name);
const relayInput = z.object({ recipientBotId: z.string().uuid(), content: z.string().trim().min(1).max(4000) }).strict();
const historyInput = z.object({ limit: z.number().int().min(1).max(30).default(12), before: z.string().uuid().optional() }).strict();
const workspaceCommandInput = z.object({ command: z.string().trim().min(1).max(16000) }).strict();
const attachmentInput = z.object({
  attachmentId: z.string().uuid(),
  offset: z.number().int().min(0).max(6 * 1024 * 1024).default(0)
}).strict();

export async function withChannelMcp<T>(
  actions: ChannelActions,
  run: (url: string) => Promise<T>,
  startTool: () => () => void
): Promise<T> {
  const path = `/mcp/${randomUUID()}`;
  const app = express();
  app.post(path, express.json({ limit: '32kb' }), async (req, res) => {
    const mcp = new Server({ name: 'librebots', version: '1.0.0' }, { capabilities: { tools: {} } });
    mcp.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
    mcp.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      const finishTool = startTool();
      try {
        let result;
        switch (params.name) {
          case 'manage_scheduled_tasks':
            result = await actions.manageScheduledTasks(params.arguments);
            break;
          case 'run_workspace_command': {
            const { command } = workspaceCommandInput.parse(params.arguments);
            result = await actions.runWorkspaceCommand(command);
            break;
          }
          case 'read_channel_attachment': {
            const { attachmentId, offset } = attachmentInput.parse(params.arguments);
            result = await actions.readAttachment(attachmentId, offset);
            break;
          }
          case 'channel_history': {
            const { limit, before } = historyInput.parse(params.arguments ?? {});
            result = await actions.history(limit, before);
            break;
          }
          case 'list_channel_members':
            result = await actions.listMembers();
            break;
          case 'list_bots':
            result = await actions.listBots();
            break;
          case 'create_channel':
            result = await actions.createChannel(createChannelInput.parse(params.arguments));
            break;
          case 'send_channel_message': {
            const { recipientBotId, content } = relayInput.parse(params.arguments);
            result = await actions.sendMessage(recipientBotId, content);
            break;
          }
          default:
            throw new Error('Unknown channel tool');
        }
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        const text = error instanceof Error && !('code' in error) ? error.message : 'Channel tool failed';
        return { isError: true, content: [{ type: 'text', text }] };
      } finally {
        finishTool();
      }
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.once('close', () => { void mcp.close(); });
    try {
      await mcp.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      if (!res.headersSent) res.sendStatus(500);
      else res.end();
    }
  });

  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Channel MCP listener unavailable');
    return await run(`http://127.0.0.1:${address.port}${path}`);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
