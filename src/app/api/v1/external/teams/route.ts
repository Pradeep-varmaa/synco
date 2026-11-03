import { NextResponse } from 'next/server';
import { verifyExternalApiKey } from '@/lib/api-keys';
import { query } from '@/lib/db';
import { dispatchOutboundWebhook } from '@/lib/webhooks';
import {
  getDummyTeams,
  upsertDummyTeamFromExternal,
  DUMMY_USERS,
} from '@/lib/dummy-data';

export interface ExternalTeamPayload {
  externalId: string;
  name: string;
  description?: string;
  sourceApp?: string;
  leadEmail?: string;
  members?: {
    email: string;
    name?: string;
    role?: 'LEAD' | 'MEMBER' | 'VIEWER' | string;
  }[];
}

/**
 * GET /api/v1/external/teams
 * List all enterprise teams with their external IDs and member rosters.
 * Requires API key in Authorization: Bearer <key> or x-api-key header.
 */
export async function GET(req: Request) {
  const auth = await verifyExternalApiKey(req);
  if (!auth.valid) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  try {
    const res = await query(
      `SELECT t.*, 
              u.name as lead_name, 
              u.email as lead_email,
              COUNT(tm.id) as member_count
       FROM teams t
       LEFT JOIN users u ON t.lead_user_id = u.id
       LEFT JOIN team_memberships tm ON tm.team_id = t.id
       WHERE t.status = 'ACTIVE'
       GROUP BY t.id, u.name, u.email
       ORDER BY t.name ASC`
    );

    if (res && res.rows.length > 0) {
      const teams = res.rows.map((r) => ({
        id: String(r.id),
        externalId: r.external_id,
        name: r.name,
        slug: r.slug,
        description: r.description,
        source: r.source,
        leadName: r.lead_name,
        leadEmail: r.lead_email,
        memberCount: parseInt(r.member_count, 10) || 0,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
      return NextResponse.json({ success: true, count: teams.length, teams });
    }
  } catch (err) {
    console.warn('Database query for external teams failed, falling back to in-memory store:', err);
  }

  // Fallback
  const dummy = getDummyTeams().map((t) => ({
    id: t.id,
    externalId: t.externalId,
    name: t.name,
    slug: t.slug,
    description: t.description,
    source: t.source,
    leadName: t.leadName,
    memberCount: t.members?.length || 0,
    members: t.members,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));

  return NextResponse.json({ success: true, count: dummy.length, teams: dummy });
}

/**
 * POST /api/v1/external/teams
 * Ingest or update a team from a separate application.
 * If user emails in the members array do not exist, they are auto-provisioned.
 */
export async function POST(req: Request) {
  const auth = await verifyExternalApiKey(req);
  if (!auth.valid) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  try {
    const body: ExternalTeamPayload = await req.json();

    if (!body.name || !body.name.trim()) {
      return NextResponse.json({ error: 'Field `name` is required' }, { status: 400 });
    }

    const externalId = body.externalId ? body.externalId.trim() : `ext-${Date.now()}`;
    const teamName = body.name.trim();
    const description = body.description || '';
    const sourceApp = body.sourceApp || auth.name || 'External App';
    const slug = teamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    // 1. Database execution path
    try {
      // Upsert team by external_id
      const teamRes = await query(
        `INSERT INTO teams (external_id, name, slug, description, source, status)
         VALUES ($1, $2, $3, $4, 'external_api', 'ACTIVE')
         ON CONFLICT (external_id) DO UPDATE
         SET name = EXCLUDED.name,
             slug = EXCLUDED.slug,
             description = EXCLUDED.description,
             updated_at = CURRENT_TIMESTAMP
         RETURNING id, external_id, name, slug, description, source, created_at, updated_at`,
        [externalId, teamName, slug, description]
      );

      if (teamRes && teamRes.rows.length > 0) {
        const teamRow = teamRes.rows[0];
        const teamId = teamRow.id;

        // Process members and auto-provision users if provided
        let membersProcessed = 0;
        if (body.members && Array.isArray(body.members)) {
          for (const m of body.members) {
            if (!m.email) continue;
            const cleanEmail = m.email.trim().toLowerCase();
            const memberName = m.name || cleanEmail.split('@')[0];
            const role = (m.role?.toUpperCase() || 'MEMBER');

            // Find or insert user in `users` table
            let userId: string | null = null;
            const uRes = await query('SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1', [cleanEmail]);
            if (uRes && uRes.rows.length > 0) {
              userId = uRes.rows[0].id;
            } else {
              // Provision new user
              const insU = await query(
                `INSERT INTO users (name, email, role, first_login)
                 VALUES ($1, $2, 'Member', TRUE)
                 RETURNING id`,
                [memberName, cleanEmail]
              );
              if (insU && insU.rows.length > 0) {
                userId = insU.rows[0].id;
              }
            }

            if (userId) {
              // Link in team_memberships
              await query(
                `INSERT INTO team_memberships (team_id, user_id, role)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (team_id, user_id) DO UPDATE
                 SET role = EXCLUDED.role,
                     updated_at = CURRENT_TIMESTAMP`,
                [teamId, userId, role]
              );
              membersProcessed++;

              // If leadEmail matches, update team lead_user_id
              if (body.leadEmail && body.leadEmail.toLowerCase() === cleanEmail) {
                await query('UPDATE teams SET lead_user_id = $1 WHERE id = $2', [userId, teamId]);
              }
            }
          }
        }

        // Audit log
        query(
          `INSERT INTO external_sync_logs (source_app, action, payload, status)
           VALUES ($1, 'TEAM_INGESTED', $2, 'SUCCESS')`,
          [sourceApp, JSON.stringify(body)]
        ).catch(() => {});

        // Dispatch bi-directional outbound webhook notification to external app
        dispatchOutboundWebhook('team.synced', {
          id: String(teamId),
          externalId,
          name: teamName,
          sourceApp,
          membersCount: membersProcessed,
        }).catch(() => {});

        return NextResponse.json({
          success: true,
          action: 'upserted',
          team: {
            id: String(teamId),
            externalId,
            name: teamName,
            slug,
            description,
            source: 'external_api',
            membersCount: membersProcessed,
          },
          message: `Team "${teamName}" successfully synced from ${sourceApp} with ${membersProcessed} member(s).`,
        });
      }
    } catch (dbErr) {
      console.warn('Database team upsert failed, handling via in-memory sync engine:', dbErr);
    }

    // 2. Fallback in-memory execution path
    const fallbackResult = upsertDummyTeamFromExternal({
      externalId,
      name: teamName,
      description,
      sourceApp,
      leadEmail: body.leadEmail,
      members: body.members,
    });

    dispatchOutboundWebhook(fallbackResult.isNew ? 'team.created' : 'team.updated', {
      id: fallbackResult.team.id,
      externalId: fallbackResult.team.externalId,
      name: fallbackResult.team.name,
      sourceApp,
      membersCount: fallbackResult.team.members.length,
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      action: fallbackResult.isNew ? 'created' : 'updated',
      team: {
        id: fallbackResult.team.id,
        externalId: fallbackResult.team.externalId,
        name: fallbackResult.team.name,
        slug: fallbackResult.team.slug,
        description: fallbackResult.team.description,
        source: fallbackResult.team.source,
        membersCount: fallbackResult.team.members.length,
        leadName: fallbackResult.team.leadName,
      },
      message: `Team "${teamName}" successfully synced from ${sourceApp} with ${fallbackResult.team.members.length} member(s).`,
    });
  } catch (err: unknown) {
    console.error('Failed to process external team ingestion:', err);
    return NextResponse.json(
      { error: 'Invalid request body or ingestion failure', details: String(err) },
      { status: 500 }
    );
  }
}
