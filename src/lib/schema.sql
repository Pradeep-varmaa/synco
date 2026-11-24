-- SYNCO Database Tables (Neon PostgreSQL)
-- Plain table structures without constraints or insert statements

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255),
    email VARCHAR(255),
    password VARCHAR(255),
    image TEXT,
    role VARCHAR(50) DEFAULT 'Member',
    first_login BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Accounts Table (NextAuth & Google OAuth tokens)
CREATE TABLE IF NOT EXISTS accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    type VARCHAR(50),
    provider VARCHAR(50),
    provider_account_id VARCHAR(255),
    refresh_token TEXT,
    access_token TEXT,
    expires_at BIGINT,
    token_type VARCHAR(50),
    scope TEXT,
    id_token TEXT,
    session_state TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Sessions Table (NextAuth)
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_token VARCHAR(255),
    user_id UUID,
    expires TIMESTAMP WITH TIME ZONE
);

-- 4. Verification Tokens Table
CREATE TABLE IF NOT EXISTS verification_tokens (
    identifier VARCHAR(255),
    token VARCHAR(255),
    expires TIMESTAMP WITH TIME ZONE
);

-- 5. Team Members Table (Task delegation directory)
CREATE TABLE IF NOT EXISTS team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    name VARCHAR(255),
    email VARCHAR(255),
    avatar TEXT,
    role VARCHAR(100) DEFAULT 'Team Member',
    department VARCHAR(100) DEFAULT 'Engineering',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 6. Calendar Events Table (FullCalendar & Google Calendar sync)
CREATE TABLE IF NOT EXISTS calendar_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    title VARCHAR(255),
    description TEXT,
    start_time TIMESTAMP WITH TIME ZONE,
    end_time TIMESTAMP WITH TIME ZONE,
    all_day BOOLEAN DEFAULT FALSE,
    meeting_url TEXT,
    location TEXT,
    color VARCHAR(50) DEFAULT '#0c8388',
    guests_count INT DEFAULT 1,
    google_event_id VARCHAR(255),
    etag VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Tasks Table (Task management & person assignment)
CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id UUID,
    assignee_id UUID,
    title VARCHAR(255),
    description TEXT,
    status VARCHAR(50) DEFAULT 'TODO',
    priority VARCHAR(50) DEFAULT 'MEDIUM',
    due_date TIMESTAMP WITH TIME ZONE,
    category VARCHAR(100) DEFAULT 'General',
    sync_to_calendar BOOLEAN DEFAULT FALSE,
    calendar_event_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Notes Table
CREATE TABLE IF NOT EXISTS notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    title VARCHAR(255),
    content TEXT,
    category VARCHAR(100) DEFAULT 'General',
    is_pinned BOOLEAN DEFAULT FALSE,
    color VARCHAR(50) DEFAULT '#ffffff',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 9. Mail Templates Table (Dynamic email notification templates)
CREATE TABLE IF NOT EXISTS mail_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) UNIQUE,
    subject VARCHAR(255),
    body TEXT,
    variables TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. Customer Emails Table (Customer communications & sent history)
CREATE TABLE IF NOT EXISTS customer_emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    sender_name VARCHAR(255),
    sender_email VARCHAR(255),
    customer_name VARCHAR(255),
    customer_email VARCHAR(255) NOT NULL,
    customer_company VARCHAR(255),
    subject VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    html_content TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'SENT',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ========================================================
-- ENTERPRISE MULTI-TEAM & EXTERNAL INGESTION TABLES
-- ========================================================

-- 11. Organizations Table (Tenant container)
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 12. Teams Table (Supports native teams and teams synced from external apps)
CREATE TABLE IF NOT EXISTS teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID,
    external_id VARCHAR(255),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100),
    description TEXT,
    lead_user_id UUID,
    source VARCHAR(50) DEFAULT 'manual', -- 'manual', 'external_api', 'scim'
    status VARCHAR(50) DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Unique index for external syncing: prevents duplicate teams when synced from outside apps
CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_external_id ON teams (external_id) WHERE external_id IS NOT NULL;

-- 13. Team Memberships Table (Many-to-many link between users and teams)
CREATE TABLE IF NOT EXISTS team_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL,
    user_id UUID NOT NULL,
    role VARCHAR(50) DEFAULT 'MEMBER', -- 'OWNER', 'LEAD', 'MEMBER', 'VIEWER'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_team_user ON team_memberships (team_id, user_id);

-- 14. API Keys Table (Authentication for external apps to push teams & sync users)
CREATE TABLE IF NOT EXISTS api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID,
    name VARCHAR(255) NOT NULL,
    key_prefix VARCHAR(32) NOT NULL,
    key_hash VARCHAR(255) NOT NULL,
    permissions JSONB DEFAULT '["teams:read", "teams:write", "members:write"]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP WITH TIME ZONE
);

-- 15. External Sync Logs Table (Audit trail for external app sync events)
CREATE TABLE IF NOT EXISTS external_sync_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID,
    source_app VARCHAR(255),
    action VARCHAR(100),
    payload JSONB,
    status VARCHAR(50) DEFAULT 'SUCCESS',
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 16. Emails Table (Enterprise Mail Hub: Inbox, Sent, Drafts, Trash with IMAP & SMTP sync)
CREATE TABLE IF NOT EXISTS emails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id VARCHAR(255),
    folder VARCHAR(50) DEFAULT 'INBOX', -- 'INBOX', 'SENT', 'DRAFTS', 'TRASH'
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
    status VARCHAR(50) DEFAULT 'DELIVERED', -- 'DELIVERED', 'SENT', 'DRAFT', 'FAILED'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_emails_user_folder ON emails (user_id, folder, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_emails_user_message_id ON emails (user_id, message_id) WHERE message_id IS NOT NULL;

-- Ensure team_id column exists on core entities
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS team_id UUID;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS organization_id UUID;
ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS team_id UUID;
ALTER TABLE notes ADD COLUMN IF NOT EXISTS team_id UUID;
ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_id UUID;

