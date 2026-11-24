import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';
import { query } from '@/lib/db';
import { generateCustomerMailHtml } from '@/lib/sendmail';

const emailUser = process.env.Email_id || process.env.EMAIL_ID || '';
const emailPass = process.env.Email_pass || process.env.EMAIL_PASS || '';

// Transporter for SMTP sending
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: emailUser,
    pass: emailPass,
  },
});

export interface EmailRecord {
  id: string;
  userId: string;
  folder: 'INBOX' | 'SENT' | 'DRAFTS' | 'TRASH';
  messageId?: string;
  senderName: string;
  senderEmail: string;
  recipientName: string;
  recipientEmail: string;
  cc?: string;
  bcc?: string;
  subject: string;
  body: string;
  htmlContent: string;
  isRead: boolean;
  isStarred: boolean;
  hasAttachments: boolean;
  status: 'DELIVERED' | 'SENT' | 'DRAFT' | 'FAILED';
  createdAt: string;
  updatedAt: string;
}

export interface SendEmailParams {
  userId: string;
  senderName: string;
  senderEmail: string;
  senderRole?: string;
  senderDepartment?: string;
  to: string;
  recipientName?: string;
  cc?: string;
  bcc?: string;
  subject: string;
  body: string;
  htmlContent?: string;
  includeBrandedSignature?: boolean;
}

