import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/current-user';
import { getEmails, sendEmail, syncInbox, saveDraft } from '@/lib/mail-service';

export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const folder = searchParams.get('folder') || 'INBOX';
  const search = searchParams.get('search') || '';
  const starredOnly = searchParams.get('starred') === 'true';
  const limit = parseInt(searchParams.get('limit') || '50', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

  try {
    const result = await getEmails({
      userId: currentUser.id,
      folder,
      search,
      starredOnly,
      limit,
      offset,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    console.error('Failed to get emails:', err);
    return NextResponse.json({ error: err.message || 'Failed to fetch emails' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = body.action || 'send';

    if (action === 'sync') {
      // Sync incoming emails from IMAP mailbox
      const syncResult = await syncInbox(currentUser.id);
      return NextResponse.json({
        success: true,
        message: `Inbox synced successfully. ${syncResult.syncedCount} new email(s) retrieved.`,
        ...syncResult,
      });
    }

    if (action === 'draft') {
      const { to, subject, body: emailBody, id } = body;
      const draft = await saveDraft({
        userId: currentUser.id,
        senderName: currentUser.name,
        senderEmail: currentUser.email,
        to: to || '',
        subject: subject || '(No Subject)',
        body: emailBody || '',
        id,
      });
      return NextResponse.json({
        success: true,
        message: 'Draft saved successfully',
        draft,
      });
    }

    if (action === 'send') {
      const {
        to,
        recipientName,
        cc,
        bcc,
        subject,
        body: emailBody,
        htmlContent,
        includeBrandedSignature = true,
      } = body;

      if (!to || !to.trim()) {
        return NextResponse.json({ error: 'Recipient email address (To) is required.' }, { status: 400 });
      }

      if (!subject || !subject.trim()) {
        return NextResponse.json({ error: 'Email subject is required.' }, { status: 400 });
      }

      const email = await sendEmail({
        userId: currentUser.id,
        senderName: currentUser.name,
        senderEmail: currentUser.email,
        senderRole: currentUser.role,
        senderDepartment: currentUser.department,
        to: to.trim(),
        recipientName,
        cc,
        bcc,
        subject: subject.trim(),
        body: emailBody || '',
        htmlContent,
        includeBrandedSignature,
      });

      return NextResponse.json({
        success: true,
        message: `Email dispatched to ${to} and recorded in Sent folder.`,
        email,
      });
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err: any) {
    console.error('Mail API POST error:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to process mail request' },
      { status: 500 }
    );
  }
}
