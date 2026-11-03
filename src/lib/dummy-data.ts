// In-memory dynamic runtime stores (empty by default; populated dynamically via DB, API, or user creation)

export interface DummyUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  department: string;
  avatar: string;
  firstLogin?: boolean;
}

export interface DummyEvent {
  id: string;
  userId: string;
  teamId?: string;
  teamName?: string;
  title: string;
  description: string;
  start: string;
  end: string;
  allDay: boolean;
  backgroundColor: string;
  borderColor: string;
  meetingUrl?: string;
  guestsCount: number;
}

export interface DummyTask {
  id: string;
  creatorId: string;
  assigneeId: string;
  teamId?: string;
  teamName?: string;
  title: string;
  description: string;
  status: 'TODO' | 'IN_PROGRESS' | 'COMPLETED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueDate: string;
  assigneeName: string;
  assigneeAvatar: string;
  category: string;
  syncToCalendar: boolean;
  createdAt: string;
}

export interface DummyNote {
  id: string;
  userId: string;
  teamId?: string;
  teamName?: string;
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  color?: string;
  createdAt: string;
}

export interface DummyCustomerEmail {
  id: string;
  userId: string;
  senderName: string;
  senderEmail: string;
  customerName: string;
  customerEmail: string;
  customerCompany: string;
  subject: string;
  body: string;
  htmlContent: string;
  status: 'SENT' | 'DELIVERED';
  createdAt: string;
}

export interface TeamMemberRef {
  userId: string;
  name: string;
  email: string;
  role: 'OWNER' | 'LEAD' | 'MEMBER' | 'VIEWER';
  avatar?: string;
  department?: string;
}

export interface DummyTeam {
  id: string;
  organizationId?: string;
  externalId?: string; // Identifier from the separate external app (e.g. HRIS, Okta, Portal)
  name: string;
  slug: string;
  description: string;
  leadUserId?: string;
  leadName?: string;
  source: 'manual' | 'external_api' | 'scim';
  status: 'ACTIVE' | 'ARCHIVED';
  members: TeamMemberRef[];
  createdAt: string;
  updatedAt: string;
}

export interface DummyApiKey {
  id: string;
  organizationId?: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  rawKeyPreview?: string;
  permissions: string[];
  createdAt: string;
  lastUsedAt?: string;
}

export interface DummySyncLog {
  id: string;
  sourceApp: string;
  action: 'TEAM_CREATED' | 'TEAM_UPDATED' | 'MEMBERS_SYNCED' | 'TEAM_ARCHIVED';
  teamName: string;
  externalId?: string;
  status: 'SUCCESS' | 'ERROR';
  details: string;
  timestamp: string;
}

// All runtime data arrays start completely empty: 100% dynamic
export const DUMMY_USERS: DummyUser[] = [];
export const DUMMY_EVENTS: DummyEvent[] = [];
export const DUMMY_TASKS: DummyTask[] = [];
export const DUMMY_NOTES: DummyNote[] = [];
export const DUMMY_CUSTOMER_EMAILS: DummyCustomerEmail[] = [];
export const DUMMY_TEAMS: DummyTeam[] = [];
export const DUMMY_API_KEYS: DummyApiKey[] = [];
export const DUMMY_SYNC_LOGS: DummySyncLog[] = [];

export function updateDummyUserPassword(emailOrId: string, newHash: string) {
  const user = DUMMY_USERS.find(
    (u) => u.id === emailOrId || u.email.toLowerCase() === emailOrId.toLowerCase()
  );
  if (user) {
    user.passwordHash = newHash;
    user.firstLogin = false;
  }
}

export function addDummyCustomerEmail(email: DummyCustomerEmail) {
  DUMMY_CUSTOMER_EMAILS.unshift(email);
}

// Mutators and accessors for teams
export function getDummyTeams(): DummyTeam[] {
  return DUMMY_TEAMS.filter((t) => t.status === 'ACTIVE');
}

export function getAllDummyTeams(): DummyTeam[] {
  return DUMMY_TEAMS;
}

export function getDummyTeamById(idOrSlug: string): DummyTeam | undefined {
  return DUMMY_TEAMS.find(
    (t) => t.id === idOrSlug || t.slug === idOrSlug || t.externalId === idOrSlug
  );
}

