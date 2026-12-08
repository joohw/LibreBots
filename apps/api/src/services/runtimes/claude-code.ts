import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { ModelBinding } from '@multi-agent/shared';
import { trustedMagpieGateway } from './magpie';
import { channelToolNames } from '../channel-mcp';

const run = promisify(execFile);

export async function generateClaudeCodeReply(
  binding: ModelBinding,
  gatewayKey: string,
  persona: string,
  prompt: string,
  mcpUrl: string
): Promise<string> {
  const gateway = trustedMagpieGateway(binding.magpieGatewayUrl);
  const directory = await mkdtemp(join(tmpdir(), 'librebots-claude-'));
  try {
    const invocation = run('claude', [
      '--bare', '--print', '--output-format', 'json',
      '--model', binding.magpieModelId,
      '--system-prompt', persona,
      '--tools', '', '--allowedTools', channelToolNames.map((name) => `mcp__librebots__${name}`).join(','),
      '--strict-mcp-config', '--mcp-config', JSON.stringify({
        mcpServers: { librebots: { type: 'http', url: mcpUrl } }
      }),
      '--no-session-persistence'
    ], {
      cwd: directory,
      env: {
        PATH: process.env.PATH,
        HOME: directory,
        CLAUDE_CONFIG_DIR: directory,
        ANTHROPIC_BASE_URL: gateway,
        ANTHROPIC_API_KEY: gatewayKey,
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1'
      },
      timeout: 90_000,
      maxBuffer: 1024 * 1024
    });
    invocation.child.stdin?.on('error', () => undefined);
    invocation.child.stdin?.end(prompt);

    const { stdout } = await invocation.catch((error: NodeJS.ErrnoException) => {
      throw new Error(`Claude Code exited before returning a reply (${error.code ?? 'terminated'})`);
    });
    const response = JSON.parse(stdout) as { is_error?: boolean; result?: string };
    if (response.is_error || typeof response.result !== 'string' || !response.result.trim()) {
      throw new Error('Claude Code returned no usable reply');
    }
    return response.result.trim();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
