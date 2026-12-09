import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';
import { workspaceAccess } from './workspace-access';

const run = promisify(execFile);
const coordinate = z.number().int().min(0);
export const computerInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('screenshot') }).strict(),
  ...(['click', 'double_click', 'move'] as const).map((action) => z.object({
    action: z.literal(action), x: coordinate.max(1439), y: coordinate.max(899),
    button: z.number().int().min(1).max(3).optional()
  }).strict()),
  z.object({ action: z.literal('scroll'), direction: z.enum(['up', 'down']), amount: z.number().int().min(1).max(20).default(3) }).strict(),
  z.object({ action: z.literal('type'), text: z.string().min(1).max(8000) }).strict(),
  z.object({ action: z.literal('key'), key: z.string().regex(/^[a-zA-Z0-9_+]+$/).max(100) }).strict()
]);

export async function useWorkspaceComputer(input: unknown): Promise<{ image: string; path?: string }> {
  const action = computerInput.parse(input);
  return workspaceAccess.run(async () => {
    const { stdout } = await run('docker', ['exec', '--env', 'LANG=C.UTF-8', '--env', 'LC_ALL=C.UTF-8', '--workdir', '/workspace', 'multi-agent-workspace',
      'python3', '/usr/local/lib/workspace-computer.py', Buffer.from(JSON.stringify(action)).toString('base64')],
    { timeout: 15_000, maxBuffer: 12 * 1024 * 1024 });
    return JSON.parse(stdout) as { image: string; path?: string };
  });
}
