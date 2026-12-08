import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

function detectMediaType(data: Buffer): string {
  if (data.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (['GIF87a', 'GIF89a'].includes(data.toString('ascii', 0, 6))) return 'image/gif';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return 'application/octet-stream';
}

export function decodeAttachments(files: { name: string; data: string }[]) {
  let totalSize = 0;
  return files.map((file) => {
    const data = Buffer.from(file.data, 'base64');
    if (!data.length || data.toString('base64') !== file.data) {
      throw Object.assign(new Error('Invalid attachment data'), { status: 400 });
    }
    totalSize += data.length;
    if (data.length > 6 * 1024 * 1024 || totalSize > 12 * 1024 * 1024) {
      throw Object.assign(new Error('Attachments must be at most 6 MB each and 12 MB total'), { status: 413 });
    }
    const name = file.name.replace(/[\\/\p{Cc}]/gu, '_');
    return { name, mediaType: detectMediaType(data), data };
  });
}

export async function readAttachmentText(file: { name: string; data: Buffer }, offset: number) {
  let text: string;
  if (detectMediaType(file.data) === 'application/pdf') {
    const extraction = run('pdftotext', ['-layout', '-enc', 'UTF-8', '-', '-'], {
      timeout: 10_000,
      maxBuffer: 2 * 1024 * 1024
    });
    extraction.child.stdin?.on('error', () => undefined);
    extraction.child.stdin?.end(file.data);
    try {
      text = (await extraction).stdout;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error('PDF text extraction requires pdftotext on the API server');
      }
      throw new Error('Could not extract PDF text within the processing limits');
    }
    if (!text.trim()) throw new Error('This PDF has no extractable text. Scanned pages require OCR.');
  } else if (/\.(txt|md|csv|tsv|json|ya?ml|log)$/i.test(file.name)) {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(file.data);
    } catch {
      throw new Error('This attachment is not valid UTF-8 text');
    }
    if (text.includes('\0')) throw new Error('This attachment contains binary data');
  } else {
    throw new Error('Attachment text reading supports PDFs and common UTF-8 text files');
  }

  const end = Math.min(offset + 12_000, text.length);
  return { text: text.slice(offset, end), nextOffset: end < text.length ? end : null };
}
