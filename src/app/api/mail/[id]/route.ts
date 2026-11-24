import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/current-user';
import { query } from '@/lib/db';
import { updateEmailStatus, deleteEmail } from '@/lib/mail-service';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const res = await query(
      'SELECT * FROM emails WHERE id::text = $1 AND user_id = $2 LIMIT 1',
      [id, currentUser.id]
    );

    if (!res || res.rows.length === 0) {
      return NextResponse.json({ error: 'Email not found' }, { status: 404 });
    }

    const r = res.rows[0];

    // Auto-mark as read if unread
    if (!r.is_read) {
      await updateEmailStatus(id, currentUser.id, { isRead: true });
      r.is_read = true;
    }

    const formatted = {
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
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : r.updated_at,
    };

    return NextResponse.json({ success: true, email: formatted });
  } catch (err: any) {
    console.error('Failed to get email by ID:', err);
    return NextResponse.json({ error: err.message || 'Failed to retrieve email' }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const body = await req.json();
    const { isRead, isStarred, folder } = body;

    const ok = await updateEmailStatus(id, currentUser.id, { isRead, isStarred, folder });
    if (!ok) {
      return NextResponse.json({ error: 'Failed to update email or email not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, message: 'Email updated successfully' });
  } catch (err: any) {
    console.error('Failed to patch email:', err);
    return NextResponse.json({ error: err.message || 'Failed to update email' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const result = await deleteEmail(id, currentUser.id);
    return NextResponse.json({
      success: true,
      action: result.action,
      message: result.action === 'deleted' ? 'Email permanently deleted.' : 'Email moved to Trash.',
    });
  } catch (err: any) {
    console.error('Failed to delete email:', err);
    return NextResponse.json({ error: err.message || 'Failed to delete email' }, { status: 500 });
  }
}
