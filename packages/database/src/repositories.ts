import { Pool } from 'pg';
import { Role, Bot, Channel, ChannelMember, Message, ModelBinding, RuntimeType, BotStatus, isMessageDrivenRuntime } from '@multi-agent/shared';

export class RoleRepository {
  constructor(private pool: Pool) {}

  async create(name: string, persona: string): Promise<Role> {
    const result = await this.pool.query(
      'INSERT INTO roles (name, persona) VALUES ($1, $2) RETURNING *',
      [name, persona]
    );
    return this.mapRole(result.rows[0]);
  }

  async findById(id: string): Promise<Role | null> {
    const result = await this.pool.query('SELECT * FROM roles WHERE id = $1', [id]);
    return result.rows[0] ? this.mapRole(result.rows[0]) : null;
  }

  async findAll(): Promise<Role[]> {
    const result = await this.pool.query('SELECT * FROM roles ORDER BY created_at DESC');
    return result.rows.map(this.mapRole);
  }

  private mapRole(row: any): Role {
    return {
      id: row.id,
      name: row.name,
      persona: row.persona,
      kind: row.kind,
      createdAt: row.created_at
    };
  }
}

export class BotRepository {
  constructor(private pool: Pool) {}

  async create(
    name: string,
    roleId: string | undefined,
    runtimeType: RuntimeType,
    modelBindingId?: string,
    avatarId = 1,
    welcomeMessage = `Hi, I’m ${name}. What can I help you with today?`
  ): Promise<Bot & { defaultChannel: Channel }> {
    const workspaceVolume = `bot_workspace_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `INSERT INTO bots (name, role_id, runtime_type, workspace_volume, model_binding_id, avatar_id)
         SELECT $1, $2::uuid, $3, $4, $5, $6
         WHERE $2::uuid IS NULL OR EXISTS (SELECT 1 FROM roles WHERE id = $2 AND kind = 'bot')
         RETURNING *`,
        [name, roleId ?? null, runtimeType, workspaceVolume, modelBindingId || null, avatarId]
      );
      if (!result.rows[0]) {
        throw Object.assign(new Error('A Bot role is required'), { status: 400 });
      }
      const bot = this.mapBot(result.rows[0]);
      const channels = new ChannelRepository(client);
      const defaultChannel = await channels.create(name);
      await channels.addMember(defaultChannel.id, bot.id);
      await client.query('UPDATE channels SET default_bot_id = $2 WHERE id = $1', [defaultChannel.id, bot.id]);
      const messages = new MessageRepository(client);
      await messages.create(defaultChannel.id, bot.id, welcomeMessage, []);
      const channel = await channels.findById(defaultChannel.id);
      await client.query('COMMIT');
      return {
        ...bot,
        defaultChannel: channel ?? { ...defaultChannel, defaultBotId: bot.id }
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async findById(id: string): Promise<Bot | null> {
    const result = await this.pool.query('SELECT * FROM bots WHERE id = $1', [id]);
    return result.rows[0] ? this.mapBot(result.rows[0]) : null;
  }

  async findAll(): Promise<Bot[]> {
    const result = await this.pool.query('SELECT * FROM bots ORDER BY created_at DESC');
    return result.rows.map(this.mapBot);
  }

  async updateAvatar(id: string, avatarId: number): Promise<Bot | null> {
    const result = await this.pool.query(
      'UPDATE bots SET avatar_id = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [id, avatarId]
    );
    return result.rows[0] ? this.mapBot(result.rows[0]) : null;
  }

  async updateModelBinding(id: string, modelBindingId: string): Promise<Bot | null> {
    const result = await this.pool.query(
      'UPDATE bots SET model_binding_id = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
      [id, modelBindingId]
    );
    return result.rows[0] ? this.mapBot(result.rows[0]) : null;
  }

  async updateStatus(id: string, status: BotStatus, containerId?: string): Promise<void> {
    await this.pool.query(
      'UPDATE bots SET status = $1, container_id = $2, updated_at = NOW() WHERE id = $3',
      [status, containerId || null, id]
    );
  }

  private mapBot(row: any): Bot {
    return {
      id: row.id,
      name: row.name,
      roleId: row.role_id,
      avatarId: row.avatar_id,
      runtimeType: row.runtime_type as RuntimeType,
      status: isMessageDrivenRuntime(row.runtime_type)
        ? undefined
        : row.status as BotStatus,
      workspaceVolume: row.workspace_volume,
      containerId: row.container_id,
      modelBindingId: row.model_binding_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}

// Keep full timestamp precision and the same UUID tie-breaker as message ordering.
const messageCursor = `to_char(messages.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') || '/' || messages.id::text`;

export class ChannelRepository {
  constructor(private pool: Pick<Pool, 'query'>) {}

  async create(name: string, includeUser = true): Promise<Channel> {
    const result = await this.pool.query(
      'INSERT INTO channels (name, include_user) VALUES ($1, $2) RETURNING *',
      [name, includeUser]
    );
    return this.mapChannel(result.rows[0]);
  }

  async createFromBot(name: string, includeUser: boolean, creationKey: string): Promise<{ id: string; created: boolean }> {
    const inserted = await this.pool.query(
      `INSERT INTO channels (name, include_user, bot_creation_key) VALUES ($1, $2, $3)
       ON CONFLICT (bot_creation_key) DO NOTHING RETURNING id`,
      [name, includeUser, creationKey]
    );
    if (inserted.rowCount) return { id: inserted.rows[0].id, created: true };

    const existing = await this.pool.query('SELECT id FROM channels WHERE bot_creation_key = $1', [creationKey]);
    if (!existing.rowCount) throw new Error('Created channel no longer exists');
    return { id: existing.rows[0].id, created: false };
  }

  async findById(id: string): Promise<Channel | null> {
    const result = await this.pool.query(`${this.channelWithAvatars} WHERE channels.id = $1`, [id]);
    return result.rows[0] ? this.mapChannel(result.rows[0]) : null;
  }

  async findAll(): Promise<Channel[]> {
    const result = await this.pool.query(`${this.channelWithAvatars} ORDER BY channels.created_at DESC`);
    return result.rows.map(this.mapChannel);
  }

  async updateReadState(channelId: string, unread: boolean, cursor: string | null): Promise<Pick<Channel, 'readCursor' | 'manuallyUnread'> | null> {
    const messageId = cursor?.split('/')[1] ?? null;
    const result = await this.pool.query(
      `UPDATE channels
       SET read_cursor = GREATEST(read_cursor, $3::text COLLATE "C"),
           manually_unread = CASE WHEN $3::text < read_cursor THEN manually_unread ELSE $2 END
       WHERE channels.id = $1 AND ($3::text IS NULL OR EXISTS (
         SELECT 1 FROM messages WHERE messages.id = $4 AND messages.channel_id = channels.id
           AND (${messageCursor}) = $3
       ))
       RETURNING read_cursor, manually_unread`,
      [channelId, unread, cursor, messageId]
    );
    const row = result.rows[0];
    return row ? { readCursor: row.read_cursor, manuallyUnread: row.manually_unread } : null;
  }

  async rename(channelId: string, name: string, renameBot: boolean): Promise<Channel | null> {
    const changed = await this.pool.query(
      'UPDATE channels SET name = $2 WHERE id = $1 RETURNING default_bot_id',
      [channelId, name]
    );
    if (!changed.rowCount) return null;
    if (renameBot) {
      const botId = changed.rows[0].default_bot_id;
      if (!botId) {
        throw Object.assign(new Error('Only the default channel can rename its Bot'), { status: 409 });
      }
      await this.pool.query('UPDATE bots SET name = $2, updated_at = NOW() WHERE id = $1', [botId, name]);
    }
    return this.findById(channelId);
  }

  // Call inside a transaction. Bot deletion cascades to the default channel and group memberships.
  async delete(channelId: string): Promise<{ deletedBotId: string | null } | null> {
    const channel = await this.pool.query(
      'SELECT default_bot_id FROM channels WHERE id = $1 FOR UPDATE',
      [channelId]
    );
    if (!channel.rowCount) return null;
    const botId = channel.rows[0].default_bot_id;
    if (!botId) {
      await this.pool.query('DELETE FROM channels WHERE id = $1', [channelId]);
      return { deletedBotId: null };
    }

    const bot = await this.pool.query('SELECT name FROM bots WHERE id = $1 FOR UPDATE', [botId]);
    await this.pool.query(
      `UPDATE messages SET author_bot_id = NULL, deleted_bot_name = $3
       WHERE author_bot_id = $1 AND channel_id <> $2`,
      [botId, channelId, bot.rows[0].name]
    );
    await this.pool.query('DELETE FROM bots WHERE id = $1', [botId]);
    return { deletedBotId: botId };
  }

  async addMember(channelId: string, botId: string): Promise<void> {
    // Call inside a transaction so concurrent additions to the same channel serialize.
    const channel = await this.pool.query('SELECT default_bot_id FROM channels WHERE id = $1 FOR NO KEY UPDATE', [channelId]);
    if (!channel.rowCount) {
      throw Object.assign(new Error('Channel not found'), { status: 404 });
    }
    const members = await this.getMembers(channelId);
    if (members.includes(botId)) return;
    if (channel.rows[0].default_bot_id) {
      throw Object.assign(new Error('The default Bot channel has fixed members'), { status: 409 });
    }
    if (members.length >= 6) {
      throw Object.assign(new Error('A channel can contain at most 6 bots'), { status: 409 });
    }
    await this.pool.query(
      'INSERT INTO channel_members (channel_id, bot_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [channelId, botId]
    );
  }

  // Call inside a transaction to serialize changes with other membership edits.
  async removeMember(channelId: string, botId: string): Promise<void> {
    const channel = await this.pool.query(
      'SELECT default_bot_id FROM channels WHERE id = $1 FOR NO KEY UPDATE',
      [channelId]
    );
    if (!channel.rowCount) {
      throw Object.assign(new Error('Channel not found'), { status: 404 });
    }
    if (channel.rows[0].default_bot_id) {
      throw Object.assign(new Error('The default Bot channel has fixed members'), { status: 409 });
    }
    await this.pool.query(
      'DELETE FROM channel_members WHERE channel_id = $1 AND bot_id = $2',
      [channelId, botId]
    );
  }

  private readonly channelWithAvatars = `
    SELECT channels.*, avatars.avatar_ids, avatars.bot_ids AS avatar_bot_ids,
      latest_message.preview AS latest_message_preview,
      latest_message.cursor AS latest_message_cursor
    FROM channels
    LEFT JOIN LATERAL (
      SELECT array_agg(avatar_id ORDER BY joined_at, id) AS avatar_ids,
        array_agg(id ORDER BY joined_at, id) AS bot_ids
      FROM (
        SELECT bots.id, bots.avatar_id, channel_members.joined_at
        FROM channel_members JOIN bots ON bots.id = channel_members.bot_id
        WHERE channel_members.channel_id = channels.id
        ORDER BY channel_members.joined_at, bots.id
        LIMIT 6
      ) AS visible_members
    ) AS avatars ON TRUE
    LEFT JOIN LATERAL (
      SELECT ${messageCursor} AS cursor, COALESCE(NULLIF(LEFT(messages.content, 200), ''), (
        SELECT name FROM message_attachments WHERE message_id = messages.id ORDER BY position LIMIT 1
      )) AS preview
      FROM messages
      WHERE messages.channel_id = channels.id
      ORDER BY messages.created_at DESC, messages.id DESC
      LIMIT 1
    ) AS latest_message ON TRUE
  `;

  async getMembers(channelId: string): Promise<string[]> {
    const result = await this.pool.query(
      'SELECT bot_id FROM channel_members WHERE channel_id = $1 ORDER BY joined_at, bot_id',
      [channelId]
    );
    return result.rows.map(row => row.bot_id);
  }

  async isMember(channelId: string, botId: string): Promise<boolean> {
    const result = await this.pool.query(
      'SELECT 1 FROM channel_members WHERE channel_id = $1 AND bot_id = $2',
      [channelId, botId]
    );
    return result.rows.length > 0;
  }

  private mapChannel(row: any): Channel {
    return {
      id: row.id,
      name: row.name,
      avatarIds: row.avatar_ids ?? [],
      avatarBotIds: row.avatar_bot_ids ?? [],
      defaultBotId: row.default_bot_id ?? null,
      includeUser: row.include_user,
      latestMessagePreview: row.latest_message_preview ?? null,
      latestMessageCursor: row.latest_message_cursor ?? null,
      readCursor: row.read_cursor ?? null,
      manuallyUnread: row.manually_unread ?? false,
      createdAt: row.created_at
    };
  }
}

export class MessageRepository {
  constructor(private pool: Pick<Pool, 'query'>) {}

  async addAttachments(messageId: string, files: { name: string; mediaType: string; data: Buffer }[]) {
    const result = await this.pool.query(
      `INSERT INTO message_attachments (message_id, position, name, media_type, data)
       SELECT $1, ordinality - 1, name, media_type, data
       FROM unnest($2::text[], $3::text[], $4::bytea[]) WITH ORDINALITY AS files(name, media_type, data, ordinality)
       RETURNING id, name, media_type AS "mediaType", octet_length(data) AS size,
         encode(sha256(data), 'hex') AS sha256, position`,
      [messageId, files.map((file) => file.name), files.map((file) => file.mediaType), files.map((file) => file.data)]
    );
    return result.rows.sort((a, b) => a.position - b.position).map(({ position, ...attachment }) => attachment);
  }

  async getAttachment(channelId: string, attachmentId: string, botId?: string) {
    const result = await this.pool.query<{ name: string; mediaType: string; data: Buffer; sha256: string }>(
      `SELECT attachment.name, attachment.media_type AS "mediaType", attachment.data,
         encode(sha256(attachment.data), 'hex') AS sha256
       FROM message_attachments attachment JOIN messages ON messages.id = attachment.message_id
       WHERE messages.channel_id = $1 AND attachment.id = $2
         AND ($3::uuid IS NULL OR EXISTS (
           SELECT 1 FROM channel_members WHERE channel_id = $1 AND bot_id = $3
         ))`,
      [channelId, attachmentId, botId ?? null]
    );
    return result.rows[0];
  }

  async createBotRelay(channelId: string, senderId: string, recipientId: string, content: string): Promise<Message> {
    const result = await this.pool.query(
      `INSERT INTO messages (channel_id, author_bot_id, content, mentions)
       SELECT $1, $2, $4, $5
       WHERE (SELECT COUNT(*) FROM channel_members WHERE channel_id = $1 AND bot_id IN ($2, $3)) = 2
       RETURNING *`,
      [channelId, senderId, recipientId, `@${recipientId} ${content}`, JSON.stringify([recipientId])]
    );
    if (!result.rows[0]) throw new Error('Both bots must belong to the current channel');
    return this.mapMessage(result.rows[0]);
  }

  async create(channelId: string, authorBotId: string, content: string, mentions: string[]): Promise<Message> {
    const result = await this.pool.query(
      'INSERT INTO messages (channel_id, author_bot_id, content, mentions) VALUES ($1, $2, $3, $4) RETURNING *',
      [channelId, authorBotId, content, JSON.stringify(mentions)]
    );
    return this.mapMessage(result.rows[0]);
  }

  async createFromPrimaryUser(channelId: string, content: string, mentions: string[]): Promise<Message> {
    const result = await this.pool.query(
      `WITH posted AS (
         INSERT INTO messages (channel_id, author_user_id, content, mentions)
         SELECT $1, id, $2, $3 FROM users WHERE is_primary
         RETURNING *
       )
       SELECT posted.*, users.name AS author_user_name FROM posted JOIN users ON users.id = posted.author_user_id`,
      [channelId, content, JSON.stringify(mentions)]
    );
    if (!result.rows[0]) {
      throw new Error('Primary user is missing');
    }
    return this.mapMessage(result.rows[0]);
  }

  async findByChannel(channelId: string, limit: number = 100): Promise<Message[]> {
    const result = await this.pool.query(
      `SELECT messages.*, ${messageCursor} AS cursor, users.name AS author_user_name, (
         SELECT json_agg(json_build_object('id', id, 'name', name, 'mediaType', media_type,
           'size', octet_length(data), 'sha256', encode(sha256(data), 'hex')) ORDER BY position)
         FROM message_attachments WHERE message_id = messages.id
       ) AS attachments
       FROM messages LEFT JOIN users ON users.id = messages.author_user_id
       WHERE channel_id = $1 ORDER BY messages.created_at DESC, messages.id DESC LIMIT $2`,
      [channelId, limit]
    );
    return result.rows.map(this.mapMessage).reverse();
  }

  async findById(channelId: string, messageId: string): Promise<Message | null> {
    const result = await this.pool.query(
      `SELECT messages.*, users.name AS author_user_name, (
         SELECT json_agg(json_build_object('id', id, 'name', name, 'mediaType', media_type,
           'size', octet_length(data), 'sha256', encode(sha256(data), 'hex')) ORDER BY position)
         FROM message_attachments WHERE message_id = messages.id
       ) AS attachments FROM messages LEFT JOIN users ON users.id = messages.author_user_id
       WHERE messages.channel_id = $1 AND messages.id = $2`, [channelId, messageId]
    );
    return result.rows[0] ? this.mapMessage(result.rows[0]) : null;
  }

  async readChannelHistory(channelId: string, botId: string, limit: number, before?: string) {
    const result = await this.pool.query(
      `SELECT messages.id, messages.author_bot_id AS "authorBotId",
              COALESCE(bots.name, users.name, messages.deleted_bot_name) AS "authorName",
              LEFT(messages.content, 1500) AS content, messages.created_at AS "createdAt",
              ARRAY(
                SELECT json_build_object('id', id, 'name', name, 'mediaType', media_type,
                  'size', octet_length(data), 'sha256', encode(sha256(data), 'hex'))
                FROM message_attachments WHERE message_id = messages.id ORDER BY position
              ) AS attachments
       FROM messages
       LEFT JOIN bots ON bots.id = messages.author_bot_id
       LEFT JOIN users ON users.id = messages.author_user_id
       WHERE messages.channel_id = $1
         AND EXISTS (SELECT 1 FROM channel_members WHERE channel_id = $1 AND bot_id = $2)
         AND ($4::uuid IS NULL OR (messages.created_at, messages.id) < (
           SELECT created_at, id FROM messages WHERE channel_id = $1 AND id = $4
         ))
       ORDER BY messages.created_at DESC, messages.id DESC LIMIT $3`,
      [channelId, botId, limit, before ?? null]
    );
    return result.rows.reverse();
  }

  private mapMessage(row: any): Message {
    return {
      id: row.id,
      channelId: row.channel_id,
      authorBotId: row.author_bot_id,
      authorUserId: row.author_user_id,
      authorUserName: row.author_user_name ?? undefined,
      deletedBotName: row.deleted_bot_name ?? undefined,
      cursor: row.cursor ?? undefined,
      content: row.content,
      mentions: typeof row.mentions === 'string' ? JSON.parse(row.mentions) : row.mentions,
      attachments: row.attachments ?? [],
      parts: row.parts ?? undefined,
      createdAt: row.created_at
    };
  }
}

export class ModelBindingRepository {
  constructor(private pool: Pool) {}

  async create(name: string, magpieModelId: string, magpieGatewayUrl: string): Promise<ModelBinding> {
    const result = await this.pool.query(
      'INSERT INTO model_bindings (name, magpie_model_id, magpie_gateway_url) VALUES ($1, $2, $3) RETURNING *',
      [name, magpieModelId, magpieGatewayUrl]
    );
    return this.mapModelBinding(result.rows[0]);
  }

  async findById(id: string): Promise<ModelBinding | null> {
    const result = await this.pool.query('SELECT * FROM model_bindings WHERE id = $1', [id]);
    return result.rows[0] ? this.mapModelBinding(result.rows[0]) : null;
  }

  async findAll(): Promise<ModelBinding[]> {
    const result = await this.pool.query('SELECT * FROM model_bindings ORDER BY created_at DESC');
    return result.rows.map(this.mapModelBinding);
  }

  private mapModelBinding(row: any): ModelBinding {
    return {
      id: row.id,
      name: row.name,
      magpieModelId: row.magpie_model_id,
      magpieGatewayUrl: row.magpie_gateway_url,
      createdAt: row.created_at
    };
  }
}