export function createDummyTeam(teamData: {
  name: string;
  description?: string;
  leadUserId?: string;
  source?: 'manual' | 'external_api' | 'scim';
  externalId?: string;
  members?: TeamMemberRef[];
}): DummyTeam {
  const slug = teamData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const id = `team-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  
  let leadName: string | undefined = undefined;
  if (teamData.leadUserId) {
    const u = DUMMY_USERS.find((usr) => usr.id === teamData.leadUserId);
    if (u) leadName = u.name;
  }

  const newTeam: DummyTeam = {
    id,
    organizationId: 'org-synco-default',
    externalId: teamData.externalId,
    name: teamData.name,
    slug,
    description: teamData.description || '',
    leadUserId: teamData.leadUserId,
    leadName,
    source: teamData.source || 'manual',
    status: 'ACTIVE',
    members: teamData.members || [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  DUMMY_TEAMS.unshift(newTeam);
  return newTeam;
}

export function upsertDummyTeamFromExternal(payload: {
  externalId: string;
  name: string;
  description?: string;
  sourceApp?: string;
  leadEmail?: string;
  members?: { email: string; name?: string; role?: string }[];
}): { team: DummyTeam; isNew: boolean } {
  const existingIdx = DUMMY_TEAMS.findIndex((t) => t.externalId === payload.externalId);
  const nowStr = new Date().toISOString();

  // Resolve members and auto-provision user accounts if missing
  const teamMembers: TeamMemberRef[] = [];
  let leadUserId: string | undefined = undefined;
  let leadName: string | undefined = undefined;

  if (payload.members && Array.isArray(payload.members)) {
    for (const m of payload.members) {
      const email = m.email.trim().toLowerCase();
      let user = DUMMY_USERS.find((u) => u.email.toLowerCase() === email);

      // Auto-provision user if they do not exist yet
      if (!user) {
        const newUserId = `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const userName = m.name || email.split('@')[0];
        const defaultRole = m.role === 'LEAD' ? 'Tech Lead' : 'Team Member';
        
        user = {
          id: newUserId,
          name: userName,
          email,
          passwordHash: '$2b$10$on3jNEEkzuEK.nOhz2Rx2.tu0Xw4fYUcIR.pE/CW2wT3R6yvu1d6S',
          role: defaultRole,
          department: payload.name,
          avatar: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(userName)}`,
          firstLogin: true,
        };
        DUMMY_USERS.push(user);
      }

      const roleType = (m.role?.toUpperCase() || 'MEMBER') as 'OWNER' | 'LEAD' | 'MEMBER' | 'VIEWER';
      teamMembers.push({
        userId: user.id,
        name: user.name,
        email: user.email,
        role: roleType,
        avatar: user.avatar,
        department: payload.name,
      });

      if (payload.leadEmail && payload.leadEmail.toLowerCase() === email) {
        leadUserId = user.id;
        leadName = user.name;
      }
    }
  }

  if (!leadUserId && payload.leadEmail) {
    const leadUser = DUMMY_USERS.find((u) => u.email.toLowerCase() === payload.leadEmail?.toLowerCase());
    if (leadUser) {
      leadUserId = leadUser.id;
      leadName = leadUser.name;
    }
  }

  if (existingIdx >= 0) {
    const current = DUMMY_TEAMS[existingIdx];
    current.name = payload.name;
    current.description = payload.description || current.description;
    current.updatedAt = nowStr;
    if (leadUserId) {
      current.leadUserId = leadUserId;
      current.leadName = leadName;
    }
    if (teamMembers.length > 0) {
      current.members = teamMembers;
    }
    current.status = 'ACTIVE';

    DUMMY_SYNC_LOGS.unshift({
      id: `log-${Date.now()}`,
      sourceApp: payload.sourceApp || 'External API',
      action: 'TEAM_UPDATED',
      teamName: current.name,
      externalId: payload.externalId,
      status: 'SUCCESS',
      details: `Team updated from external payload with ${current.members.length} member(s).`,
      timestamp: nowStr,
    });

    return { team: current, isNew: false };
  } else {
    const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newTeam: DummyTeam = {
      id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      organizationId: 'org-synco-default',
      externalId: payload.externalId,
      name: payload.name,
      slug,
      description: payload.description || `Synced team from ${payload.sourceApp || 'external app'}`,
      leadUserId,
      leadName,
      source: 'external_api',
      status: 'ACTIVE',
      members: teamMembers,
      createdAt: nowStr,
      updatedAt: nowStr,
    };

    DUMMY_TEAMS.unshift(newTeam);

    DUMMY_SYNC_LOGS.unshift({
      id: `log-${Date.now()}`,
      sourceApp: payload.sourceApp || 'External API',
      action: 'TEAM_CREATED',
      teamName: newTeam.name,
      externalId: payload.externalId,
      status: 'SUCCESS',
      details: `New team ingested from external app with ${newTeam.members.length} member(s).`,
      timestamp: nowStr,
    });

    return { team: newTeam, isNew: true };
  }
}

export function deleteDummyTeam(idOrExternalId: string): boolean {
  const idx = DUMMY_TEAMS.findIndex((t) => t.id === idOrExternalId || t.externalId === idOrExternalId);
  if (idx >= 0) {
    const deleted = DUMMY_TEAMS.splice(idx, 1)[0];
    DUMMY_SYNC_LOGS.unshift({
      id: `log-${Date.now()}`,
      sourceApp: 'Admin/API',
      action: 'TEAM_ARCHIVED',
      teamName: deleted.name,
      externalId: deleted.externalId,
      status: 'SUCCESS',
      details: `Team ${deleted.name} removed or archived.`,
      timestamp: new Date().toISOString(),
    });
    return true;
  }
  return false;
}

export function getDummyApiKeys(): DummyApiKey[] {
  return DUMMY_API_KEYS;
}

export function createDummyApiKey(name: string): { key: DummyApiKey; rawToken: string } {
  const randomSuffix = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  const rawToken = `synco_live_${randomSuffix}`;
  const keyPrefix = rawToken.slice(0, 15);

  const newKey: DummyApiKey = {
    id: `key-${Date.now()}`,
    organizationId: 'org-synco-default',
    name,
    keyPrefix,
    keyHash: rawToken,
    rawKeyPreview: rawToken,
    permissions: ['teams:read', 'teams:write', 'members:write'],
    createdAt: new Date().toISOString(),
    lastUsedAt: undefined,
  };

  DUMMY_API_KEYS.unshift(newKey);
  return { key: newKey, rawToken };
}

export function verifyDummyApiKey(token: string): boolean {
  if (!token) return false;
  const clean = token.replace(/^Bearer\s+/i, '').trim();
  const found = DUMMY_API_KEYS.find((k) => k.keyHash === clean || k.rawKeyPreview === clean);
  if (found) {
    found.lastUsedAt = new Date().toISOString();
    return true;
  }
  return false;
}

export function getDummySyncLogs(): DummySyncLog[] {
  return DUMMY_SYNC_LOGS;
}
