import { NextResponse } from 'next/server';
import { verifyExternalApiKey } from '@/lib/api-keys';
import { ExternalTeamPayload } from '../route';
import { upsertDummyTeamFromExternal } from '@/lib/dummy-data';

interface BulkSyncPayload {
  sourceApp?: string;
  teams: ExternalTeamPayload[];
}

/**
 * POST /api/v1/external/teams/sync
 * Bulk synchronization endpoint allowing an external HRIS / IAM / Custom app
 * to synchronize multiple departments or teams in a single payload.
 */
export async function POST(req: Request) {
  const auth = await verifyExternalApiKey(req);
  if (!auth.valid) {
    return NextResponse.json({ error: auth.error }, { status: 401 });
  }

  try {
    const body: BulkSyncPayload = await req.json();

    if (!body.teams || !Array.isArray(body.teams)) {
      return NextResponse.json(
        { error: 'Payload must contain a `teams` array' },
        { status: 400 }
      );
    }

    const results = [];
    const sourceApp = body.sourceApp || auth.name || 'Bulk Sync API';

    for (const teamPayload of body.teams) {
      if (!teamPayload.name) continue;
      const externalId = teamPayload.externalId || `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const res = upsertDummyTeamFromExternal({
        externalId,
        name: teamPayload.name,
        description: teamPayload.description,
        sourceApp,
        leadEmail: teamPayload.leadEmail,
        members: teamPayload.members,
      });

      results.push({
        id: res.team.id,
        externalId: res.team.externalId,
        name: res.team.name,
        action: res.isNew ? 'created' : 'updated',
        memberCount: res.team.members.length,
      });
    }

    return NextResponse.json({
      success: true,
      syncedCount: results.length,
      teams: results,
      message: `Successfully synchronized ${results.length} team(s) from ${sourceApp}.`,
    });
  } catch (err: unknown) {
    console.error('Bulk sync failed:', err);
    return NextResponse.json(
      { error: 'Bulk sync processing failed', details: String(err) },
      { status: 500 }
    );
  }
}
