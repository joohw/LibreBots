import type { TranslationKey } from './translations/en';
const reasons: Record<string, TranslationKey> = {
  http_429: 'chat.replyError.rateLimit', http_401: 'chat.replyError.auth', http_403: 'chat.replyError.forbidden',
  http_404: 'chat.replyError.model', timeout: 'chat.replyError.timeout', connection: 'chat.replyError.connection',
  http_400: 'chat.replyError.request', http_402: 'chat.replyError.quota', http_408: 'chat.replyError.timeout',
  configuration: 'chat.replyError.configuration', empty: 'chat.replyError.empty', runtime: 'chat.replyError.runtime',
  tool_limit: 'chat.replyError.toolLimit', interrupted: 'chat.replyError.interrupted',
};
export function replyErrorKey(code: string | null): TranslationKey {
  return reasons[code ?? ''] ?? (code?.startsWith('http_5') ? 'chat.replyError.server' : 'chat.replyError.unknown');
}
