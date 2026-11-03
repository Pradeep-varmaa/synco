import crypto from 'crypto';
import { query } from '@/lib/db';
import {
  createDummyApiKey,
  getDummyApiKeys,
  verifyDummyApiKey,
  DummyApiKey,
} from '@/lib/dummy-data';

export interface ApiKeyVerificationResult {
  valid: boolean;
  organizationId?: string;
  name?: string;
  permissions?: string[];
  error?: string;
}

/**
 * Extracts and verifies an API key from the incoming Request headers.
 * Looks for `Authorization: Bearer <key>` or `x-api-key: <key>`.
 */
export async function verifyExternalApiKey(req: Request): Promise<ApiKeyVerificationResult> {
  const authHeader = req.headers.get('authorization') || '';
  const customHeader = req.headers.get('x-api-key') || '';

  let token = '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (customHeader) {
    token = customHeader.trim();
  }

  if (!token) {
    return {
      valid: false,
      error: 'Missing API key. Please supply `Authorization: Bearer <token>` or `x-api-key` header.',
    };
  }

  // Hash the incoming key to compare with database hash
  const keyHash = crypto.createHash('sha256').update(token).digest('hex');

  try {
    const dbRes = await query(
      `SELECT id, organization_id, name, permissions 
       FROM api_keys 
       WHERE key_hash = $1 OR key_hash = $2
       LIMIT 1`,
      [keyHash, token]
    );

    if (dbRes && dbRes.rows.length > 0) {
      const row = dbRes.rows[0];
      // Update last_used_at in the background
      query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = $1', [row.id]).catch(
        () => {}
      );

      return {
        valid: true,
        organizationId: row.organization_id || 'org-synco-default',
        name: row.name,
        permissions: Array.isArray(row.permissions) ? row.permissions : ['teams:read', 'teams:write'],
      };
    }
  } catch (err) {
    console.warn('API key database verification skipped, testing fallback:', err);
  }

  // Fallback to in-memory check
  if (verifyDummyApiKey(token)) {
    return {
      valid: true,
      organizationId: 'org-synco-default',
      name: 'HRIS / External App Sync Key',
      permissions: ['teams:read', 'teams:write', 'members:write'],
    };
  }

  return {
    valid: false,
    error: 'Invalid or revoked API key.',
  };
}

/**
 * Generate a new enterprise API key for external app ingestion.
 */
export async function createEnterpriseApiKey(name: string, organizationId?: string) {
  const randomBytes = crypto.randomBytes(24).toString('hex');
  const rawToken = `synco_live_${randomBytes}`;
  const keyPrefix = rawToken.slice(0, 15);
  const keyHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  try {
    const res = await query(
      `INSERT INTO api_keys (organization_id, name, key_prefix, key_hash, permissions)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, organization_id, name, key_prefix, created_at`,
      [
        organizationId || '00000000-0000-0000-0000-000000000000',
        name,
        keyPrefix,
        keyHash,
        JSON.stringify(['teams:read', 'teams:write', 'members:write']),
      ]
    );

    if (res && res.rows.length > 0) {
      const row = res.rows[0];
      return {
        id: String(row.id),
        name: row.name,
        keyPrefix: row.key_prefix,
        rawToken, // Only returned once upon creation!
        createdAt: row.created_at,
      };
    }
  } catch (err) {
    console.warn('Failed to insert API key to DB, using in-memory store:', err);
  }

  // Fallback
  const dummyResult = createDummyApiKey(name);
  return {
    id: dummyResult.key.id,
    name: dummyResult.key.name,
    keyPrefix: dummyResult.key.keyPrefix,
    rawToken: dummyResult.rawToken,
    createdAt: dummyResult.key.createdAt,
  };
}

/**
 * List all active API keys for the organization.
 */
export async function listEnterpriseApiKeys(organizationId?: string): Promise<DummyApiKey[]> {
  try {
    const res = await query(
      `SELECT id, organization_id, name, key_prefix, permissions, created_at, last_used_at
       FROM api_keys
       ORDER BY created_at DESC`
    );

    if (res && res.rows.length > 0) {
      return res.rows.map((r) => ({
        id: String(r.id),
        organizationId: r.organization_id,
        name: r.name,
        keyPrefix: r.key_prefix,
        keyHash: '',
        permissions: r.permissions || [],
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
        lastUsedAt: r.last_used_at instanceof Date ? r.last_used_at.toISOString() : r.last_used_at,
      }));
    }
  } catch (err) {
    console.warn('Database error querying api_keys:', err);
  }

  return getDummyApiKeys();
}
