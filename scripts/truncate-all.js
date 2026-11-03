// Neon PostgreSQL automated table truncation script
// Truncates all public database tables with CASCADE
// Run with: node scripts/truncate-all.js

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Load environment variables from .env.local
try {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach((line) => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [key, ...values] = trimmed.split('=');
        const val = values.join('=').replace(/^["']|["']$/g, '');
        if (key && !process.env[key]) {
          process.env[key] = val;
        }
      }
    });
  }
} catch (e) {
  // Ignore env loading errors
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('❌ Error: DATABASE_URL is not set in .env.local.');
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false,
  },
});

async function truncateAllTables() {
  const client = await pool.connect();
  console.log('⚡ Connected to Neon PostgreSQL...');

  try {
    // 1. Fetch all public user tables
    const tableRes = await client.query(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public'
      ORDER BY tablename ASC;
    `);

    const tableNames = tableRes.rows.map((r) => r.tablename);

    if (tableNames.length === 0) {
      console.log('ℹ️ No public tables found to truncate.');
      return;
    }

    console.log(`📋 Found ${tableNames.length} tables in database:`);
    tableNames.forEach((t) => console.log(`  - ${t}`));

    console.log('\n🧹 Truncating all tables with CASCADE...');
    
    // 2. Dynamically truncate all public tables
    await client.query(`
      DO $$ 
      DECLARE 
          r RECORD;
      BEGIN 
          FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP 
              EXECUTE 'TRUNCATE TABLE public.' || quote_ident(r.tablename) || ' CASCADE;'; 
          END LOOP; 
      END $$;
    `);

    console.log('✅ All tables successfully truncated! (0 rows remain in all tables)');
  } catch (err) {
    console.error('❌ Truncation failed:', err);
  } finally {
    client.release();
    await pool.end();
  }
}

truncateAllTables();
