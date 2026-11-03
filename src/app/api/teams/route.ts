import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { query } from '@/lib/db';
import {
  createDummyTeam,
  getDummyTeams,
  DummyTeam,
} from '@/lib/dummy-data';

export async function GET() {
  try {
    const res = await query(
      `SELECT t.*, 
              u.name as lead_name, 
              COUNT(tm.id) as member_count
       FROM teams t
       LEFT JOIN users u ON t.lead_user_id = u.id
       LEFT JOIN team_memberships tm ON tm.team_id = t.id
       WHERE t.status = 'ACTIVE'
       GROUP BY t.id, u.name
       ORDER BY t.created_at DESC`
    );

    if (res) {
      const teams = res.rows.map((r) => ({
        id: String(r.id),
        externalId: r.external_id,
        name: r.name,
        slug: r.slug,
        description: r.description || '',
        leadUserId: r.lead_user_id,
        leadName: r.lead_name,
        source: r.source || 'manual',
        status: r.status,
        memberCount: parseInt(r.member_count, 10) || 0,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
      return NextResponse.json({ success: true, teams });
    }
  } catch (err) {
    console.warn('Database query for teams failed, using dummy store:', err);
  }

  // Fallback to runtime store
  const runtimeTeams = getDummyTeams().map((t) => ({
    id: t.id,
    externalId: t.externalId,
    name: t.name,
    slug: t.slug,
    description: t.description,
    leadUserId: t.leadUserId,
    leadName: t.leadName,
    source: t.source,
    status: t.status,
    memberCount: t.members?.length || 0,
    members: t.members,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }));

  return NextResponse.json({ success: true, teams: runtimeTeams });
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { name, description, leadUserId } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Team name is required' }, { status: 400 });
    }

    const teamName = name.trim();
    const slug = teamName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    try {
      const res = await query(
        `INSERT INTO teams (name, slug, description, lead_user_id, source, status)
         VALUES ($1, $2, $3, $4, 'manual', 'ACTIVE')
         RETURNING *`,
        [teamName, slug, description || '', leadUserId || null]
      );

      if (res && res.rows.length > 0) {
        return NextResponse.json({ success: true, team: res.rows[0] });
      }
    } catch (dbErr) {
      console.warn('Failed to insert team into database:', dbErr);
    }

    // Fallback
    const newTeam = createDummyTeam({
      name: teamName,
      description,
      leadUserId,
      source: 'manual',
    });

    return NextResponse.json({ success: true, team: newTeam });
  } catch (err: unknown) {
    console.error('Error creating team:', err);
    return NextResponse.json({ error: 'Failed to create team' }, { status: 500 });
  }
}
