'use client';

import React, { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import {
  UserPlus,
  X,
  Mail,
  Check,
  Shield,
  Building2,
  CalendarDays,
  Users,
  Copy,
  Terminal,
  Zap,
  Trash2,
  RefreshCw,
  ExternalLink,
  Plus,
  KeyRound,
} from 'lucide-react';
import { TeamMember } from '@/app/api/team/route';
import { useTeam, Team } from '@/context/team-context';
import styles from './settings.module.css';

interface MailTemplate {
  id?: string;
  name: string;
  subject: string;
  body: string;
  variables?: string;
}

interface SyncLog {
  id: string;
  sourceApp: string;
  action: string;
  teamName: string;
  externalId?: string;
  status: string;
  details: string;
  timestamp: string;
}

export default function SettingsView() {
  const { data: session } = useSession();
  const { teams, refreshTeams } = useTeam();
  const [activeTab, setActiveTab] = useState<'teams' | 'calendar' | 'members' | 'templates'>('teams');

  // Calendar sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('Last synced 3 minutes ago');

  // Team Directory state
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  // Add outside user modal state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Product Engineer');
  const [inviteDepartment, setInviteDepartment] = useState('Engineering');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteSuccessMsg, setInviteSuccessMsg] = useState('');

  // Enterprise Create Team Modal
  const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamDescription, setNewTeamDescription] = useState('');
  const [newTeamLeadId, setNewTeamLeadId] = useState('');
  const [isCreatingTeam, setIsCreatingTeam] = useState(false);
  const [teamFeedbackMsg, setTeamFeedbackMsg] = useState('');

  // External App Ingestion Simulation & Key State
  const [apiKey, setApiKey] = useState('');
  const [originUrl, setOriginUrl] = useState('');
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simulateSuccessMsg, setSimulateSuccessMsg] = useState('');
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);

  // Outbound Webhook state
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [webhookNotice, setWebhookNotice] = useState('');

  // Mail templates management state
  const [templates, setTemplates] = useState<MailTemplate[]>([]);
  const [selectedTemplateName, setSelectedTemplateName] = useState('task_assigned');
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateStatusMsg, setTemplateStatusMsg] = useState('');

  // Read URL query param if tab=teams and load dynamic environment config
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setOriginUrl(window.location.origin);
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'teams' || tabParam === 'calendar' || tabParam === 'members' || tabParam === 'templates') {
        setActiveTab(tabParam as 'teams' | 'calendar' | 'members' | 'templates');
      }
    }

    // Dynamically fetch enterprise API keys
    fetch('/api/v1/external/api-keys')
      .then((res) => res.json())
      .then((data) => {
        if (data.keys && data.keys.length > 0) {
          setApiKey(data.keys[0].rawKeyPreview || data.keys[0].keyPrefix);
        }
      })
      .catch(() => {});

    // Dynamically fetch outbound webhook configuration
    fetch('/api/v1/external/webhooks')
      .then((res) => res.json())
      .then((data) => {
        if (data.config) {
          setWebhookUrl(data.config.url);
          setWebhookSecret(data.config.secret);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    // Fetch team members
    fetch('/api/team')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setTeamMembers(data);
          if (data.length > 0 && !newTeamLeadId) {
            setNewTeamLeadId(data[0].id);
          }
        }
      })
      .catch((e) => console.error(e));

    // Fetch dynamic mail templates
    fetch('/api/mail-templates')
      .then((res) => res.json())
      .then((data) => {
        if (data.templates && Array.isArray(data.templates)) {
          setTemplates(data.templates);
          const current = data.templates.find((t: MailTemplate) => t.name === 'task_assigned') || data.templates[0];
          if (current) {
            setEditSubject(current.subject);
            setEditBody(current.body);
          }
        }
      })
      .catch((e) => console.error(e));

    // Fetch sync logs
    fetch('/api/v1/external/simulate')
      .then((res) => res.json())
      .then((data) => {
        if (data.logs && Array.isArray(data.logs)) {
          setSyncLogs(data.logs);
        }
      })
      .catch(() => {});
  }, [newTeamLeadId]);

  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/calendar/sync', { method: 'POST' });
      if (res.ok) {
        setSyncMessage('Synced successfully just now');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(() => setIsSyncing(false), 900);
    }
  };

  const handleSelectTemplate = (templateName: string) => {
    setSelectedTemplateName(templateName);
    const tmpl = templates.find((t) => t.name === templateName);
    if (tmpl) {
      setEditSubject(tmpl.subject);
      setEditBody(tmpl.body);
      setTemplateStatusMsg('');
    }
  };

  const handleSaveTemplate = async () => {
    setIsSavingTemplate(true);
    setTemplateStatusMsg('');
    try {
      const res = await fetch('/api/mail-templates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: selectedTemplateName,
          subject: editSubject,
          body: editBody,
        }),
      });

      if (res.ok) {
        setTemplateStatusMsg('Template saved and updated dynamically!');
        setTemplates((prev) =>
          prev.map((t) =>
            t.name === selectedTemplateName
              ? { ...t, subject: editSubject, body: editBody }
              : t
          )
        );
      } else {
        const errData = await res.json();
        setTemplateStatusMsg(errData.error || 'Failed to save template.');
      }
    } catch (err) {
      console.error(err);
      setTemplateStatusMsg('Network error while saving template.');
    } finally {
      setIsSavingTemplate(false);
      setTimeout(() => setTemplateStatusMsg(''), 4000);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;

    setIsInviting(true);
    setInviteSuccessMsg('');

    try {
      const res = await fetch('/api/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: inviteName,
          email: inviteEmail,
          role: inviteRole,
          department: inviteDepartment,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setTeamMembers((prev) => [...prev, data.member]);
        setInviteSuccessMsg(
          `User invited! An email with default password "${data.defaultPassword}" was sent to ${inviteEmail}.`
        );
        setInviteName('');
        setInviteEmail('');
        setTimeout(() => {
          setIsInviteModalOpen(false);
          setInviteSuccessMsg('');
        }, 3000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsInviting(false);
    }
  };

  const handleCreateTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;

    setIsCreatingTeam(true);
    setTeamFeedbackMsg('');

    try {
      const res = await fetch('/api/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newTeamName.trim(),
          description: newTeamDescription.trim(),
          leadUserId: newTeamLeadId || undefined,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        await refreshTeams();
        setTeamFeedbackMsg(`Team "${newTeamName}" created successfully!`);
        setNewTeamName('');
        setNewTeamDescription('');
        setTimeout(() => {
          setIsCreateTeamOpen(false);
          setTeamFeedbackMsg('');
        }, 1500);
      } else {
        setTeamFeedbackMsg(data.error || 'Failed to create team');
      }
    } catch (err) {
      console.error(err);
      setTeamFeedbackMsg('Network error creating team');
    } finally {
      setIsCreatingTeam(false);
    }
  };

  const handleDeleteTeam = async (teamId: string, teamName: string) => {
    if (!confirm(`Are you sure you want to archive or remove the team "${teamName}"?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/v1/external/teams/${teamId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
      });
      if (res.ok) {
        await refreshTeams();
      }
    } catch (err) {
      console.error('Failed to delete team:', err);
    }
  };

  const handleSimulateExternalSync = async () => {
    setIsSimulating(true);
    setSimulateSuccessMsg('');
    try {
      const res = await fetch('/api/v1/external/simulate', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        setSimulateSuccessMsg(data.message || 'External team ingested successfully!');
        if (data.logs) setSyncLogs(data.logs);
        await refreshTeams();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSimulating(false);
      setTimeout(() => setSimulateSuccessMsg(''), 5000);
    }
  };

  const handleTestWebhookPing = async () => {
    setIsTestingWebhook(true);
    setWebhookNotice('');
    try {
      const res = await fetch('/api/v1/external/webhooks', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setWebhookNotice(data.message || 'HMAC webhook ping dispatched!');
        // Refresh logs
        fetch('/api/v1/external/simulate')
          .then((r) => r.json())
          .then((d) => {
            if (d.logs) setSyncLogs(d.logs);
          })
          .catch(() => {});
      }
    } catch {
      setWebhookNotice('Failed to dispatch webhook test ping.');
    } finally {
      setIsTestingWebhook(false);
      setTimeout(() => setWebhookNotice(''), 5000);
    }
  };

  const handleGenerateApiKey = async () => {
    setIsGeneratingKey(true);
    try {
      const res = await fetch('/api/v1/external/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Enterprise Integration Key' }),
      });
      const data = await res.json();
      if (data.key?.rawToken) {
        setApiKey(data.key.rawToken);
      }
    } catch (e) {
      console.error('Failed to generate API key:', e);
    } finally {
      setIsGeneratingKey(false);
    }
  };

  const copyToClipboard = (text: string, type: 'key' | 'curl') => {
    navigator.clipboard.writeText(text);
    if (type === 'key') {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    }
  };

  const endpointUrl = `${originUrl || 'https://synco.app'}/api/v1/external/teams`;
  const userLeadEmail = session?.user?.email || 'admin@enterprise.com';
  const userLeadName = session?.user?.name || 'Admin Lead';

  const curlExample = `curl -X POST "${endpointUrl}" \\
  -H "Authorization: Bearer ${apiKey || 'YOUR_ENTERPRISE_API_KEY'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "externalId": "ext-team-sre-${Date.now().toString(36)}",
    "name": "Cloud Infrastructure & SRE",
    "description": "Enterprise cloud systems and 24/7 SLA monitoring",
    "sourceApp": "Enterprise HRIS Portal",
    "leadEmail": "${userLeadEmail}",
    "members": [
      { "email": "${userLeadEmail}", "name": "${userLeadName}", "role": "LEAD" },
      { "email": "devops.lead@enterprise.com", "name": "DevOps Engineer", "role": "MEMBER" }
    ]
  }'`;

  const currentTemplate = templates.find((t) => t.name === selectedTemplateName);

  return (
    <div className={styles.settingsContainer}>
      {/* Navigation Tabs */}
      <div className={styles.topTabsNav}>
        <button
          type="button"
          className={`${styles.topTabBtn} ${activeTab === 'teams' ? styles.topTabActive : ''}`}
          onClick={() => setActiveTab('teams')}
        >
          <Building2 size={16} />
          <span>Enterprise Teams & External Apps</span>
        </button>
        <button
          type="button"
          className={`${styles.topTabBtn} ${activeTab === 'calendar' ? styles.topTabActive : ''}`}
          onClick={() => setActiveTab('calendar')}
        >
          <CalendarDays size={16} />
          <span>Google Calendar API</span>
        </button>
        <button
          type="button"
          className={`${styles.topTabBtn} ${activeTab === 'members' ? styles.topTabActive : ''}`}
          onClick={() => setActiveTab('members')}
        >
          <Users size={16} />
          <span>Members Directory</span>
        </button>
        <button
          type="button"
          className={`${styles.topTabBtn} ${activeTab === 'templates' ? styles.topTabActive : ''}`}
          onClick={() => setActiveTab('templates')}
        >
          <Mail size={16} />
          <span>Email Templates</span>
        </button>
      </div>

      {/* ==================================================== */}
      {/* TAB 1: ENTERPRISE TEAMS & EXTERNAL APP INGESTION    */}
      {/* ==================================================== */}
      {activeTab === 'teams' && (
        <>
          {/* Section 1: Active Enterprise Teams */}
          <div className={styles.settingsCard}>
            <div className={styles.cardHeader}>
              <div className={styles.headerText}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 className={styles.cardTitle}>Enterprise Teams</h3>
                  <span className={styles.enterpriseBadge}>Multi-Team</span>
                </div>
                <span className={styles.cardSubtitle}>
                  Manage departments, cross-functional squads, and synced rosters across your organization
                </span>
              </div>

              <button
                type="button"
                className={styles.addMemberBtn}
                onClick={() => setIsCreateTeamOpen(true)}
              >
                <Plus size={16} />
                <span>+ Create Team</span>
              </button>
            </div>

            <div className={styles.teamsGridContainer}>
              {teams.map((t) => {
                const isExternal = t.source === 'external_api' || Boolean(t.externalId);
                return (
                  <div key={t.id} className={styles.enterpriseTeamCard}>
                    <div>
                      <div className={styles.teamCardTop}>
                        <div className={styles.teamAvatar}>
                          {t.name.slice(0, 1).toUpperCase()}
                        </div>
                        <div className={styles.teamHeadingGroup}>
                          <h4 className={styles.teamTitle} title={t.name}>
                            {t.name}
                          </h4>
                          <div>
                            {isExternal ? (
                              <span className={`${styles.originBadge} ${styles.originExternal}`}>
                                <Zap size={10} />
                                <span>Synced: {t.externalId}</span>
                              </span>
                            ) : (
                              <span className={`${styles.originBadge} ${styles.originNative}`}>
                                Native Team
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          className={styles.deleteTeamBtn}
                          title="Archive Team"
                          onClick={() => handleDeleteTeam(t.id, t.name)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      {t.description && (
                        <p className={styles.teamDesc} style={{ marginTop: '8px' }}>
                          {t.description}
                        </p>
                      )}
                    </div>

                    <div className={styles.teamCardFooter}>
                      <div>
                        <span>Lead: </span>
                        <span className={styles.teamLeadText}>
                          {t.leadName || 'Unassigned'}
                        </span>
                      </div>
                      <span>{t.memberCount || t.members?.length || 0} members</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 2: External App Ingestion Gateway */}
          <div className={styles.settingsCard}>
            <div className={styles.cardHeader}>
              <div className={styles.headerText}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 className={styles.cardTitle}>External App Ingestion Gateway</h3>
                  <span className={`${styles.originBadge} ${styles.originExternal}`}>
                    REST Ingestion Active
                  </span>
                </div>
                <span className={styles.cardSubtitle}>
                  Add or sync teams and members directly from a separate application, HRIS, or Identity Provider
                </span>
              </div>

              <button
                type="button"
                className={styles.simulateBtn}
                onClick={handleSimulateExternalSync}
                disabled={isSimulating}
              >
                <Zap size={15} />
                <span>{isSimulating ? 'Ingesting...' : '⚡ Simulate External App Push'}</span>
              </button>
            </div>

            {simulateSuccessMsg && (
              <div className={styles.inviteSuccessBanner}>
                <Check size={18} />
                <span>{simulateSuccessMsg}</span>
              </div>
            )}

            <div className={styles.integrationHero}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>
                  Ingestion Webhook / REST Endpoint URL
                </span>
                <div className={styles.endpointBox}>
                  <span>POST {endpointUrl}</span>
                  <button
                    type="button"
                    className={styles.copyBtn}
                    onClick={() => copyToClipboard(endpointUrl, 'key')}
                  >
                    <Copy size={12} />
                    <span>Copy URL</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>
                  Enterprise API Bearer Key
                </span>
                <div className={styles.endpointBox}>
                  <span>{apiKey || 'No active key generated yet'}</span>
                  {apiKey ? (
                    <button
                      type="button"
                      className={styles.copyBtn}
                      onClick={() => copyToClipboard(apiKey, 'key')}
                    >
                      {copiedKey ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                      <span>{copiedKey ? 'Copied!' : 'Copy Key'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.copyBtn}
                      onClick={handleGenerateApiKey}
                      disabled={isGeneratingKey}
                    >
                      <Plus size={12} />
                      <span>{isGeneratingKey ? 'Generating...' : 'Generate Key'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>
                    How Separate Apps Push Teams (cURL Specification)
                  </span>
                  <button
                    type="button"
                    className={styles.copyBtn}
                    onClick={() => copyToClipboard(curlExample, 'curl')}
                  >
                    {copiedCurl ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                    <span>{copiedCurl ? 'Copied cURL!' : 'Copy cURL'}</span>
                  </button>
                </div>
                <pre className={styles.curlBox}>{curlExample}</pre>
              </div>
            </div>

            {/* Sync Audit Trail */}
            <div style={{ marginTop: '8px' }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>
                Recent Ingestion Activity Logs
              </h4>
              <div className={styles.syncLogsList}>
                {syncLogs.length > 0 ? (
                  syncLogs.map((log) => (
                    <div key={log.id} className={`${styles.syncLogItem} ${styles.syncLogSuccess}`}>
                      <div>
                        <span className={styles.syncLogTitle}>
                          {log.action} • {log.teamName}
                        </span>
                        <div className={styles.syncLogMeta}>
                          Source: {log.sourceApp} | {log.details}
                        </div>
                      </div>
                      <span className={styles.syncLogMeta}>
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                ) : (
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                    No sync activity recorded yet. Click &quot;Simulate External App Push&quot; above to test.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Outbound Webhooks & HMAC Signatures (Bi-Directional Sync) */}
          <div className={styles.settingsCard}>
            <div className={styles.cardHeader}>
              <div className={styles.headerText}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 className={styles.cardTitle}>Outbound Webhooks (Bi-Directional Sync)</h3>
                  <span className={`${styles.originBadge} ${styles.originNative}`}>
                    HMAC SHA-256
                  </span>
                </div>
                <span className={styles.cardSubtitle}>
                  Notify your external app whenever teams, roles, or members change locally inside SYNCO
                </span>
              </div>

              <button
                type="button"
                className={styles.simulateBtn}
                onClick={handleTestWebhookPing}
                disabled={isTestingWebhook}
              >
                <Terminal size={15} />
                <span>{isTestingWebhook ? 'Pinging...' : '📡 Test Webhook Dispatch (Ping)'}</span>
              </button>
            </div>

            {webhookNotice && (
              <div className={styles.inviteSuccessBanner}>
                <Check size={18} />
                <span>{webhookNotice}</span>
              </div>
            )}

            <div className={styles.integrationHero}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>
                  External App Webhook Listener URL
                </span>
                <div className={styles.endpointBox}>
                  <span>{webhookUrl}</span>
                  <button
                    type="button"
                    className={styles.copyBtn}
                    onClick={() => copyToClipboard(webhookUrl, 'key')}
                  >
                    <Copy size={12} />
                    <span>Copy</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b' }}>
                  HMAC SHA-256 Signing Secret
                </span>
                <div className={styles.endpointBox}>
                  <span>{webhookSecret}</span>
                  <button
                    type="button"
                    className={styles.copyBtn}
                    onClick={() => copyToClipboard(webhookSecret, 'key')}
                  >
                    <Copy size={12} />
                    <span>Copy Secret</span>
                  </button>
                </div>
              </div>

              <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '4px 0 0 0' }}>
                SYNCO signs every outgoing payload with header <code>X-Synco-Signature: sha256=&lt;hmac&gt;</code> and <code>X-Synco-Event: &lt;event_type&gt;</code> so your external service can cryptographically verify that notifications genuinely originate from SYNCO.
              </p>
            </div>
          </div>
        </>
      )}

      {/* ==================================================== */}
      {/* TAB 2: GOOGLE CALENDAR API INTEGRATION               */}
      {/* ==================================================== */}
      {activeTab === 'calendar' && (
        <div className={styles.settingsCard}>
          <div className={styles.cardHeader}>
            <div className={styles.headerText}>
              <h3 className={styles.cardTitle}>Google Calendar API Integration</h3>
              <span className={styles.cardSubtitle}>
                Bidirectional real-time event and task scheduling synchronization
              </span>
            </div>

            <div className={styles.connectionStatus}>
              <div className={styles.statusDot} />
              <span className={styles.statusText}>Connected</span>
            </div>
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingInfo}>
              <span className={styles.settingName}>Sync Engine Status</span>
              <span className={styles.settingDescription}>{syncMessage}</span>
            </div>
            <button
              type="button"
              className={styles.syncActionBtn}
              onClick={handleManualSync}
              disabled={isSyncing}
            >
              {isSyncing ? 'Synchronizing...' : 'Sync Now'}
            </button>
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingInfo}>
              <span className={styles.settingName}>Auto-Sync Task Deadlines</span>
              <span className={styles.settingDescription}>
                Automatically post assigned tasks with due dates to your primary Google Calendar
              </span>
            </div>
            <input type="checkbox" defaultChecked />
          </div>

          <div className={styles.settingRow}>
            <div className={styles.settingInfo}>
              <span className={styles.settingName}>Instant Meeting Creation</span>
              <span className={styles.settingDescription}>
                Auto-generate Google Meet conference links for new events
              </span>
            </div>
            <input type="checkbox" defaultChecked />
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 3: MEMBERS DIRECTORY                             */}
      {/* ==================================================== */}
      {activeTab === 'members' && (
        <div className={styles.settingsCard}>
          <div className={styles.cardHeader}>
            <div className={styles.headerText}>
              <h3 className={styles.cardTitle}>Team Members Directory</h3>
              <span className={styles.cardSubtitle}>
                People available for task delegation and meeting scheduling
              </span>
            </div>

            <button
              type="button"
              className={styles.addMemberBtn}
              onClick={() => setIsInviteModalOpen(true)}
            >
              <UserPlus size={16} />
              <span>+ Add Outside User</span>
            </button>
          </div>

          <div className={styles.teamGrid}>
            {teamMembers.map((member) => (
              <div key={member.id} className={styles.memberCard}>
                <div className={styles.memberAvatar}>
                  {member.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={member.avatar}
                      alt={member.name}
                      className={styles.memberImg}
                    />
                  ) : (
                    member.name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className={styles.memberMeta}>
                  <span className={styles.memberName}>{member.name}</span>
                  <span className={styles.memberRole}>
                    {member.role} • {member.department}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* TAB 4: EMAIL NOTIFICATION TEMPLATES                  */}
      {/* ==================================================== */}
      {activeTab === 'templates' && (
        <div className={styles.settingsCard}>
          <div className={styles.cardHeader}>
            <div className={styles.headerText}>
              <h3 className={styles.cardTitle}>Email Notification Templates</h3>
              <span className={styles.cardSubtitle}>
                Dynamic database templates for task delegation and member invitations
              </span>
            </div>

            <div className={styles.membersOnlyBadge}>
              <Shield size={12} />
              <span>Members Only</span>
            </div>
          </div>

          <div className={styles.templateTabs}>
            <button
              type="button"
              className={`${styles.templateTabBtn} ${
                selectedTemplateName === 'task_assigned' ? styles.templateTabActive : ''
              }`}
              onClick={() => handleSelectTemplate('task_assigned')}
            >
              <Mail size={14} />
              <span>Task Assignment Email</span>
            </button>
            <button
              type="button"
              className={`${styles.templateTabBtn} ${
                selectedTemplateName === 'user_invitation' ? styles.templateTabActive : ''
              }`}
              onClick={() => handleSelectTemplate('user_invitation')}
            >
              <Mail size={14} />
              <span>Member Welcome & Default Password</span>
            </button>
          </div>

          <div className={styles.templateForm}>
            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Subject Line</label>
              <input
                type="text"
                className={styles.fieldInput}
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                placeholder="Email subject..."
              />
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>Available Dynamic Variables</label>
              <div className={styles.tokenList}>
                {currentTemplate?.variables ? (
                  currentTemplate.variables.split(',').map((v: string) => (
                    <span key={v.trim()} className={styles.tokenPill}>
                      {v.trim()}
                    </span>
                  ))
                ) : (
                  <span className={styles.tokenPill}>{"{user_name}"}</span>
                )}
              </div>
            </div>

            <div className={styles.formField}>
              <label className={styles.fieldLabel}>HTML Template Body</label>
              <textarea
                className={styles.fieldTextarea}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                placeholder="HTML template content..."
              />
            </div>

            <div className={styles.templateActionsRow}>
              {templateStatusMsg && (
                <span className={styles.statusNotice}>{templateStatusMsg}</span>
              )}
              <button
                type="button"
                className={styles.saveTemplateBtn}
                onClick={handleSaveTemplate}
                disabled={isSavingTemplate}
              >
                {isSavingTemplate ? 'Saving...' : 'Save Template Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL: CREATE NEW TEAM                               */}
      {/* ==================================================== */}
      {isCreateTeamOpen && (
        <div className={styles.modalBackdrop} onClick={() => setIsCreateTeamOpen(false)}>
          <div className={styles.inviteModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Create New Enterprise Team</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setIsCreateTeamOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <p className={styles.modalNotice}>
              Create a native workspace team. For teams managed externally, connect via the Ingestion API.
            </p>

            {teamFeedbackMsg ? (
              <div className={styles.inviteSuccessBanner}>
                <Check size={18} />
                <span>{teamFeedbackMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleCreateTeamSubmit} className={styles.templateForm}>
                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Team Name</label>
                  <input
                    type="text"
                    className={styles.fieldInput}
                    placeholder="e.g. Infrastructure & Security"
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Description</label>
                  <input
                    type="text"
                    className={styles.fieldInput}
                    placeholder="Brief description of the team's mission"
                    value={newTeamDescription}
                    onChange={(e) => setNewTeamDescription(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Team Lead</label>
                  <select
                    className={styles.fieldInput}
                    value={newTeamLeadId}
                    onChange={(e) => setNewTeamLeadId(e.target.value)}
                  >
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div className={styles.modalFooter}>
                  <button
                    type="button"
                    className={styles.cancelModalBtn}
                    onClick={() => setIsCreateTeamOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={styles.submitModalBtn}
                    disabled={isCreatingTeam}
                  >
                    {isCreatingTeam ? 'Creating...' : 'Create Team'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ==================================================== */}
      {/* MODAL: ADD OUTSIDE USER                              */}
      {/* ==================================================== */}
      {isInviteModalOpen && (
        <div className={styles.modalBackdrop} onClick={() => setIsInviteModalOpen(false)}>
          <div className={styles.inviteModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Add Outside User to Organization</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setIsInviteModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <p className={styles.modalNotice}>
              An account will be created under your organization and an invitation email will be sent
              with an auto-generated default password and login instructions.
            </p>

            {inviteSuccessMsg ? (
              <div className={styles.inviteSuccessBanner}>
                <Check size={18} />
                <span>{inviteSuccessMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className={styles.templateForm}>
                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Full Name</label>
                  <input
                    type="text"
                    className={styles.fieldInput}
                    placeholder="e.g. Alex Johnson"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Email Address</label>
                  <input
                    type="email"
                    className={styles.fieldInput}
                    placeholder="e.g. alex@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Role / Title</label>
                  <input
                    type="text"
                    className={styles.fieldInput}
                    placeholder="e.g. Senior Frontend Engineer"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                  />
                </div>

                <div className={styles.formField}>
                  <label className={styles.fieldLabel}>Department</label>
                  <input
                    type="text"
                    className={styles.fieldInput}
                    placeholder="e.g. Engineering"
                    value={inviteDepartment}
                    onChange={(e) => setInviteDepartment(e.target.value)}
                  />
                </div>

                <div className={styles.modalFooter}>
                  <button
                    type="button"
                    className={styles.cancelModalBtn}
                    onClick={() => setIsInviteModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={styles.submitModalBtn}
                    disabled={isInviting}
                  >
                    {isInviting ? 'Inviting...' : 'Send Invitation & Credentials'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
