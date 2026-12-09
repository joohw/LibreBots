import { DatabaseClient } from './client';

const migrations = [
  {
    version: 1,
    name: 'initial_schema',
    up: async (db: DatabaseClient) => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS roles (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name VARCHAR(100) NOT NULL,
          persona TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS model_bindings (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name VARCHAR(100) NOT NULL,
          magpie_model_id VARCHAR(255) NOT NULL,
          magpie_gateway_url VARCHAR(500) NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS bots (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name VARCHAR(100) NOT NULL,
          role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
          runtime_type VARCHAR(50) NOT NULL,
          status VARCHAR(50) DEFAULT 'stopped',
          workspace_volume VARCHAR(255) NOT NULL,
          container_id VARCHAR(255),
          model_binding_id UUID REFERENCES model_bindings(id) ON DELETE SET NULL,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS channels (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name VARCHAR(100) NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS channel_members (
          channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
          bot_id UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
          joined_at TIMESTAMP DEFAULT NOW(),
          PRIMARY KEY (channel_id, bot_id)
        );
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
          author_bot_id UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
          content TEXT NOT NULL,
          mentions JSONB DEFAULT '[]',
          created_at TIMESTAMP DEFAULT NOW()
        );
      `);

      await db.query(`
        CREATE INDEX IF NOT EXISTS idx_messages_channel_created 
        ON messages(channel_id, created_at DESC);
      `);

      await db.query(`
        CREATE INDEX IF NOT EXISTS idx_channel_members_bot 
        ON channel_members(bot_id);
      `);
    }
  },
  {
    version: 2,
    name: 'human_message_authors',
    up: async (db: DatabaseClient) => {
      await db.query(`
        ALTER TABLE roles ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'bot'
          CHECK (kind IN ('bot', 'human'));

        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name VARCHAR(100) NOT NULL,
          role_id UUID NOT NULL REFERENCES roles(id),
          is_primary BOOLEAN NOT NULL DEFAULT FALSE
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_primary ON users (is_primary) WHERE is_primary;

        WITH owner_role AS (
          INSERT INTO roles (name, persona, kind)
          SELECT 'Primary User', 'Default human participant in local channels.', 'human'
          WHERE NOT EXISTS (SELECT 1 FROM users WHERE is_primary)
          RETURNING id
        )
        INSERT INTO users (name, role_id, is_primary)
        SELECT 'Primary User', id, TRUE FROM owner_role;

        ALTER TABLE messages ALTER COLUMN author_bot_id DROP NOT NULL;
        ALTER TABLE messages ADD COLUMN IF NOT EXISTS author_user_id UUID REFERENCES users(id);
        ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_one_author;
        ALTER TABLE messages ADD CONSTRAINT messages_one_author
          CHECK (num_nonnulls(author_bot_id, author_user_id) = 1);
      `);
    }
  },
  {
    version: 3,
    name: 'bot_avatar_presets',
    up: async (db: DatabaseClient) => {
      await db.query(`
        ALTER TABLE bots ADD COLUMN IF NOT EXISTS avatar_id SMALLINT CHECK (avatar_id BETWEEN 1 AND 12);
        WITH numbered AS (
          SELECT id, ((row_number() OVER (ORDER BY created_at, id) - 1) % 12 + 1)::smallint AS preset
          FROM bots
        )
        UPDATE bots SET avatar_id = numbered.preset
        FROM numbered WHERE bots.id = numbered.id AND bots.avatar_id IS NULL;
        ALTER TABLE bots ALTER COLUMN avatar_id SET DEFAULT 1;
        ALTER TABLE bots ALTER COLUMN avatar_id SET NOT NULL;
      `);
    }
  },
  {
    version: 4,
    name: 'bot_avatar_shape_color_combinations',
    up: async (db: DatabaseClient) => {
      await db.query(`
        ALTER TABLE bots DROP CONSTRAINT IF EXISTS bots_avatar_id_check;
        ALTER TABLE bots ADD CONSTRAINT bots_avatar_id_check
          CHECK (avatar_id BETWEEN 1 AND 156);
      `);
    }
  },
  {
    version: 5,
    name: 'optional_bot_roles',
    up: async (db: DatabaseClient) => {
      await db.query('ALTER TABLE bots ALTER COLUMN role_id DROP NOT NULL');
    }
  },
  {
    version: 6,
    name: 'bot_only_channels',
    up: async (db: DatabaseClient) => {
      await db.query(`
        ALTER TABLE channels ADD COLUMN IF NOT EXISTS include_user BOOLEAN NOT NULL DEFAULT TRUE;
        ALTER TABLE channels ADD COLUMN IF NOT EXISTS bot_creation_key TEXT;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_channels_bot_creation_key ON channels (bot_creation_key);
      `);
    }
  },
  {
    version: 7,
    name: 'message_attachments',
    up: async (db: DatabaseClient) => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS message_attachments (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
          position SMALLINT NOT NULL,
          name TEXT NOT NULL,
          media_type TEXT NOT NULL,
          data BYTEA NOT NULL,
          UNIQUE (message_id, position)
        );
      `);
    }
  },
  {
    version: 8,
    name: 'inline_message_parts',
    up: async (db: DatabaseClient) => {
      await db.query('ALTER TABLE messages ADD COLUMN IF NOT EXISTS parts JSONB');
    }
  },
  {
    version: 10,
    name: 'bot_default_channels',
    up: async (db: DatabaseClient) => {
      await db.query(`
        ALTER TABLE channels ADD COLUMN IF NOT EXISTS default_bot_id UUID UNIQUE
          REFERENCES bots(id) ON DELETE CASCADE CHECK (default_bot_id IS NULL OR include_user);

        -- Existing default channels were created alongside their Bot and welcome message in one transaction.
        WITH candidates AS (
          SELECT channels.id, bots.id AS bot_id, count(*) OVER (PARTITION BY bots.id) AS candidate_count
          FROM channels
          JOIN channel_members ON channel_members.channel_id = channels.id
          JOIN bots ON bots.id = channel_members.bot_id
          WHERE channels.include_user AND channels.bot_creation_key IS NULL
            AND channels.created_at = bots.created_at
            AND channel_members.joined_at = bots.created_at
            AND NOT EXISTS (
              SELECT 1 FROM channel_members other
              WHERE other.channel_id = channels.id AND other.bot_id <> bots.id
            )
            AND EXISTS (
              SELECT 1 FROM messages
              WHERE messages.channel_id = channels.id AND messages.author_bot_id = bots.id
                AND messages.created_at = bots.created_at
            )
        )
        UPDATE channels SET default_bot_id = candidates.bot_id
        FROM candidates WHERE channels.id = candidates.id AND candidates.candidate_count = 1;

        ALTER TABLE messages ADD COLUMN IF NOT EXISTS deleted_bot_name VARCHAR(100);
        ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_one_author;
        ALTER TABLE messages ADD CONSTRAINT messages_one_author
          CHECK (num_nonnulls(author_bot_id, author_user_id, deleted_bot_name) = 1);
      `);
    }
  },
  {
    version: 11,
    name: 'scheduled_jobs',
    up: async (db: DatabaseClient) => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS scheduled_jobs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          bot_id UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
          channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          prompt TEXT NOT NULL,
          timezone TEXT NOT NULL,
          schedule JSONB NOT NULL,
          state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'paused', 'completed', 'removed')),
          next_run_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS scheduled_jobs_due ON scheduled_jobs (next_run_at)
          WHERE state = 'active';
        CREATE TABLE IF NOT EXISTS scheduled_runs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          job_id UUID NOT NULL REFERENCES scheduled_jobs(id) ON DELETE CASCADE,
          scheduled_at TIMESTAMPTZ NOT NULL,
          name TEXT NOT NULL,
          prompt TEXT NOT NULL,
          agent_status TEXT NOT NULL DEFAULT 'queued',
          delivery_status TEXT NOT NULL DEFAULT 'waiting',
          agent_attempts INTEGER NOT NULL DEFAULT 0,
          delivery_attempts INTEGER NOT NULL DEFAULT 0,
          available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          lease_until TIMESTAMPTZ,
          claim_token UUID,
          result TEXT,
          agent_error TEXT,
          delivery_error TEXT,
          message_id UUID REFERENCES messages(id) ON DELETE SET NULL,
          UNIQUE (job_id, scheduled_at)
        );
        CREATE INDEX IF NOT EXISTS scheduled_runs_pending ON scheduled_runs (available_at)
          WHERE agent_status IN ('queued', 'running') OR delivery_status = 'pending';
      `);
    }
  },
  {
    version: 12,
    name: 'channel_read_state',
    up: async (db: DatabaseClient) => {
      await db.query(`
        ALTER TABLE channels
          ADD COLUMN IF NOT EXISTS read_cursor TEXT COLLATE "C",
          ADD COLUMN IF NOT EXISTS manually_unread BOOLEAN NOT NULL DEFAULT FALSE;
      `);
    }
  },
  {
    version: 13,
    name: 'initial_setup',
    up: async (db: DatabaseClient) => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS app_setup (
          id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
          model_binding_id UUID REFERENCES model_bindings(id) ON DELETE SET NULL,
          completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    }
  },
  {
    version: 14,
    name: 'chat_reply_attempts',
    up: async (db: DatabaseClient) => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS chat_replies (
          message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
          bot_id UUID NOT NULL REFERENCES bots(id) ON DELETE CASCADE,
          state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'failed', 'succeeded')),
          is_lead BOOLEAN NOT NULL,
          agent_depth INTEGER NOT NULL DEFAULT 0,
          attempts INTEGER NOT NULL DEFAULT 1,
          error_code TEXT,
          error_detail TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (message_id, bot_id)
        );
      `);
    }
  }
];

async function runMigrations() {
  const db = new DatabaseClient();
  
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        version INTEGER PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP DEFAULT NOW()
      );
    `);

    const result = await db.query('SELECT version FROM migrations ORDER BY version DESC LIMIT 1');
    const currentVersion = result.rows[0]?.version || 0;

    console.log(`Current migration version: ${currentVersion}`);

    for (const migration of migrations) {
      if (migration.version > currentVersion) {
        console.log(`Running migration ${migration.version}: ${migration.name}`);
        await migration.up(db);
        await db.query('INSERT INTO migrations (version, name) VALUES ($1, $2)', [
          migration.version,
          migration.name
        ]);
        console.log(`Migration ${migration.version} completed`);
      }
    }

    console.log('All migrations completed successfully');
  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  runMigrations().catch(() => { process.exitCode = 1; });
}

export { runMigrations };