// Ensure emails table exists
export async function ensureEmailsTable(): Promise<void> {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS emails (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id VARCHAR(255),
        folder VARCHAR(50) DEFAULT 'INBOX',
        message_id VARCHAR(255),
        sender_name VARCHAR(255),
        sender_email VARCHAR(255) NOT NULL,
        recipient_name VARCHAR(255),
        recipient_email VARCHAR(255) NOT NULL,
        cc VARCHAR(500),
        bcc VARCHAR(500),
        subject VARCHAR(500) NOT NULL,
        body TEXT,
        html_content TEXT,
        is_read BOOLEAN DEFAULT FALSE,
        is_starred BOOLEAN DEFAULT FALSE,
        has_attachments BOOLEAN DEFAULT FALSE,
        status VARCHAR(50) DEFAULT 'DELIVERED',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_emails_user_folder ON emails (user_id, folder, created_at DESC);
    `);
  } catch (err) {
    console.warn('ensureEmailsTable error:', err);
  }
}

// 1. Sync Inbox via IMAP from Gmail
export async function syncInbox(userId: string): Promise<{ syncedCount: number; totalInbox: number }> {
  await ensureEmailsTable();

  if (!emailUser || !emailPass) {
    throw new Error('Email credentials (EMAIL_ID, EMAIL_PASS) are not configured in the environment.');
  }

  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: {
      user: emailUser,
      pass: emailPass,
    },
    tls: {
      rejectUnauthorized: false,
    },
    logger: false,
  });

  let syncedCount = 0;
  let totalInbox = 0;

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');

    try {
      const status = await client.status('INBOX', { messages: true });
      totalInbox = status && typeof status.messages === 'number' ? status.messages : 0;

      if (totalInbox > 0) {
        // Fetch up to 35 most recent emails
        const fetchCount = Math.min(35, totalInbox);
        const fromSeq = Math.max(1, totalInbox - fetchCount + 1);

        for await (const msg of client.fetch(`${fromSeq}:${totalInbox}`, {
          envelope: true,
          source: true,
          uid: true,
          flags: true,
        })) {
          try {
            if (!msg.source) continue;
            const uidStr = `gmail-${msg.uid}`;

            // Check if email with this message_id already exists for this user
            const existing = await query(
              'SELECT id FROM emails WHERE user_id = $1 AND message_id = $2 LIMIT 1',
              [userId, uidStr]
            );

            if (existing && existing.rows.length > 0) {
              continue;
            }

            const parsed: any = await simpleParser(msg.source);
            const env = msg.envelope;
            const senderName = env?.from?.[0]?.name || parsed?.from?.text || 'Unknown Sender';
            const senderEmail = env?.from?.[0]?.address || parsed?.from?.value?.[0]?.address || 'unknown@domain.com';
            const recipientName = env?.to?.[0]?.name || emailUser;
            const recipientEmail = env?.to?.[0]?.address || emailUser;
            const subject = env?.subject || parsed?.subject || '(No Subject)';
            const body = parsed?.text || '';
            const htmlContent = parsed?.html || (parsed?.textAsHtml ? parsed.textAsHtml : '');
            const hasAttachments = Boolean(parsed?.attachments && parsed.attachments.length > 0);
            const isRead = msg.flags ? msg.flags.has('\\Seen') : false;
            const isStarred = msg.flags ? msg.flags.has('\\Flagged') : false;
            const emailDate = env?.date || parsed?.date || new Date();

            await query(
              `INSERT INTO emails (
                user_id, folder, message_id, sender_name, sender_email,
                recipient_name, recipient_email, subject, body, html_content,
                is_read, is_starred, has_attachments, status, created_at, updated_at
              ) VALUES ($1, 'INBOX', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'DELIVERED', $13, $13)`,
              [
                userId,
                uidStr,
                senderName,
                senderEmail,
                recipientName,
                recipientEmail,
                subject,
                body,
                htmlContent,
                isRead,
                isStarred,
                hasAttachments,
                emailDate,
              ]
            );

            syncedCount++;
          } catch (itemErr) {
            console.warn('Error saving parsed email item:', itemErr);
          }
        }
      }
    } finally {
      lock.release();
    }

    await client.logout();
  } catch (err: any) {
    console.error('Failed to sync inbox via IMAP:', err);
    throw new Error(`IMAP Inbox Sync failed: ${err.message || 'Connection error'}`);
  }

  return { syncedCount, totalInbox };
}

// 2. Send email via SMTP and record in 'SENT' folder
export async function sendEmail(params: SendEmailParams): Promise<EmailRecord> {
  await ensureEmailsTable();

  const {
    userId,
    senderName,
    senderEmail,
    senderRole,
    senderDepartment,
    to,
    recipientName = '',
    cc,
    bcc,
    subject,
    body,
    includeBrandedSignature = true,
  } = params;

  if (!to || !to.trim()) {
    throw new Error('Recipient email address is required.');
  }
  if (!subject || !subject.trim()) {
    throw new Error('Email subject is required.');
  }

  let finalHtml = params.htmlContent || '';
  if (!finalHtml || includeBrandedSignature) {
    finalHtml = generateCustomerMailHtml({
      senderName,
      senderEmail,
      senderRole,
      senderDepartment,
      customerName: recipientName || to.split('@')[0],
      subject,
      body,
    });
  }

  // 1. Dispatch via SMTP nodemailer
  let sendStatus: 'SENT' | 'FAILED' = 'SENT';
  let messageIdHeader = `synco-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    const info = await transporter.sendMail({
      from: `"${senderName}" <${emailUser || senderEmail}>`,
      to,
      cc: cc || undefined,
      bcc: bcc || undefined,
      subject,
      text: body,
      html: finalHtml,
    });
    if (info && info.messageId) {
      messageIdHeader = info.messageId;
    }
  } catch (smtpErr) {
    console.error('SMTP transmission error:', smtpErr);
    sendStatus = 'FAILED';
  }

  // 2. Persist in Database with folder = 'SENT'
  const insertRes = await query(
    `INSERT INTO emails (
      user_id, folder, message_id, sender_name, sender_email,
      recipient_name, recipient_email, cc, bcc, subject, body,
      html_content, is_read, is_starred, has_attachments, status
    ) VALUES ($1, 'SENT', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, TRUE, FALSE, FALSE, $12)
    RETURNING *`,
    [
      userId,
      messageIdHeader,
      senderName,
      senderEmail,
      recipientName || to.split('@')[0],
      to.trim(),
      cc || null,
      bcc || null,
      subject.trim(),
      body,
      finalHtml,
      sendStatus,
    ]
  );

  const row = insertRes?.rows?.[0];
  return {
    id: String(row?.id || `mail-${Date.now()}`),
    userId,
    folder: 'SENT',
    messageId: messageIdHeader,
    senderName,
    senderEmail,
    recipientName: recipientName || to.split('@')[0],
    recipientEmail: to.trim(),
    cc,
    bcc,
    subject: subject.trim(),
    body,
    htmlContent: finalHtml,
    isRead: true,
    isStarred: false,
    hasAttachments: false,
    status: sendStatus,
    createdAt: row?.created_at?.toISOString?.() || new Date().toISOString(),
    updatedAt: row?.updated_at?.toISOString?.() || new Date().toISOString(),
  };
}

