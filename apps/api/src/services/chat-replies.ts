import type { Pool } from 'pg';

export type ReplyFailure = { code: string; detail?: string };

// Compare source-message order, not failure time: an older slow request can fail last.
// Include successful attempts and replies outside the currently loaded message page.
const latestReply = `NOT EXISTS (
  SELECT 1 FROM chat_replies newer
  JOIN messages newer_message ON newer_message.id = newer.message_id
  JOIN messages source ON source.id = replies.message_id
  WHERE newer.bot_id = replies.bot_id AND newer_message.channel_id = source.channel_id
    AND (newer_message.created_at, newer_message.id) > (source.created_at, source.id)
) AND NOT EXISTS (
  SELECT 1 FROM messages response JOIN messages source ON source.id = replies.message_id
  WHERE response.channel_id = source.channel_id AND response.author_bot_id = replies.bot_id
    AND (response.created_at, response.id) > (source.created_at, source.id)
)`;

export function describeReplyError(error: unknown): ReplyFailure {
  const message = error instanceof Error ? error.message : '';
  const status = message.match(/Magpie returned HTTP (\d{3})/);
  if (status) return { code: `http_${status[1]}`, detail: `HTTP ${status[1]}` };
  if (error instanceof Error && (['TimeoutError', 'AbortError'].includes(error.name) || /timed?\s*out|ETIMEDOUT/.test(message))) {
    return { code: 'timeout' };
  }
  if (/fetch failed|ECONNREFUSED|ENOTFOUND|ECONNRESET/.test(message)) return { code: 'connection' };
  if (/requires a model binding|configured Magpie gateway/.test(message)) return { code: 'configuration' };
  if (/empty.*reply|no usable reply/i.test(message)) return { code: 'empty' };
  if (/exited before returning a reply/.test(message)) return { code: 'runtime' };
  if (/tool call limit|Too many channel tool calls/.test(message)) return { code: 'tool_limit' };
  return { code: 'unknown' };
}

export class ChatReplies {
  constructor(private pool: Pick<Pool, 'query'>) {}

  async interruptPending() {
    await this.pool.query(`UPDATE chat_replies SET state = 'failed', error_code = 'interrupted',
      error_detail = NULL, updated_at = NOW() WHERE state IN ('queued', 'running')`);
  }

  async create(messageId: string, botId: string, isLead: boolean, agentDepth: number): Promise<boolean> {
    const result = await this.pool.query(`INSERT INTO chat_replies (message_id, bot_id, state, is_lead, agent_depth)
      VALUES ($1, $2, 'queued', $3, $4) ON CONFLICT DO NOTHING RETURNING message_id`,
    [messageId, botId, isLead, agentDepth]);
    return Boolean(result.rows.length);
  }

  async claimRetry(messageId: string, botId: string, attempts: number) {
    const result = await this.pool.query(`UPDATE chat_replies AS replies SET state = 'queued', attempts = attempts + 1,
      error_code = NULL, error_detail = NULL, updated_at = NOW()
      WHERE message_id = $1 AND bot_id = $2 AND state = 'failed' AND attempts = $3
        AND (${latestReply}) RETURNING is_lead, agent_depth`, [messageId, botId, attempts]);
    return result.rows[0] as { is_lead: boolean; agent_depth: number } | undefined;
  }

  async running(messageId: string, botId: string) {
    await this.pool.query(`UPDATE chat_replies SET state = 'running', updated_at = NOW()
      WHERE message_id = $1 AND bot_id = $2 AND state = 'queued'`, [messageId, botId]);
  }

  async fail(messageId: string, botId: string, failure: ReplyFailure) {
    // Never turn a committed reply into a retryable failure after a notification error.
    await this.pool.query(`UPDATE chat_replies SET state = 'failed', error_code = $3, error_detail = $4,
      updated_at = NOW() WHERE message_id = $1 AND bot_id = $2 AND state IN ('queued', 'running')`,
    [messageId, botId, failure.code, failure.detail ?? null]);
  }

  async list(channelId: string, messageIds: string[]) {
    const result = await this.pool.query(`SELECT replies.message_id AS "messageId", replies.bot_id AS "botId",
      replies.state, replies.attempts, replies.error_code AS "errorCode", replies.error_detail AS "errorDetail",
      (replies.state = 'failed' AND (${latestReply})) AS "canRetry"
      FROM chat_replies replies JOIN messages ON messages.id = replies.message_id
      JOIN channel_members members ON members.channel_id = messages.channel_id AND members.bot_id = replies.bot_id
      WHERE messages.channel_id = $1 AND messages.id = ANY($2::uuid[]) AND replies.state <> 'succeeded'
      ORDER BY messages.created_at, replies.bot_id`, [channelId, messageIds]);
    return result.rows;
  }
}
