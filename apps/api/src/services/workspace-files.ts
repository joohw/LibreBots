import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';
import { decodeAttachments } from './message-attachments';

const run = promisify(execFile);
export const sendChannelFilesInput = z.object({
  paths: z.array(z.string().trim().min(1).max(4096)).min(1).max(6),
  content: z.string().trim().max(4000).default('')
}).strict();

// Read inside the agent container, never from the API host. Arguments are data,
// not shell syntax. Bound reads and reject symlinks escaping the workspace.
const readFilesScript = `
import base64, json, os, stat, sys
root = os.path.realpath('/workspace')
files = []
total = 0
for value in json.loads(sys.argv[1]):
    path = os.path.realpath(os.path.join(root, value))
    if os.path.commonpath([root, path]) != root:
        raise ValueError('Files must be inside /workspace')
    fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
    with os.fdopen(fd, 'rb') as source:
        resolved = os.path.realpath('/proc/self/fd/' + str(source.fileno()))
        if os.path.commonpath([root, resolved]) != root or not stat.S_ISREG(os.fstat(source.fileno()).st_mode):
            raise ValueError('Only regular files inside /workspace can be sent')
        data = source.read(6 * 1024 * 1024 + 1)
    total += len(data)
    if not data or len(data) > 6 * 1024 * 1024 or total > 12 * 1024 * 1024:
        raise ValueError('Files must be nonempty, at most 6 MB each and 12 MB total')
    files.append({'name': os.path.basename(path), 'data': base64.b64encode(data).decode('ascii')})
print(json.dumps(files))
`;

export async function readWorkspaceFiles(paths: string[]) {
  const input = sendChannelFilesInput.parse({ paths });
  let stdout: string;
  try {
    ({ stdout } = await run('docker', [
      'exec', '--workdir', '/workspace', 'multi-agent-workspace',
      'python3', '-c', readFilesScript, JSON.stringify(input.paths)
    ], { timeout: 15_000, maxBuffer: 18 * 1024 * 1024 }));
  } catch {
    throw new Error('Could not read files. Use existing regular files inside /workspace, at most 6 MB each and 12 MB total.');
  }
  return decodeAttachments(JSON.parse(stdout));
}
