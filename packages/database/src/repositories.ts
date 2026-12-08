import { Pool } from 'pg';
import { Role, Bot, Channel, ChannelMember, Message, ModelBinding, RuntimeType, BotStatus } from '@multi-agent/shared';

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
      createdAt: row.created_at
    };
  }
}

export class BotRepository {
  constructor(private pool: Pool) {}

  async create(name: string, roleId: string, runtimeType: RuntimeType, modelBindingId?: string): Promise<Bot> {
    const workspaceVolume = `bot_workspace_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const result = await this.pool.query(
      'INSERT INTO bots (name, role_id, runtime_type, workspace_volume, model_binding_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [name, roleId, runtimeType, workspaceVolume, modelBindingId || null]
    );
    return this.mapBot(result.rows[0]);
  }

  async findById(id: string): Promise<Bot | null> {
    const result = await this.pool.query('SELECT * FROM bots WHERE id = $1', [id]);
    return result.rows[0] ? this.mapBot(result.rows[0]) : null;
  }

  async findAll(): Promise<Bot[]> {
    const result = await this.pool.query('SELECT * FROM bots ORDER BY created_at DESC');
    return result.rows.map(this.mapBot);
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
      runtimeType: row.runtime_type as RuntimeType,
      status: row.status as BotStatus,
      workspaceVolume: row.workspace_volume,
      containerId: row.container_id,
      modelBindingId: row.model_binding_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}

export class ChannelRepository {
  constructor(private pool: Pool) {}

  async create(name: string): Promise<Channel> {
    const result = await this.pool.query(
      'INSERT INTO channels (name) VALUES ($1) RETURNING *',
      [name]
    );
    return this.mapChannel(result.rows[0]);
  }

  async findById(id: string): Promise<Channel | null> {
    const result = await this.pool.query('SELECT * FROM channels WHERE id = $1', [id]);
    return result.rows[0] ? this.mapChannel(result.rows[0]) : null;
  }

  async findAll(): Promise<Channel[]> {
    const result = await this.pool.query('SELECT * FROM channels ORDER BY created_at DESC');
    return result.rows.map(this.mapChannel);
  }

  async addMember(channelId: string, botId: string): Promise<void> {
    await this.pool.query(
      'INSERT INTO channel_members (channel_id, bot_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [channelId, botId]
    );
  }

  async getMembers(channelId: string): Promise<string[]> {
    const result = await this.pool.query(
      'SELECT bot_id FROM channel_members WHERE channel_id = $1',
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
      createdAt: row.created_at
    };
  }
}

export class MessageRepository {
  constructor(private pool: Pool) {}

  async create(channelId: string, authorBotId: string, content: string, mentions: string[]): Promise<Message> {
    const result = await this.pool.query(
      'INSERT INTO messages (channel_id, author_bot_id, content, mentions) VALUES ($1, $2, $3, $4) RETURNING *',
      [channelId, authorBotId, content, JSON.stringify(mentions)]
    );
    return this.mapMessage(result.rows[0]);
  }

  async findByChannel(channelId: string, limit: number = 100): Promise<Message[]> {
    const result = await this.pool.query(
      'SELECT * FROM messages WHERE channel_id = $1 ORDER BY created_at DESC LIMIT $2',
      [channelId, limit]
    );
    return result.rows.map(this.mapMessage).reverse();
  }

  private mapMessage(row: any): Message {
    return {
      id: row.id,
      channelId: row.channel_id,
      authorBotId: row.author_bot_id,
      content: row.content,
      mentions: typeof row.mentions === 'string' ? JSON.parse(row.mentions) : row.mentions,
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
