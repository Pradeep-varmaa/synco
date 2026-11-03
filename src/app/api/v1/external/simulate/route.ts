import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { query } from '@/lib/db';
import {
  upsertDummyTeamFromExternal,
  getDummySyncLogs,
} from '@/lib/dummy-data';

let presetIndex = 0;

/**
 * POST /api/v1/external/simulate
 * Simulates an external app calling SYNCO's ingestion API dynamically.
 */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userEmail = session.user?.email || 'admin@enterprise.com';
  const userName = session.user?.name || userEmail.split('@')[0];
  const userDomain = userEmail.includes('@') ? userEmail.split('@')[1] : 'enterprise.com';

  const dynamicPresets = [
    {
      externalId: `ext-hris-${Date.now().toString(36)}-mktg`,
      name: 'Growth & Performance Marketing',
      description: 'Demand generation, paid acquisition, and brand campaigns.',
      sourceApp: 'Workday Enterprise HRIS',
      leadEmail: userEmail,
      members: [
        { email: userEmail, name: userName, role: 'LEAD' },
        { email: `clara.growth@${userDomain}`, name: 'Clara Oswald', role: 'MEMBER' },
        { email: `david.marketing@${userDomain}`, name: 'David Chen', role: 'MEMBER' },
      ],
    },
    {
      externalId: `ext-iam-${Date.now().toString(36)}-sec`,
      name: 'InfoSec & Cloud Defense',
      description: 'Security operations, threat modeling, and SOC2 compliance monitoring.',
      sourceApp: 'Okta Identity Cloud',
      leadEmail: userEmail,
      members: [
        { email: userEmail, name: userName, role: 'LEAD' },
        { email: `security.analyst@${userDomain}`, name: 'Security Operations', role: 'MEMBER' },
      ],
    },
    {
      externalId: `ext-portal-${Date.now().toString(36)}-core`,
      name: 'Core Platform & Architecture',
      description: 'High-scale distributed systems and API infrastructure.',
      sourceApp: 'Company Internal Admin Portal',
      leadEmail: userEmail,
      members: [
        { email: userEmail, name: userName, role: 'LEAD' },
        { email: `platform.engineer@${userDomain}`, name: 'Platform Engineer', role: 'MEMBER' },
      ],
    },
  ];

  const preset = dynamicPresets[presetIndex % dynamicPresets.length];
  presetIndex++;

  // Ingest via database or runtime store
  try {
    const slug = preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const dbRes = await query(
      `INSERT INTO teams (external_id, name, slug, description, source, status)
       VALUES ($1, $2, $3, $4, 'external_api', 'ACTIVE')
       ON CONFLICT (external_id) DO UPDATE
       SET name = EXCLUDED.name,
           updated_at = CURRENT_TIMESTAMP
       RETURNING id, external_id, name, slug, description, source`,
      [preset.externalId, preset.name, slug, preset.description]
    );

    await query(
      `INSERT INTO external_sync_logs (source_app, action, payload, status)
       VALUES ($1, 'SIMULATED_INGESTION', $2, 'SUCCESS')`,
      [preset.sourceApp, JSON.stringify(preset)]
    );

    if (dbRes && dbRes.rows.length > 0) {
      return NextResponse.json({
        success: true,
        action: 'created',
        simulatedPayload: preset,
        team: dbRes.rows[0],
        message: `Simulated external ingestion from "${preset.sourceApp}" for team "${preset.name}".`,
      });
    }
  } catch (err) {
    console.warn('Database simulation skipped, using runtime sync engine:', err);
  }

  const res = upsertDummyTeamFromExternal(preset);

  return NextResponse.json({
    success: true,
    action: res.isNew ? 'created' : 'updated',
    simulatedPayload: preset,
    team: res.team,
    logs: getDummySyncLogs(),
    message: `Simulated external ingestion from "${preset.sourceApp}" for team "${preset.name}".`,
  });
}

/**
 * GET /api/v1/external/simulate
 * Returns recent integration sync audit logs dynamically.
 */
export async function GET() {
  try {
    const res = await query(
      `SELECT id, source_app as "sourceApp", action, payload->>'name' as "teamName", 
              payload->>'externalId' as "externalId", status, 
              coalesce(payload->>'description', 'Event recorded') as details,
              created_at as timestamp
       FROM external_sync_logs
       ORDER BY created_at DESC
       LIMIT 10`
    );

    if (res && res.rows.length > 0) {
      return NextResponse.json({
        success: true,
        logs: res.rows,
      });
    }
  } catch (err) {
    console.warn('Failed to query external_sync_logs table:', err);
  }

  return NextResponse.json({
    success: true,
    logs: getDummySyncLogs(),
  });
}
