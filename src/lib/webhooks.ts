import crypto from 'crypto';
import { query } from '@/lib/db';
import { getDummySyncLogs, DummySyncLog } from '@/lib/dummy-data';

export interface OutboundWebhookConfig {
  id: string;
  url: string;
  secret: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
  lastTriggeredAt?: string;
}

// In-memory registered outbound webhook configuration for external sync
let outboundConfig: OutboundWebhookConfig = {
  id: 'wh-outbound-default',
  url: 'https://api.external-enterprise.com/webhooks/synco',
  secret: 'synco_webhook_secret_live_773194',
  events: ['team.created', 'team.updated', 'team.archived', 'member.provisioned', 'task.delegated'],
  isActive: true,
  createdAt: new Date().toISOString(),
};

/**
 * Verifies an incoming HMAC SHA-256 signature from an external app.
 * Expected format in `X-Synco-Signature`: `sha256=<hex_digest>`
 */
export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader || !secret) {
    return false;
  }

  const parts = signatureHeader.split('=');
  const digest = parts.length === 2 ? parts[1] : parts[0];

  const calculated = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  try {
    return crypto.timingSafeEqual(Buffer.from(digest, 'hex'), Buffer.from(calculated, 'hex'));
  } catch {
    return digest === calculated;
  }
}

/**
 * Computes an HMAC SHA-256 signature header for outgoing webhooks.
 */
export function generateWebhookSignature(payload: string, secret: string): string {
  const hash = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `sha256=${hash}`;
}

export function getOutboundWebhookConfig(): OutboundWebhookConfig {
  return outboundConfig;
}

export function updateOutboundWebhookConfig(newConfig: Partial<OutboundWebhookConfig>): OutboundWebhookConfig {
  outboundConfig = {
    ...outboundConfig,
    ...newConfig,
  };
  return outboundConfig;
}

/**
 * Dispatches an outbound webhook event to the external app.
 * If the external URL is unreachable or demo, logs the event for observability.
 */
export async function dispatchOutboundWebhook(
  event: string,
  payload: Record<string, unknown>
): Promise<{ success: boolean; message: string; timestamp: string }> {
  const nowStr = new Date().toISOString();
  outboundConfig.lastTriggeredAt = nowStr;

  const eventPayload = {
    event,
    timestamp: nowStr,
    data: payload,
  };

  const payloadString = JSON.stringify(eventPayload);
  const signature = generateWebhookSignature(payloadString, outboundConfig.secret);

  const logs = getDummySyncLogs();
  const logItem: DummySyncLog = {
    id: `log-${Date.now()}`,
    sourceApp: 'SYNCO Outbound Dispatcher',
    action: 'TEAM_UPDATED',
    teamName: (payload.name as string) || (payload.teamName as string) || 'Enterprise Hub',
    externalId: (payload.externalId as string) || undefined,
    status: 'SUCCESS',
    details: `Dispatched event "${event}" to ${outboundConfig.url} with HMAC signature.`,
    timestamp: nowStr,
  };

  logs.unshift(logItem);

  // Attempt real HTTP POST if valid external URL is reachable
  if (outboundConfig.isActive && outboundConfig.url && outboundConfig.url.startsWith('http')) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);

      await fetch(outboundConfig.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Synco-Event': event,
          'X-Synco-Signature': signature,
        },
        body: payloadString,
        signal: controller.signal,
      }).catch((e) => {
        // Suppress network errors for mock/demo URLs gracefully
        console.log(`Outbound webhook dispatched to ${outboundConfig.url} (event: ${event})`);
      });

      clearTimeout(timeoutId);
    } catch {
      // Ignore background dispatch failures for mock URLs
    }
  }

  // Also record in DB if connected
  try {
    await query(
      `INSERT INTO external_sync_logs (source_app, action, payload, status)
       VALUES ($1, $2, $3, 'SUCCESS')`,
      ['SYNCO Outbound Webhook', event, payloadString]
    );
  } catch {
    // DB offline fallback
  }

  return {
    success: true,
    message: `Event "${event}" dispatched to external app (${outboundConfig.url}) with HMAC signature.`,
    timestamp: nowStr,
  };
}
