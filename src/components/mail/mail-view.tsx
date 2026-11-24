'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import {
  Mail,
  Send,
  Inbox,
  Star,
  FileEdit,
  Trash2,
  RefreshCw,
  Search,
  CheckCircle,
  X,
  Reply,
  Forward,
  Eye,
  MailCheck,
  RotateCcw,
  Sparkles,
  Paperclip,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import styles from './mail.module.css';

export interface EmailItem {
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

const TEMPLATES = [
  {
    id: 'blank',
    name: 'Blank',
    subject: '',
    body: '',
  },
  {
    id: 'project_update',
    name: 'Project Update',
    subject: 'SYNCO Project & Milestone Update',
    body: `Hello Team,\n\nHere is our latest status update regarding ongoing deliverables and tasks:\n\n- Milestone: On Track\n- Action Items: Review updated tasks on the SYNCO dashboard\n\nPlease let me know if you have any questions.\n\nBest regards,`,
  },
  {
    id: 'client_onboarding',
    name: 'Welcome & Onboarding',
    subject: 'Welcome to SYNCO Workspace',
    body: `Dear Client,\n\nWelcome! We are excited to collaborate with you. Your workspace has been configured and is ready for task and calendar synchronization.\n\nFeel free to reply to this email if you need any assistance getting started.\n\nSincerely,`,
  },
  {
    id: 'meeting_followup',
    name: 'Meeting Follow-up',
    subject: 'Follow-up: Discussion Notes & Next Steps',
    body: `Hi,\n\nThank you for taking the time to meet today. Below is a brief recap of our key discussion points and next steps:\n\n1. Review project timeline\n2. Next sync scheduled for next week\n\nLooking forward to our continued progress.\n\nBest regards,`,
  },
];

export default function MailView() {
  const { data: session } = useSession();

  // Navigation & Filter State
  const [activeFolder, setActiveFolder] = useState<'INBOX' | 'SENT' | 'DRAFTS' | 'TRASH'>('INBOX');
  const [starredOnly, setStarredOnly] = useState(false);
  const [filterTab, setFilterTab] = useState<'all' | 'unread' | 'starred'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Data State
  const [emails, setEmails] = useState<EmailItem[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<EmailItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Folder Counts
  const [counts, setCounts] = useState({
    unreadCount: 0,
    inboxCount: 0,
    sentCount: 0,
    draftsCount: 0,
    trashCount: 0,
    starredCount: 0,
  });

  // Compose Modal State
  const [composeOpen, setComposeOpen] = useState(false);
  const [toEmail, setToEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [bccEmail, setBccEmail] = useState('');
  const [showCcBcc, setShowCcBcc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('blank');
  const [includeBrandedSignature, setIncludeBrandedSignature] = useState(true);
  const [isSending, setIsSending] = useState(false);

  // Quick Reply in reader pane
  const [quickReplyText, setQuickReplyText] = useState('');
  const [isQuickReplying, setIsQuickReplying] = useState(false);

  // Notifications
  const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Current user details
  const senderName = session?.user?.name || 'SYNCO Lead';
  const senderEmail = session?.user?.email || 'team@synco.app';

  // Fetch emails from API
  const fetchEmails = useCallback(async (selectFirst = false) => {
    setLoading(true);
    try {
      const isStarredFilter = filterTab === 'starred' || starredOnly;
      const params = new URLSearchParams({
        folder: activeFolder,
        search: searchQuery,
        starred: isStarredFilter ? 'true' : 'false',
      });

      const res = await fetch(`/api/mail?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.emails)) {
          let list: EmailItem[] = data.emails;
          if (filterTab === 'unread') {
            list = list.filter((e) => !e.isRead);
          }
          setEmails(list);

          setCounts({
            unreadCount: data.unreadCount || 0,
            inboxCount: data.inboxCount || 0,
            sentCount: data.sentCount || 0,
            draftsCount: data.draftsCount || 0,
            trashCount: data.trashCount || 0,
            starredCount: data.starredCount || 0,
          });

          // Auto-select first email if requested or keep current selected email fresh
          if (selectFirst && list.length > 0) {
            handleSelectEmail(list[0]);
          } else if (selectedEmail) {
            const updatedSelected = list.find((e) => e.id === selectedEmail.id);
            if (updatedSelected) {
              setSelectedEmail(updatedSelected);
            }
          }
        }
      }
    } catch (e) {
      console.error('Failed to load emails:', e);
    } finally {
      setLoading(false);
    }
  }, [activeFolder, searchQuery, filterTab, starredOnly, selectedEmail]);

  useEffect(() => {
    fetchEmails();
  }, [activeFolder, filterTab, starredOnly]);

  // Sync Inbox from Gmail IMAP
  const handleSyncInbox = async () => {
    setSyncing(true);
    setAlert(null);
    try {
      const res = await fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync' }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAlert({
          type: 'success',
          message: data.message || `Successfully synced with Gmail mailbox.`,
        });
        fetchEmails();
      } else {
        setAlert({
          type: 'error',
          message: data.error || 'Failed to sync emails from Gmail.',
        });
      }
    } catch (e: any) {
      setAlert({
        type: 'error',
        message: 'Network error connecting to IMAP server.',
      });
    } finally {
      setSyncing(false);
    }
  };

  // Select an email and mark as read
  const handleSelectEmail = async (email: EmailItem) => {
    setSelectedEmail(email);
    if (!email.isRead) {
      // Optimistic update
      setEmails((prev) =>
        prev.map((e) => (e.id === email.id ? { ...e, isRead: true } : e))
      );
      setCounts((prev) => ({
        ...prev,
        unreadCount: Math.max(0, prev.unreadCount - 1),
      }));

      // API call to mark read
      fetch(`/api/mail/${email.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead: true }),
      }).catch(() => {});
    }
  };

  // Toggle Star
  const handleToggleStar = async (email: EmailItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const newStarred = !email.isStarred;

    // Optimistic update
    setEmails((prev) =>
      prev.map((item) =>
        item.id === email.id ? { ...item, isStarred: newStarred } : item
      )
    );
    if (selectedEmail && selectedEmail.id === email.id) {
      setSelectedEmail((prev) => (prev ? { ...prev, isStarred: newStarred } : null));
    }
    setCounts((prev) => ({
      ...prev,
      starredCount: newStarred ? prev.starredCount + 1 : Math.max(0, prev.starredCount - 1),
    }));

    try {
      await fetch(`/api/mail/${email.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isStarred: newStarred }),
      });
    } catch (err) {
      console.error('Failed to toggle star:', err);
    }
  };

  // Mark Unread
  const handleMarkUnread = async (email: EmailItem) => {
    setEmails((prev) =>
      prev.map((e) => (e.id === email.id ? { ...e, isRead: false } : e))
    );
    if (selectedEmail?.id === email.id) {
      setSelectedEmail((prev) => (prev ? { ...prev, isRead: false } : null));
    }
    setCounts((prev) => ({
      ...prev,
      unreadCount: prev.unreadCount + 1,
    }));

    await fetch(`/api/mail/${email.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isRead: false }),
    });
  };

  // Delete / Trash email
  const handleDeleteEmail = async (email: EmailItem) => {
    try {
      const res = await fetch(`/api/mail/${email.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        setEmails((prev) => prev.filter((e) => e.id !== email.id));
        if (selectedEmail?.id === email.id) {
          setSelectedEmail(null);
        }
        setAlert({
          type: 'success',
          message: data.message || 'Email removed.',
        });
        fetchEmails();
      }
    } catch (err) {
      setAlert({ type: 'error', message: 'Failed to delete email.' });
    }
  };

  // Reply handler: opens compose pre-filled
  const handleReply = (email: EmailItem) => {
    setToEmail(email.senderEmail);
    setSubject(email.subject.startsWith('Re:') ? email.subject : `Re: ${email.subject}`);
    setBody(
      `\n\n-----------------------------\nOn ${new Date(email.createdAt).toLocaleString()}, ${email.senderName} <${email.senderEmail}> wrote:\n> ${email.body.replace(/\n/g, '\n> ')}`
    );
    setComposeOpen(true);
  };

  // Forward handler
  const handleForward = (email: EmailItem) => {
    setToEmail('');
    setSubject(email.subject.startsWith('Fwd:') ? email.subject : `Fwd: ${email.subject}`);
    setBody(
      `\n\n---------- Forwarded message ---------\nFrom: ${email.senderName} <${email.senderEmail}>\nDate: ${new Date(email.createdAt).toLocaleString()}\nSubject: ${email.subject}\nTo: ${email.recipientEmail}\n\n${email.body}`
    );
    setComposeOpen(true);
  };

  // Quick Reply directly in reader pane
  const handleSendQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmail || !quickReplyText.trim()) return;

    setIsQuickReplying(true);
    try {
      const res = await fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          to: selectedEmail.senderEmail,
          subject: selectedEmail.subject.startsWith('Re:')
            ? selectedEmail.subject
            : `Re: ${selectedEmail.subject}`,
          body: quickReplyText.trim(),
          includeBrandedSignature: true,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setAlert({
          type: 'success',
          message: `Reply sent to ${selectedEmail.senderEmail}!`,
        });
        setQuickReplyText('');
        fetchEmails();
      } else {
        setAlert({
          type: 'error',
          message: data.error || 'Failed to dispatch reply.',
        });
      }
    } catch {
      setAlert({ type: 'error', message: 'Network error sending reply.' });
    } finally {
      setIsQuickReplying(false);
    }
  };

  // Apply template in compose modal
  const handleSelectTemplate = (templateId: string) => {
    const tmpl = TEMPLATES.find((t) => t.id === templateId);
    if (!tmpl) return;
    setSelectedTemplate(templateId);
    if (tmpl.subject) setSubject(tmpl.subject);
    if (tmpl.body) setBody(tmpl.body);
  };

  // Dispatch email via SMTP
  const handleSendMail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toEmail.trim()) {
      setAlert({ type: 'error', message: 'Recipient email address (To) is required.' });
      return;
    }
    if (!subject.trim()) {
      setAlert({ type: 'error', message: 'Subject is required.' });
      return;
    }

    setIsSending(true);
    setAlert(null);

    try {
      const res = await fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          to: toEmail.trim(),
          cc: ccEmail.trim() || undefined,
          bcc: bccEmail.trim() || undefined,
          subject: subject.trim(),
          body: body.trim(),
          includeBrandedSignature,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setAlert({
          type: 'success',
          message: `Email dispatched to ${toEmail.trim()} and logged in Sent folder.`,
        });
        setComposeOpen(false);
        resetComposeForm();
        fetchEmails();
      } else {
        setAlert({
          type: 'error',
          message: data.error || 'Failed to dispatch email.',
        });
      }
    } catch {
      setAlert({ type: 'error', message: 'Network error communicating with mail server.' });
    } finally {
      setIsSending(false);
    }
  };

  // Save Draft
  const handleSaveDraft = async () => {
    if (!subject.trim() && !body.trim() && !toEmail.trim()) return;

    try {
      const res = await fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'draft',
          to: toEmail.trim(),
          subject: subject.trim() || '(Draft - No Subject)',
          body: body.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAlert({ type: 'success', message: 'Draft saved successfully.' });
        setComposeOpen(false);
        resetComposeForm();
        fetchEmails();
      }
    } catch {
      setAlert({ type: 'error', message: 'Failed to save draft.' });
    }
  };

  const resetComposeForm = () => {
    setToEmail('');
    setCcEmail('');
    setBccEmail('');
    setShowCcBcc(false);
    setSubject('');
    setBody('');
    setSelectedTemplate('blank');
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      if (d.toDateString() === now.toDateString()) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }
      return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const formatFullDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className={styles.mailContainer}>
      {/* 1. Header Banner */}
      <div className={styles.headerCard}>
        <div className={styles.headerLeft}>
          <div className={styles.headerIconBadge}>
            <Mail size={24} />
          </div>
          <div className={styles.headerTitles}>
            <h2 className={styles.pageHeading}>Enterprise Mail Hub</h2>
            <p className={styles.pageSubheading}>
              Full bidirectional messaging: live IMAP reading &amp; verified SMTP outbound with signature branding
            </p>
          </div>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.syncStatusPill}>
            <span className={styles.statusDotGreen} />
            <span>Gmail IMAP &amp; SMTP Connected</span>
          </div>

          <button
            type="button"
            className={styles.syncBtn}
            onClick={handleSyncInbox}
            disabled={syncing}
            title="Check for new incoming emails via IMAP"
          >
            <RefreshCw size={15} className={syncing ? styles.spinning : ''} />
            <span>{syncing ? 'Syncing...' : 'Sync Inbox'}</span>
          </button>

          <button
            type="button"
            className={styles.composePrimaryBtn}
            onClick={() => {
              resetComposeForm();
              setComposeOpen(true);
            }}
          >
            <Send size={16} />
            <span>Compose Email</span>
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {alert && (
        <div className={`${styles.alertBanner} ${alert.type === 'success' ? styles.alertSuccess : styles.alertError}`}>
          <span>{alert.message}</span>
          <button
            type="button"
            className={styles.alertCloseBtn}
            onClick={() => setAlert(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 2. Mail Main Layout */}
      <div className={styles.mailLayout}>
        {/* Left Navigation: Folders */}
        <aside className={styles.folderNavCard}>
          <button
            type="button"
            className={styles.composeSidebarBtn}
            onClick={() => {
              resetComposeForm();
              setComposeOpen(true);
            }}
          >
            <Mail size={16} />
            <span>New Message</span>
          </button>

          <nav className={styles.folderList}>
            <button
              type="button"
              className={`${styles.folderItem} ${activeFolder === 'INBOX' && !starredOnly ? styles.folderItemActive : ''}`}
              onClick={() => {
                setActiveFolder('INBOX');
                setStarredOnly(false);
                setSelectedEmail(null);
              }}
            >
              <div className={styles.folderItemLeft}>
                <Inbox size={17} />
                <span>Inbox</span>
              </div>
              {counts.unreadCount > 0 ? (
                <span className={styles.folderBadge}>{counts.unreadCount}</span>
              ) : (
                <span className={styles.folderBadgeNeutral}>{counts.inboxCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.folderItem} ${starredOnly ? styles.folderItemActive : ''}`}
              onClick={() => {
                setStarredOnly(true);
                setSelectedEmail(null);
              }}
            >
              <div className={styles.folderItemLeft}>
                <Star size={17} />
                <span>Starred</span>
              </div>
              {counts.starredCount > 0 && (
                <span className={styles.folderBadgeNeutral}>{counts.starredCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.folderItem} ${activeFolder === 'SENT' && !starredOnly ? styles.folderItemActive : ''}`}
              onClick={() => {
                setActiveFolder('SENT');
                setStarredOnly(false);
                setSelectedEmail(null);
              }}
            >
              <div className={styles.folderItemLeft}>
                <Send size={17} />
                <span>Sent</span>
              </div>
              {counts.sentCount > 0 && (
                <span className={styles.folderBadgeNeutral}>{counts.sentCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.folderItem} ${activeFolder === 'DRAFTS' && !starredOnly ? styles.folderItemActive : ''}`}
              onClick={() => {
                setActiveFolder('DRAFTS');
                setStarredOnly(false);
                setSelectedEmail(null);
              }}
            >
              <div className={styles.folderItemLeft}>
                <FileEdit size={17} />
                <span>Drafts</span>
              </div>
              {counts.draftsCount > 0 && (
                <span className={styles.folderBadgeNeutral}>{counts.draftsCount}</span>
              )}
            </button>

            <button
              type="button"
              className={`${styles.folderItem} ${activeFolder === 'TRASH' && !starredOnly ? styles.folderItemActive : ''}`}
              onClick={() => {
                setActiveFolder('TRASH');
                setStarredOnly(false);
                setSelectedEmail(null);
              }}
            >
              <div className={styles.folderItemLeft}>
                <Trash2 size={17} />
                <span>Trash</span>
              </div>
              {counts.trashCount > 0 && (
                <span className={styles.folderBadgeNeutral}>{counts.trashCount}</span>
              )}
            </button>
          </nav>

          <div className={styles.mailboxInfoBox}>
            <span className={styles.mailboxInfoTitle}>Active Mailbox</span>
            <span className={styles.mailboxInfoEmail}>{senderEmail}</span>
            <span className={styles.mailboxInfoProtocols}>
              <CheckCircle size={13} />
              SSL/TLS 993 &amp; 465 Active
            </span>
          </div>
        </aside>

        {/* Center Pane: Email List */}
        <section className={styles.mailListPane}>
          <div className={styles.mailListHeader}>
            <div className={styles.searchBarWrapper}>
              <Search size={15} className={styles.searchIcon} />
              <input
                type="text"
                className={styles.searchInput}
                placeholder="Search subject, sender, body..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') fetchEmails();
                }}
              />
            </div>

            <div className={styles.filterPillsRow}>
              <div className={styles.filterTabs}>
                <button
                  type="button"
                  className={`${styles.filterTabBtn} ${filterTab === 'all' ? styles.filterTabBtnActive : ''}`}
                  onClick={() => setFilterTab('all')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`${styles.filterTabBtn} ${filterTab === 'unread' ? styles.filterTabBtnActive : ''}`}
                  onClick={() => setFilterTab('unread')}
                >
                  Unread
                </button>
                <button
                  type="button"
                  className={`${styles.filterTabBtn} ${filterTab === 'starred' ? styles.filterTabBtnActive : ''}`}
                  onClick={() => setFilterTab('starred')}
                >
                  Starred
                </button>
              </div>

              <span className={styles.listSummaryText}>
                {emails.length} message{emails.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <div className={styles.emailItemsList}>
            {loading ? (
              <div className={styles.emptyListState}>
                <RefreshCw size={24} className={styles.spinning} />
                <span>Loading mailbox...</span>
              </div>
            ) : emails.length === 0 ? (
              <div className={styles.emptyListState}>
                <div className={styles.emptyIconCircle}>
                  <Mail size={24} />
                </div>
                <h4 className={styles.emptyTitle}>No Messages</h4>
                <p className={styles.emptyText}>
                  {searchQuery
                    ? 'No messages matched your search query.'
                    : activeFolder === 'INBOX'
                    ? 'Your inbox is empty. Click "Sync Inbox" to check for new messages via IMAP.'
                    : `No messages in ${activeFolder.toLowerCase()}.`}
                </p>
              </div>
            ) : (
              emails.map((item) => {
                const isSelected = selectedEmail?.id === item.id;
                const isFromMe = activeFolder === 'SENT';
                const displayName = isFromMe
                  ? `To: ${item.recipientName || item.recipientEmail}`
                  : item.senderName || item.senderEmail;
                const initials = (item.senderName || item.senderEmail).slice(0, 2).toUpperCase();

                return (
                  <div
                    key={item.id}
                    className={`${styles.emailCard} ${isSelected ? styles.emailCardActive : ''} ${
                      !item.isRead ? styles.emailCardUnread : ''
                    }`}
                    onClick={() => handleSelectEmail(item)}
                    role="button"
                    tabIndex={0}
                  >
                    {!item.isRead && <div className={styles.unreadDot} />}

                    <div className={styles.avatarCircle}>{initials}</div>

                    <div className={styles.emailCardContent}>
                      <div className={styles.emailTopLine}>
                        <span className={styles.emailSender}>{displayName}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className={styles.emailDate}>{formatDate(item.createdAt)}</span>
                          <button
                            type="button"
                            className={`${styles.starBtn} ${item.isStarred ? styles.starBtnStarred : ''}`}
                            onClick={(e) => handleToggleStar(item, e)}
                            aria-label="Star message"
                          >
                            <Star size={14} fill={item.isStarred ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      </div>

                      <div className={styles.emailSubject}>{item.subject}</div>
                      <div className={styles.emailSnippet}>
                        {item.body ? item.body.replace(/\s+/g, ' ').slice(0, 90) : '(No body preview)'}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Pane: Email Detail & Reader */}
        <main className={styles.mailDetailPane}>
          {selectedEmail ? (
            <>
              {/* Action Bar */}
              <div className={styles.detailActionBar}>
                <div className={styles.detailActionGroup}>
                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => handleReply(selectedEmail)}
                    title="Reply to sender"
                  >
                    <Reply size={15} />
                    <span>Reply</span>
                  </button>

                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => handleForward(selectedEmail)}
                    title="Forward email"
                  >
                    <Forward size={15} />
                    <span>Forward</span>
                  </button>

                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => handleToggleStar(selectedEmail)}
                  >
                    <Star
                      size={15}
                      fill={selectedEmail.isStarred ? '#eab308' : 'none'}
                      color={selectedEmail.isStarred ? '#eab308' : '#64748b'}
                    />
                    <span>{selectedEmail.isStarred ? 'Starred' : 'Star'}</span>
                  </button>

                  <button
                    type="button"
                    className={styles.actionBtn}
                    onClick={() => handleMarkUnread(selectedEmail)}
                  >
                    <MailCheck size={15} />
                    <span>Mark Unread</span>
                  </button>
                </div>

                <div className={styles.detailActionGroup}>
                  <button
                    type="button"
                    className={`${styles.actionBtn} ${styles.actionBtnDanger}`}
                    onClick={() => handleDeleteEmail(selectedEmail)}
                    title="Delete message"
                  >
                    <Trash2 size={15} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>

              {/* Reader Header */}
              <div className={styles.detailHeader}>
                <h3 className={styles.detailSubjectLine}>{selectedEmail.subject}</h3>

                <div className={styles.detailSenderCard}>
                  <div className={styles.senderMetaGroup}>
                    <div className={styles.senderAvatarLarge}>
                      {(selectedEmail.senderName || selectedEmail.senderEmail).slice(0, 2).toUpperCase()}
                    </div>
                    <div className={styles.senderDetails}>
                      <span className={styles.senderNameText}>{selectedEmail.senderName}</span>
                      <span className={styles.senderEmailText}>{selectedEmail.senderEmail}</span>
                      <span className={styles.recipientLine}>
                        to {selectedEmail.recipientName ? `${selectedEmail.recipientName} ` : ''}&lt;{selectedEmail.recipientEmail}&gt;
                        {selectedEmail.cc ? ` • CC: ${selectedEmail.cc}` : ''}
                      </span>
                    </div>
                  </div>

                  <span className={styles.detailTimestamp}>
                    {formatFullDate(selectedEmail.createdAt)}
                  </span>
                </div>
              </div>

              {/* Reader Content Body */}
              <div className={styles.detailBodyContainer}>
                {selectedEmail.htmlContent ? (
                  <div
                    className={styles.htmlContentWrapper}
                    dangerouslySetInnerHTML={{ __html: selectedEmail.htmlContent }}
                  />
                ) : (
                  <div className={styles.plainTextContent}>{selectedEmail.body}</div>
                )}
              </div>

              {/* Bottom Quick Reply Strip */}
              <form className={styles.quickReplyStrip} onSubmit={handleSendQuickReply}>
                <input
                  type="text"
                  className={styles.quickReplyInput}
                  placeholder={`Quick reply to ${selectedEmail.senderName}...`}
                  value={quickReplyText}
                  onChange={(e) => setQuickReplyText(e.target.value)}
                />
                <button
                  type="submit"
                  className={styles.quickReplyBtn}
                  disabled={isQuickReplying || !quickReplyText.trim()}
                >
                  <Send size={15} />
                  <span>{isQuickReplying ? 'Sending...' : 'Send'}</span>
                </button>
              </form>
            </>
          ) : (
            <div className={styles.detailPlaceholder}>
              <div className={styles.emptyIconCircle}>
                <Mail size={32} />
              </div>
              <h3 className={styles.emptyTitle}>Select a Message to Read</h3>
              <p className={styles.emptyText}>
                Choose any email from the list on the left to read its full message, sender headers, attachments, and reply.
              </p>
            </div>
          )}
        </main>
      </div>

      {/* 3. Compose Email Modal */}
      {composeOpen && (
        <div className={styles.modalBackdrop}>
          <div className={styles.composeModalDialog}>
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleGroup}>
                <Send size={18} color="#ff9800" />
                <h3 className={styles.modalTitle}>Compose Email</h3>
              </div>
              <button
                type="button"
                className={styles.closeModalBtn}
                onClick={() => setComposeOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <form className={styles.composeForm} onSubmit={handleSendMail}>
              {/* To field */}
              <div className={styles.formRow}>
                <label className={styles.formLabel}>
                  <span>To:</span>
                  <button
                    type="button"
                    className={styles.toggleExtraLink}
                    onClick={() => setShowCcBcc((prev) => !prev)}
                  >
                    {showCcBcc ? 'Hide CC/BCC' : 'Show CC/BCC'}
                  </button>
                </label>
                <input
                  type="email"
                  className={styles.formInput}
                  placeholder="recipient@example.com"
                  value={toEmail}
                  onChange={(e) => setToEmail(e.target.value)}
                  required
                />
              </div>

              {/* CC & BCC Fields */}
              {showCcBcc && (
                <>
                  <div className={styles.formRow}>
                    <label className={styles.formLabel}>CC:</label>
                    <input
                      type="text"
                      className={styles.formInput}
                      placeholder="cc@example.com (comma separated)"
                      value={ccEmail}
                      onChange={(e) => setCcEmail(e.target.value)}
                    />
                  </div>
                  <div className={styles.formRow}>
                    <label className={styles.formLabel}>BCC:</label>
                    <input
                      type="text"
                      className={styles.formInput}
                      placeholder="bcc@example.com"
                      value={bccEmail}
                      onChange={(e) => setBccEmail(e.target.value)}
                    />
                  </div>
                </>
              )}

              {/* Subject */}
              <div className={styles.formRow}>
                <label className={styles.formLabel}>Subject:</label>
                <input
                  type="text"
                  className={styles.formInput}
                  placeholder="Subject line"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  required
                />
              </div>

              {/* Template Selectors */}
              <div className={styles.formRow}>
                <label className={styles.formLabel}>Quick Templates:</label>
                <div className={styles.templatesGroup}>
                  {TEMPLATES.map((tmpl) => (
                    <button
                      key={tmpl.id}
                      type="button"
                      className={`${styles.templatePill} ${selectedTemplate === tmpl.id ? styles.templatePillActive : ''}`}
                      onClick={() => handleSelectTemplate(tmpl.id)}
                    >
                      {tmpl.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message Body */}
              <div className={styles.formRow}>
                <label className={styles.formLabel}>Message:</label>
                <textarea
                  className={styles.formTextarea}
                  placeholder="Type your message here..."
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={8}
                />
              </div>

              {/* Verified Signature Card Checkbox */}
              <label className={styles.signatureCheckboxLabel}>
                <input
                  type="checkbox"
                  checked={includeBrandedSignature}
                  onChange={(e) => setIncludeBrandedSignature(e.target.checked)}
                />
                <span>Include Official SYNCO Branded Signature Card with Logo</span>
              </label>

              {/* Footer Actions */}
              <div className={styles.composeFooter}>
                <div className={styles.footerLeft}>
                  <button
                    type="button"
                    className={styles.discardBtn}
                    onClick={() => setComposeOpen(false)}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    className={styles.draftBtn}
                    onClick={handleSaveDraft}
                  >
                    Save Draft
                  </button>
                </div>

                <div className={styles.footerActions}>
                  <button
                    type="submit"
                    className={styles.sendBtn}
                    disabled={isSending}
                  >
                    <Send size={16} />
                    <span>{isSending ? 'Dispatching via SMTP...' : 'Send Message'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
