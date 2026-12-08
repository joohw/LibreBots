import { randomUUID } from 'node:crypto';
import { DatabaseClient, MessageRepository } from '@multi-agent/database';
import { isMessageDrivenRuntime, RuntimeType } from '@multi-agent/shared';
import { CronExpressionParser } from 'cron-parser';
import { z } from 'zod';
import type { PoolClient } from 'pg';

const uuid = z.string().uuid().transform((value) => value.toLowerCase());
const scheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('once'), at: z.string().datetime({ offset: true }) }).strict(),
  z.object({ kind: z.literal('cron'), expression: z.string().trim().max(128)
    .refine((expression) => expression.split(/\s+/).length === 5, 'Use a five-field cron expression') }).strict()
]);
const fields = z.object({
  name: z.string().trim().min(1).max(100),
  prompt: z.string().trim().min(1).max(12000),
  timezone: z.string().trim().min(1).max(100),
  schedule: scheduleSchema
}).strict();
const target = z.object({ botId: uuid, channelId: uuid });
const updateFields = fields.partial().refine((value) => Object.keys(value).length > 0, 'Provide at least one field');
const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), job: fields }).strict(),
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('update'), id: uuid, job: updateFields }).strict(),
  z.object({ action: z.literal('pause'), id: uuid }).strict(),
  z.object({ action: z.literal('resume'), id: uuid }).strict(),
  z.object({ action: z.literal('remove'), id: uuid }).strict(),
  z.object({ action: z.literal('runs'), id: uuid }).strict()
]);

type Scope = z.infer<typeof target>;
type Schedule = z.infer<typeof scheduleSchema>;
type Job = z.infer<typeof fields> & Scope & {
  id: string; state: 'active' | 'paused' | 'completed' | 'removed'; nextRunAt: Date | null;
};
export type ScheduledClaim = Scope & {
  id: string; name: string; prompt: string; scheduledAt: Date; token: string;
  agentStatus: 'running' | 'succeeded'; agentAttempts: number; deliveryAttempts: number;
};
type Pool = ReturnType<DatabaseClient['getPool']>;
type Client = PoolClient;
const jobColumns = 'id, name, prompt, timezone, schedule, state, bot_id AS "botId", channel_id AS "channelId", next_run_at AS "nextRunAt"';
const maxAttempts = 3;

export class ScheduleError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export class ScheduledTargetError extends Error {}

function cronNext(schedule: Extract<Schedule, { kind: 'cron' }>, timezone: string, now: Date): Date {
  return CronExpressionParser.parse(schedule.expression, { tz: timezone, currentDate: now }).next().toDate();
}

function firstRun(schedule: Schedule, timezone: string, now: Date, resume = false): Date {
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw new ScheduleError('Use an IANA time zone, such as Asia/Shanghai');
  }

  if (schedule.kind === 'once') {
    const at = new Date(schedule.at);
    if (!Number.isFinite(at.getTime()) || (!resume && at <= now)) {
      throw new ScheduleError('A one-time schedule must use a future timestamp with an offset');
    }
    return at;
  }
  try {
    return cronNext(schedule, timezone, now);
  } catch {
    throw new ScheduleError('Invalid cron expression or no upcoming occurrence');
  }
}

export class ScheduledJobs {
  constructor(private readonly pool: Pool) {}

