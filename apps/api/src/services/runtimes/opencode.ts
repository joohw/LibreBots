import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ModelBinding } from '@multi-agent/shared';
import { trustedMagpieGateway } from './magpie';
import { channelToolNames } from '../channel-mcp';

const run = promisify(execFile);

export async function generateOpenCodeReply(
  binding: ModelBinding,
  gatewayKey: string,
  persona: string,
  prompt: string,
  mcpUrl: string
): Promise<string> {
  const gateway = trustedMagpieGateway(binding.magpieGatewayUrl);
  const channelTools = channelToolNames.map((name) => `librebots_${name}`);
  const config = {
    update: 'disable',
    providers: {
      magpie: {
        name: 'Magpie',
        env: ['MAGPIE_GATEWAY_KEY'],
        package: '@opencode/ai/providers/openai-compatible',
        settings: { baseURL: `${gateway}/v1` },
        models: { [binding.magpieModelId]: { name: binding.name } }
      }
    },
    agents: { channel: { mode: 'primary', system: persona } },
    mcp: { servers: { librebots: { type: 'remote', url: mcpUrl, oauth: false, codemode: false, protocol: 'legacy' } } },
    permissions: [
      { action: '*', resource: '*', effect: 'deny' },
      ...channelTools.map((action) => ({ action, resource: '*', effect: 'allow' }))
    ],
    policies: [
      { action: 'tool.use', resource: '*', effect: 'deny' },
      ...channelTools.map((tool) => ({ action: 'tool.use', resource: `${tool}:*`, effect: 'allow' }))
    ]
  };
  const directory = await mkdtemp(join(tmpdir(), 'librebots-opencode-'));
  try {
    const { stdout } = await run('opencode', [
      'run', '--standalone', '--format', 'json', '--agent', 'channel',
      '--model', `magpie/${binding.magpieModelId}`, '--', prompt
    ], {
      cwd: directory,
      env: {
        PATH: process.env.PATH,
        HOME: directory,
        // Keep role text literal when OpenCode expands config placeholders.
        OPENCODE_CONFIG_CONTENT: JSON.stringify(config).replace(/\{(?=(?:env|file):)/g, '\\u007b'),
        MAGPIE_GATEWAY_KEY: gatewayKey
      },
      timeout: 90_000,
      maxBuffer: 1024 * 1024
    }).catch((error: NodeJS.ErrnoException) => {
      throw new Error(`OpenCode exited before returning a reply (${error.code ?? 'terminated'})`);
    });

    const events = stdout.split('\n').filter((line) => line.trim()).map((line) =>
      JSON.parse(line) as { type: string; part?: { text?: string } }
    );
    const reply = events.filter((event) => event.type === 'text')
      .map((event) => event.part?.text ?? '').join('\n').trim();
    if (events.some((event) => event.type === 'error') || !reply) {
      throw new Error('OpenCode returned no usable reply');
    }
    return reply;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
