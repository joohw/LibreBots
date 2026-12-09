import { useState } from 'react';
import { AlertCircle, RotateCcw, LoaderCircle } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n/en';
import type { ChatReply } from '@/api';
import { BotAvatar } from '@/components/BotAvatar';
import { Button } from '@/components/ui/button';

import { replyErrorKey } from '../../../../packages/shared/src/reply-errors';

export function ChatReplyStatus({ reply, bot, canRetry, onRetry, showAvatar = true }: {
  reply: ChatReply;
  bot?: { name: string; avatarId: number };
  canRetry: boolean;
  onRetry: () => Promise<void>;
  showAvatar?: boolean;
}) {
  const { t } = useI18n();
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState<TranslationKey>();
  const failed = reply.state === 'failed';
  const name = bot?.name ?? t('chat.unknownBot');
  const errorKey = replyErrorKey(reply.errorCode);

  async function retry() {
    if (retrying) return;
    setRetrying(true);
    setError(undefined);
    try { await onRetry(); }
    catch (cause) {
      setError(cause instanceof Error && ['chat.retryConflict', 'chat.retryUnavailable'].includes(cause.message)
        ? cause.message as TranslationKey : 'chat.retryError');
    } finally { setRetrying(false); }
  }

  return (
    <div className="message message-reply-status">
      {showAvatar && <BotAvatar id={bot?.avatarId ?? 1} botId={reply.botId} className="message-avatar" label={name} />}
      <div className="message-body">
        {failed ? <div className="message-content message-reply-error" role="status">
          <p className="flex items-center gap-2 font-medium"><AlertCircle className="size-4 shrink-0" aria-hidden="true" />{t('chat.replyFailed', { name })}</p>
          <p className="mt-1 text-sm">{t(errorKey)}{reply.errorDetail && <span className="ml-1 text-muted-foreground">({reply.errorDetail})</span>}</p>
          {canRetry && <Button type="button" variant="outline" size="sm" className="mt-3" disabled={retrying} onClick={() => void retry()}>
            <RotateCcw className={retrying ? 'size-3.5 animate-spin' : 'size-3.5'} aria-hidden="true" />
            {t(retrying ? 'chat.retrying' : 'chat.retryReply')}
          </Button>}
          {error && <p className="mt-2 text-sm" role="alert">{t(error)}</p>}
        </div> : <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground" role="status">
          <LoaderCircle className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t(reply.state === 'queued' ? 'chat.replyQueued' : 'chat.replying', { name })}
        </p>}
      </div>
    </div>
  );
}
