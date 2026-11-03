import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import {
  getOutboundWebhookConfig,
  updateOutboundWebhookConfig,
  dispatchOutboundWebhook,
} from '@/lib/webhooks';

/**
 * GET /api/v1/external/webhooks
 * Retrieve current outbound webhook configuration.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const config = getOutboundWebhookConfig();
  return NextResponse.json({ success: true, config });
}

/**
 * PUT /api/v1/external/webhooks
 * Update outbound webhook endpoint, secret, or active state.
 */
export async function PUT(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const updated = updateOutboundWebhookConfig(body);
    return NextResponse.json({
      success: true,
      config: updated,
      message: 'Outbound webhook configuration saved successfully.',
    });
  } catch (err: unknown) {
    return NextResponse.json({ error: 'Failed to update webhook config', details: String(err) }, { status: 500 });
  }
}

/**
 * POST /api/v1/external/webhooks
 * Send a test ping webhook event with HMAC signature.
 */
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await dispatchOutboundWebhook('synco.ping', {
    message: 'Test webhook event dispatched from SYNCO Enterprise Hub',
    triggeredBy: session.user?.name || 'Administrator',
    timestamp: new Date().toISOString(),
  });

  return NextResponse.json({
    success: true,
    result,
    message: 'Test HMAC webhook successfully dispatched to the external application listener.',
  });
}