  private async transaction<T>(run: (client: Client) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await run(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async assertTarget(client: Client, { botId, channelId }: Scope) {
    const { rows } = await client.query(
      `SELECT bots.runtime_type FROM channel_members JOIN bots ON bots.id = bot_id
       WHERE bot_id = $1 AND channel_id = $2 FOR KEY SHARE OF channel_members, bots`, [botId, channelId]);
    if (!rows[0]) throw new ScheduleError('Bot must belong to the target channel', 403);
    if (!isMessageDrivenRuntime(rows[0].runtime_type as RuntimeType)) {
      throw new ScheduleError('This Bot runtime does not support scheduled turns');
    }
  }

  async manage(input: unknown, scope?: Scope) {
    const { target: requestedTarget, ...rest } = z.object({ target: target.optional() }).passthrough().parse(input);
    const command = actionSchema.parse(rest);
    if (scope && requestedTarget) throw new ScheduleError('The task belongs to this Bot and channel');
    return this.transaction(async (client) => {
      if (scope) await this.assertTarget(client, scope);
      if (command.action === 'list') {
        const where = scope ? 'AND bot_id = $1 AND channel_id = $2' : '';
        return (await client.query<Job>(`SELECT ${jobColumns} FROM scheduled_jobs
          WHERE state <> 'removed' ${where} ORDER BY created_at DESC, id`,
        scope ? [scope.botId, scope.channelId] : [])).rows;
      }
      if (command.action === 'create') {
        const destination = scope ?? requestedTarget;
        if (!destination) throw new ScheduleError('Select a Bot and channel');
        if (!scope) await this.assertTarget(client, destination);
        const { name, prompt, timezone, schedule } = command.job;
        const now = await this.now(client);
        const next = firstRun(schedule, timezone, now);
        return (await client.query<Job>(`INSERT INTO scheduled_jobs (bot_id, channel_id, name, prompt, timezone, schedule, next_run_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${jobColumns}`,
        [destination.botId, destination.channelId, name, prompt, timezone, schedule, next])).rows[0];
      }

      const where = scope ? 'AND bot_id = $2 AND channel_id = $3' : '';
      const { rows: [job] } = await client.query<Job>(`SELECT ${jobColumns} FROM scheduled_jobs
        WHERE id = $1 AND state <> 'removed' ${where} FOR UPDATE`,
      scope ? [command.id, scope.botId, scope.channelId] : [command.id]);
      if (!job) throw new ScheduleError('Scheduled task not found', 404);
      if (command.action === 'runs') {
        return (await client.query(`SELECT id, scheduled_at AS "scheduledAt", agent_status AS "agentStatus",
          delivery_status AS "deliveryStatus", agent_error AS "agentError", delivery_error AS "deliveryError",
          agent_attempts AS "agentAttempts", delivery_attempts AS "deliveryAttempts", message_id AS "messageId"
          FROM scheduled_runs WHERE job_id = $1 ORDER BY scheduled_at DESC LIMIT 30`, [job.id])).rows;
      }

      const originalState = job.state;
      switch (command.action) {
        case 'update': {
          await this.assertTarget(client, job);
          Object.assign(job, command.job);
          if (command.job.schedule || command.job.timezone) {
            job.nextRunAt = firstRun(job.schedule, job.timezone, await this.now(client));
            if (job.state === 'completed') job.state = 'paused';
          }
          break;
        }
        case 'pause':
          if (job.state === 'active') job.state = 'paused';
          break;
        case 'resume':
          if (job.state === 'paused') {
            await this.assertTarget(client, job);
            job.nextRunAt = firstRun(job.schedule, job.timezone, await this.now(client), true);
            job.state = 'active';
          } else if (job.state === 'completed') {
            throw new ScheduleError('Set a new schedule before resuming a completed task', 409);
          }
          break;
        case 'remove':
          job.state = 'removed';
          break;
      }

      if (job.state === 'removed' || job.state === 'paused' || originalState === 'paused') {
        await client.query(`UPDATE scheduled_runs SET agent_status = 'cancelled', delivery_status = 'skipped'
          WHERE job_id = $1 AND agent_status = 'queued'`, [job.id]);
      }
      return (await client.query<Job>(`UPDATE scheduled_jobs
        SET name = $2, prompt = $3, timezone = $4, schedule = $5, state = $6, next_run_at = $7
        WHERE id = $1 RETURNING ${jobColumns}`,
      [job.id, job.name, job.prompt, job.timezone, job.schedule, job.state, job.nextRunAt])).rows[0];
    });
  }

  private async now(client: Client): Promise<Date> {
    return (await client.query('SELECT now() AS now')).rows[0].now;
  }

  async enqueueDue() {
    await this.transaction(async (client) => {
      const now = await this.now(client);
      const { rows } = await client.query<Job>(`SELECT ${jobColumns} FROM scheduled_jobs
        WHERE state = 'active' AND next_run_at <= $1 ORDER BY next_run_at LIMIT 32 FOR UPDATE SKIP LOCKED`, [now]);
      for (const job of rows) {
        await client.query(`INSERT INTO scheduled_runs (job_id, scheduled_at, name, prompt)
          VALUES ($1,$2,$3,$4) ON CONFLICT (job_id, scheduled_at) DO NOTHING`,
        [job.id, job.nextRunAt, job.name, job.prompt]);
        const next = job.schedule.kind === 'cron' ? cronNext(job.schedule, job.timezone, now) : null;
        await client.query('UPDATE scheduled_jobs SET next_run_at = $2, state = $3 WHERE id = $1',
          [job.id, next, next ? 'active' : 'completed']);
      }
    });
  }

  async claim(): Promise<ScheduledClaim | undefined> {
    const token = randomUUID();
    return this.transaction(async (client) => {
      await client.query(`UPDATE scheduled_runs r SET agent_status = 'cancelled', delivery_status = 'skipped',
        agent_error = 'Execution interrupted while task was disabled', lease_until = NULL, claim_token = NULL
        FROM scheduled_jobs j WHERE j.id = r.job_id AND j.state IN ('paused', 'removed')
          AND r.agent_status = 'running' AND r.lease_until <= now()`);
      await client.query(`UPDATE scheduled_runs SET agent_status = 'failed', delivery_status = 'skipped',
        agent_error = 'Execution lease expired', lease_until = NULL, claim_token = NULL
        WHERE agent_status = 'running' AND agent_attempts >= $1 AND lease_until <= now()`, [maxAttempts]);
      await client.query(`UPDATE scheduled_runs SET delivery_status = 'failed',
        delivery_error = 'Delivery lease expired', lease_until = NULL, claim_token = NULL
        WHERE delivery_status = 'pending' AND delivery_attempts >= $1 AND lease_until <= now()`, [maxAttempts]);

      const { rows } = await client.query<ScheduledClaim>(`WITH candidate AS (
        SELECT r.id, j.bot_id, j.channel_id
        FROM scheduled_runs r JOIN scheduled_jobs j ON j.id = r.job_id
        WHERE r.available_at <= now() AND (r.lease_until IS NULL OR r.lease_until <= now())
          AND (r.delivery_status = 'pending'
            OR (r.agent_status IN ('queued', 'running') AND j.state IN ('active', 'completed')))
        ORDER BY (r.delivery_status = 'pending') DESC, r.available_at, r.scheduled_at
        LIMIT 1 FOR UPDATE OF j, r SKIP LOCKED
      )
      UPDATE scheduled_runs r SET claim_token = $1, lease_until = now() + interval '60 seconds',
        agent_attempts = agent_attempts + CASE WHEN r.delivery_status = 'pending' THEN 0 ELSE 1 END,
        delivery_attempts = delivery_attempts + CASE WHEN r.delivery_status = 'pending' THEN 1 ELSE 0 END,
        agent_status = CASE WHEN r.delivery_status = 'pending' THEN 'succeeded' ELSE 'running' END
      FROM candidate c WHERE r.id = c.id
      RETURNING r.id, r.name, r.prompt, r.scheduled_at AS "scheduledAt", r.claim_token AS token,
        c.bot_id AS "botId", c.channel_id AS "channelId", r.agent_status AS "agentStatus",
        r.agent_attempts AS "agentAttempts", r.delivery_attempts AS "deliveryAttempts"`, [token]);
      return rows[0];
    });
  }

  async renew(run: ScheduledClaim): Promise<boolean> {
    const result = await this.pool.query(`UPDATE scheduled_runs SET lease_until = now() + interval '60 seconds'
      WHERE id = $1 AND claim_token = $2 AND lease_until > now()`, [run.id, run.token]);
    return result.rowCount === 1;
  }

  async saveResult(run: ScheduledClaim, result: string) {
    await this.pool.query(`UPDATE scheduled_runs SET agent_status = 'succeeded', delivery_status = 'pending',
      result = $3, agent_error = NULL, available_at = now(), claim_token = NULL, lease_until = NULL
      WHERE id = $1 AND claim_token = $2 AND lease_until > now()`, [run.id, run.token, result]);
  }

  async recordFailure(run: ScheduledClaim, error: unknown) {
    const message = (error instanceof Error ? error.message : 'Unknown error').slice(0, 1000);
    const terminal = error instanceof ScheduledTargetError || error instanceof ScheduleError;
    if (run.agentStatus === 'running') {
      const retry = !terminal && run.agentAttempts < maxAttempts;
      await this.pool.query(`UPDATE scheduled_runs r SET
        agent_status = CASE WHEN $4 AND j.state IN ('active', 'completed') THEN 'queued' ELSE 'failed' END,
        delivery_status = CASE WHEN $4 AND j.state IN ('active', 'completed') THEN 'waiting' ELSE 'skipped' END,
        agent_error = $3, available_at = now() + $5 * interval '1 second', claim_token = NULL, lease_until = NULL
        FROM scheduled_jobs j WHERE j.id = r.job_id AND r.id = $1 AND r.claim_token = $2 AND r.lease_until > now()`,
      [run.id, run.token, message, retry, 5 ** run.agentAttempts]);
    } else {
      const retry = !terminal && run.deliveryAttempts < maxAttempts;
      await this.pool.query(`UPDATE scheduled_runs SET delivery_status = $4, delivery_error = $3,
        available_at = now() + $5 * interval '1 second', claim_token = NULL, lease_until = NULL
        WHERE id = $1 AND claim_token = $2 AND lease_until > now()`,
      [run.id, run.token, message, retry ? 'pending' : 'failed', 5 ** run.deliveryAttempts]);
    }
  }

  async deliver(run: ScheduledClaim) {
    return this.transaction(async (client) => {
      const { rows: [row] } = await client.query<{ result: string }>(`SELECT result FROM scheduled_runs
        WHERE id = $1 AND claim_token = $2 AND lease_until > now() AND delivery_status = 'pending' FOR UPDATE`,
      [run.id, run.token]);
      if (!row) return;
      await this.assertTarget(client, run);
      const message = await new MessageRepository(client).create(run.channelId, run.botId, row.result, []);
      await client.query(`UPDATE scheduled_runs SET delivery_status = 'delivered', delivery_error = NULL,
        message_id = $2, claim_token = NULL, lease_until = NULL WHERE id = $1`, [run.id, message.id]);
      return message;
    });
  }
}
