import { NextResponse } from 'next/server';
import { verifyExternalApiKey } from '@/lib/api-keys';
import { query } from '@/lib/db';
import { deleteDummyTeam, getDummyTeamById } from '@/lib/dummy-data';

interface Params {
  params: Promise<{ id: string }>;
}

export async function GET(req: Request, { params }: Params) {
  const auth = await verifyExternalApiKey(req);
  if (!auth.valid) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const { id } = await params;

  try {
    const res = await query(
      `SELECT t.*, u.name as lead_name, u.email as lead_email
       FROM teams t
       LEFT JOIN users u ON t.lead_user_id = u.id
       WHERE (t.id::text = $1 OR t.external_id = $1)
       LIMIT 1`,
      [id]
    );

    if (res && res.rows.length > 0) {
      const team = res.rows[0];
      // Get members
      const membersRes = await query(
        `SELECT u.id, u.name, u.email, u.image as avatar, tm.role
         FROM team_memberships tm
         JOIN users u ON tm.user_id = u.id
         WHERE tm.team_id = $1`,
        [team.id]
      );

      return NextResponse.json({
        success: true,
        team: {
          id: String(team.id),
          externalId: team.external_id,
          name: team.name,
          slug: team.slug,
          description: team.description,
          source: team.source,
          leadName: team.lead_name,
          leadEmail: team.lead_email,
          members: membersRes ? membersRes.rows : [],
        },
      });
    }
  } catch (err) {
    console.warn('DB error fetching team by id:', err);
  }

  // Fallback
  const dummy = getDummyTeamById(id);
  if (dummy) {
    return NextResponse.json({ success: true, team: dummy });
  }

  return NextResponse.json({ error: 'Team not found' }, { status: 404 });
}

export async function DELETE(req: Request, { params }: Params) {
  const auth = await verifyExternalApiKey(req);
  if (!auth.valid) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  const { id } = await params;

  try {
    const res = await query(
      `UPDATE teams 
       SET status = 'ARCHIVED', updated_at = CURRENT_TIMESTAMP
       WHERE id::text = $1 OR external_id = $1
       RETURNING id, name, external_id`,
      [id]
    );

    if (res && res.rows.length > 0) {
      return NextResponse.json({
        success: true,
        message: `Team "${res.rows[0].name}" archived successfully.`,
      });
    }
  } catch (err) {
    console.warn('DB error deleting/archiving team:', err);
  }

  // Fallback
  const deleted = deleteDummyTeam(id);
  if (deleted) {
    return NextResponse.json({
      success: true,
      message: `Team archived successfully.`,
    });
  }

  return NextResponse.json({ error: 'Team not found or already archived' }, { status: 404 });
}
