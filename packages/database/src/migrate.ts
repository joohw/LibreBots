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
  runMigrations().catch(console.error);
}

export { runMigrations };
