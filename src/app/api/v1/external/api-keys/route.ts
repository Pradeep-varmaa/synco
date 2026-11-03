import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { createEnterpriseApiKey, listEnterpriseApiKeys } from '@/lib/api-keys';

/**
 * GET /api/v1/external/api-keys
 * List active API keys (restricted to authenticated session).
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const keys = await listEnterpriseApiKeys();
  return NextResponse.json({ success: true, keys });
}

/**
 * POST /api/v1/external/api-keys
 * Generate a new API key for a separate external application.
 */
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const name = body.name?.trim() || 'External Integration Key';

    const newKey = await createEnterpriseApiKey(name);
    return NextResponse.json({
      success: true,
      key: newKey,
      message: 'Enterprise API key created successfully. Store this token securely.',
    });
  } catch (err: unknown) {
    console.error('Failed to create API key:', err);
    return NextResponse.json({ error: 'Failed to create API key' }, { status: 500 });
  }
}