// 3. Query emails with folder, search, and pagination
export async function getEmails(params: {
  userId: string;
  folder?: string;
  search?: string;
  starredOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<{
  emails: EmailRecord[];
  total: number;
  unreadCount: number;
  inboxCount: number;
  sentCount: number;
  draftsCount: number;
  trashCount: number;
  starredCount: number;
}> {
  await ensureEmailsTable();

  const {
    userId,
    folder = 'INBOX',
    search = '',
    starredOnly = false,
    limit = 50,
    offset = 0,
  } = params;

  // Global counts for folder badges
  const countsRes = await query(
    `SELECT
       COUNT(*) FILTER (WHERE folder = 'INBOX') as inbox_total,
       COUNT(*) FILTER (WHERE folder = 'INBOX' AND is_read = FALSE) as inbox_unread,
       COUNT(*) FILTER (WHERE folder = 'SENT') as sent_total,
       COUNT(*) FILTER (WHERE folder = 'DRAFTS') as drafts_total,
       COUNT(*) FILTER (WHERE folder = 'TRASH') as trash_total,
       COUNT(*) FILTER (WHERE is_starred = TRUE) as starred_total
     FROM emails
     WHERE user_id = $1`,
    [userId]
  );

  const countsRow = countsRes?.rows?.[0] || {};
  const inboxCount = parseInt(countsRow.inbox_total || '0', 10);
  const unreadCount = parseInt(countsRow.inbox_unread || '0', 10);
  const sentCount = parseInt(countsRow.sent_total || '0', 10);
  const draftsCount = parseInt(countsRow.drafts_total || '0', 10);
  const trashCount = parseInt(countsRow.trash_total || '0', 10);
  const starredCount = parseInt(countsRow.starred_total || '0', 10);

  // Build filtered query
  const conditions: string[] = ['user_id = $1'];
  const values: any[] = [userId];

  if (starredOnly) {
    conditions.push('is_starred = TRUE');
  } else if (folder) {
    values.push(folder.toUpperCase());
    conditions.push(`folder = $${values.length}`);
  }

  if (search && search.trim()) {
    values.push(`%${search.trim().toLowerCase()}%`);
    const searchIdx = values.length;
    conditions.push(`(
      LOWER(subject) LIKE $${searchIdx} OR
      LOWER(sender_name) LIKE $${searchIdx} OR
      LOWER(sender_email) LIKE $${searchIdx} OR
      LOWER(recipient_email) LIKE $${searchIdx} OR
      LOWER(body) LIKE $${searchIdx}
    )`);
  }

  const whereClause = conditions.join(' AND ');

  const totalRes = await query(
    `SELECT COUNT(*) as total FROM emails WHERE ${whereClause}`,
    values
  );
  const total = parseInt(totalRes?.rows?.[0]?.total || '0', 10);

  values.push(limit);
  const limitIdx = values.length;
  values.push(offset);
  const offsetIdx = values.length;

  const res = await query(
    `SELECT * FROM emails
     WHERE ${whereClause}
     ORDER BY created_at DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    values
  );

  const formatted: EmailRecord[] = (res?.rows || []).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    folder: r.folder,
    messageId: r.message_id || undefined,
    senderName: r.sender_name || 'Unknown',
    senderEmail: r.sender_email,
    recipientName: r.recipient_name || '',
    recipientEmail: r.recipient_email,
    cc: r.cc || undefined,
    bcc: r.bcc || undefined,
    subject: r.subject,
    body: r.body || '',
    htmlContent: r.html_content || '',
    isRead: Boolean(r.is_read),
    isStarred: Boolean(r.is_starred),
    hasAttachments: Boolean(r.has_attachments),
    status: r.status || 'DELIVERED',
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at || new Date().toISOString(),
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at || new Date().toISOString(),
  }));

  return {
    emails: formatted,
    total,
    unreadCount,
    inboxCount,
    sentCount,
    draftsCount,
    trashCount,
    starredCount,
  };
}

// 4. Save Draft
export async function saveDraft(params: {
  userId: string;
  senderName: string;
  senderEmail: string;
  to: string;
  subject: string;
  body: string;
  id?: string;
}): Promise<EmailRecord> {
  await ensureEmailsTable();

  const { userId, senderName, senderEmail, to, subject, body, id } = params;

  if (id) {
    const updateRes = await query(
      `UPDATE emails
       SET recipient_email = $1, subject = $2, body = $3, updated_at = CURRENT_TIMESTAMP
       WHERE id::text = $4 AND user_id = $5
       RETURNING *`,
      [to, subject, body, id, userId]
    );
    if (updateRes && updateRes.rows.length > 0) {
      const r = updateRes.rows[0];
      return {
        id: String(r.id),
        userId,
        folder: 'DRAFTS',
        senderName: r.sender_name,
        senderEmail: r.sender_email,
        recipientName: r.recipient_name || '',
        recipientEmail: r.recipient_email,
        subject: r.subject,
        body: r.body,
        htmlContent: r.html_content || '',
        isRead: true,
        isStarred: Boolean(r.is_starred),
        hasAttachments: false,
        status: 'DRAFT',
        createdAt: r.created_at.toISOString(),
        updatedAt: r.updated_at.toISOString(),
      };
    }
  }

  const insertRes = await query(
    `INSERT INTO emails (
      user_id, folder, sender_name, sender_email, recipient_name,
      recipient_email, subject, body, html_content, is_read, status
    ) VALUES ($1, 'DRAFTS', $2, $3, $4, $5, $6, $7, '', TRUE, 'DRAFT')
    RETURNING *`,
    [userId, senderName, senderEmail, to.split('@')[0], to, subject, body]
  );

  const r = insertRes?.rows?.[0];
  return {
    id: String(r?.id),
    userId,
    folder: 'DRAFTS',
    senderName,
    senderEmail,
    recipientName: to.split('@')[0],
    recipientEmail: to,
    subject,
    body,
    htmlContent: '',
    isRead: true,
    isStarred: false,
    hasAttachments: false,
    status: 'DRAFT',
    createdAt: r?.created_at?.toISOString?.() || new Date().toISOString(),
    updatedAt: r?.updated_at?.toISOString?.() || new Date().toISOString(),
  };
}

// 5. Update Status: toggle star, mark read/unread, move folder
export async function updateEmailStatus(
  id: string,
  userId: string,
  updates: { isRead?: boolean; isStarred?: boolean; folder?: 'INBOX' | 'SENT' | 'DRAFTS' | 'TRASH' }
): Promise<boolean> {
  const sets: string[] = ['updated_at = CURRENT_TIMESTAMP'];
  const values: any[] = [];

  if (updates.isRead !== undefined) {
    values.push(updates.isRead);
    sets.push(`is_read = $${values.length}`);
  }
  if (updates.isStarred !== undefined) {
    values.push(updates.isStarred);
    sets.push(`is_starred = $${values.length}`);
  }
  if (updates.folder !== undefined) {
    values.push(updates.folder);
    sets.push(`folder = $${values.length}`);
  }

  if (values.length === 0) return true;

  values.push(id);
  const idIdx = values.length;
  values.push(userId);
  const userIdx = values.length;

  const res = await query(
    `UPDATE emails SET ${sets.join(', ')} WHERE id::text = $${idIdx} AND user_id = $${userIdx}`,
    values
  );

  return Boolean(res && (res.rowCount ?? 0) > 0);
}

// 6. Delete email (move to TRASH or permanently delete if already in TRASH)
export async function deleteEmail(id: string, userId: string): Promise<{ action: 'trashed' | 'deleted' }> {
  const current = await query(
    'SELECT folder FROM emails WHERE id::text = $1 AND user_id = $2',
    [id, userId]
  );

  if (!current || current.rows.length === 0) {
    throw new Error('Email not found.');
  }

  if (current.rows[0].folder === 'TRASH') {
    // Permanent deletion
    await query('DELETE FROM emails WHERE id::text = $1 AND user_id = $2', [id, userId]);
    return { action: 'deleted' };
  } else {
    // Soft move to Trash
    await query("UPDATE emails SET folder = 'TRASH', updated_at = CURRENT_TIMESTAMP WHERE id::text = $1 AND user_id = $2", [id, userId]);
    return { action: 'trashed' };
  }
}
