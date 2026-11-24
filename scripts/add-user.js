// Script to create or update the synco@gmail.com user with encrypted password
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

// 1. Read .env.local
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
  console.error('Error reading .env.local:', e.message);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is missing in .env.local');
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

async function run() {
  const client = await pool.connect();
  console.log('⚡ Connected to database.');

  try {
    const email = 'synco@gmail.com';
    const plainPassword = 'Synco@2026';
    const name = 'Synco Admin';
    const role = 'Admin';
    const image = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150';

    // 1. Encrypt password with bcrypt
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(plainPassword, saltRounds);
    console.log(`🔒 Encrypted password with bcrypt (${saltRounds} rounds).`);

    // Ensure columns exist
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(255),
        email VARCHAR(255) UNIQUE,
        password VARCHAR(255),
        image TEXT,
        role VARCHAR(50) DEFAULT 'Member',
        first_login BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) DEFAULT 'Member';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS image TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS first_login BOOLEAN DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    `);

    // 2. Check if user already exists
    const checkUser = await client.query('SELECT id, email FROM users WHERE LOWER(email) = LOWER($1)', [email]);

    let userId;
    if (checkUser.rows.length > 0) {
      userId = checkUser.rows[0].id;
      await client.query(
        `UPDATE users 
         SET name = $1, password = $2, role = $3, image = $4, first_login = FALSE, updated_at = CURRENT_TIMESTAMP 
         WHERE id = $5`,
        [name, hashedPassword, role, image, userId]
      );
      console.log(`✅ Updated existing user record for ${email} (ID: ${userId})`);
    } else {
      const insertRes = await client.query(
        `INSERT INTO users (name, email, password, role, image, first_login) 
         VALUES ($1, $2, $3, $4, $5, FALSE) 
         RETURNING id`,
        [name, email.toLowerCase(), hashedPassword, role, image]
      );
      userId = insertRes.rows[0].id;
      console.log(`✅ Created new user record for ${email} (ID: ${userId})`);
    }

    // 3. Ensure team_members entry exists
    try {
      await client.query(`ALTER TABLE team_members ALTER COLUMN user_id TYPE VARCHAR(255) USING user_id::VARCHAR(255)`);
    } catch (e) {
      // ignore if already varchar or error
    }

    const checkMember = await client.query('SELECT id FROM team_members WHERE LOWER(email) = LOWER($1)', [email]);
    if (checkMember.rows.length > 0) {
      await client.query(
        `UPDATE team_members SET name = $1, user_id = $2, avatar = $3, role = $4, department = $5 WHERE LOWER(email) = LOWER($6)`,
        [name, String(userId), image, role, 'Management', email]
      );
      console.log(`✅ Updated team_members entry for ${email}`);
    } else {
      await client.query(
        `INSERT INTO team_members (user_id, name, email, avatar, role, department) 
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [String(userId), name, email.toLowerCase(), image, role, 'Management']
      );
      console.log(`✅ Created team_members entry for ${email}`);
    }

    // 4. Ensure default Organization, Team, and Membership exist
    try {
      await client.query(`ALTER TABLE team_memberships ALTER COLUMN user_id TYPE VARCHAR(255) USING user_id::VARCHAR(255)`);
    } catch (e) {}

    let orgId;
    const orgRes = await client.query(`SELECT id FROM organizations LIMIT 1`);
    if (orgRes.rows.length > 0) {
      orgId = orgRes.rows[0].id;
    } else {
      const newOrg = await client.query(
        `INSERT INTO organizations (name, slug) VALUES ('SYNCO Enterprise', 'synco-enterprise') RETURNING id`
      );
      orgId = newOrg.rows[0].id;
      console.log(`✅ Created default Organization: SYNCO Enterprise`);
    }

    let teamId;
    const teamRes = await client.query(`SELECT id FROM teams LIMIT 1`);
    if (teamRes.rows.length > 0) {
      teamId = teamRes.rows[0].id;
    } else {
      const newTeam = await client.query(
        `INSERT INTO teams (organization_id, name, slug, description, source, status) 
         VALUES ($1, 'Core Operations', 'core-operations', 'Primary enterprise operations team', 'manual', 'ACTIVE') 
         RETURNING id`,
        [orgId]
      );
      teamId = newTeam.rows[0].id;
      console.log(`✅ Created default Team: Core Operations`);
    }

    const checkMembership = await client.query(
      `SELECT id FROM team_memberships WHERE team_id = $1 AND user_id = $2`,
      [teamId, String(userId)]
    );
    if (checkMembership.rows.length === 0) {
      await client.query(
        `INSERT INTO team_memberships (team_id, user_id, role) VALUES ($1, $2, 'LEAD')`,
        [teamId, String(userId)]
      );
      console.log(`✅ Assigned synco@gmail.com as LEAD to team`);
    }

    // 5. Verify password match
    const verifyUser = await client.query('SELECT id, email, password, role, first_login FROM users WHERE id = $1', [userId]);
    const isValid = await bcrypt.compare(plainPassword, verifyUser.rows[0].password);
    console.log(`🔐 Verification test with bcrypt.compare: ${isValid ? 'PASSED ✅' : 'FAILED ❌'}`);

    console.log('\n--- Credentials Summary ---');
    console.log(`Email:    ${email}`);
    console.log(`Password: ${plainPassword}`);
    console.log(`Role:     ${role}`);
    console.log(`FirstLogin: ${verifyUser.rows[0].first_login}`);
    console.log(`Hashed:   ${verifyUser.rows[0].password.substring(0, 20)}...`);
    console.log('---------------------------\n');

  } catch (err) {
    console.error('❌ Error creating user:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

run();
