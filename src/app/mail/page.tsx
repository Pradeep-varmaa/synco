import MailView from '@/components/mail/mail-view';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Mail | SYNCO Enterprise',
  description: 'Read and send emails with enterprise IMAP and SMTP synchronization.',
};

export default function MailPage() {
  return <MailView />;
}
