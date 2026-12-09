import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { workspaceAccess } from './workspace-access';

const run = promisify(execFile);
const outputLimit = 24_000;

export async function runWorkspaceCommand(command: string) {
  return workspaceAccess.run(() => executeWorkspaceCommand(command));
}

async function executeWorkspaceCommand(command: string) {
  const args = [
    'exec', '--env', 'LANG=C.UTF-8', '--env', 'LC_ALL=C.UTF-8', '--workdir', '/workspace', 'multi-agent-workspace',
    'timeout', '-k', '2', '25', 'bash', '-c', command
  ];

  try {
    const { stdout, stderr } = await run('docker', args, { timeout: 30_000, maxBuffer: 256 * 1024 });
    return { exitCode: 0, stdout: stdout.slice(0, outputLimit), stderr: stderr.slice(0, outputLimit),
      truncated: stdout.length > outputLimit || stderr.length > outputLimit };
  } catch (error) {
    const failure = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string };
    if (failure.code === 'ENOENT') throw new Error('Docker is unavailable on the API server');
    if (failure.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
      throw new Error('Command output exceeded the terminal limit. Redirect large output to a file in /workspace.');
    }
    if (typeof failure.code !== 'number') throw new Error('Workspace command did not finish within the execution limit');
    const stdout = failure.stdout ?? '';
    const stderr = failure.stderr ?? '';
    return { exitCode: failure.code, stdout: stdout.slice(0, outputLimit), stderr: stderr.slice(0, outputLimit),
      truncated: stdout.length > outputLimit || stderr.length > outputLimit };
  }
}
