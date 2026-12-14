CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE account_status AS ENUM ('active', 'frozen', 'deleted');
CREATE TYPE message_sender_type AS ENUM ('user', 'admin', 'system');
CREATE TYPE message_content_type AS ENUM ('text', 'image');
CREATE TYPE message_delivery_status AS ENUM ('sent', 'delivered', 'read', 'recalled');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone CHAR(11) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status account_status NOT NULL DEFAULT 'active',
  membership_starts_at TIMESTAMPTZ,
  membership_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (phone ~ '^[0-9]{11}$')
);

CREATE TABLE admin_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status account_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  device_label VARCHAR(160),
  ip_address INET,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Login must revoke expired/previous sessions in a transaction before inserting.
CREATE UNIQUE INDEX user_sessions_one_active_device
  ON user_sessions(user_id)
  WHERE revoked_at IS NULL;

CREATE INDEX user_sessions_expiry_idx ON user_sessions(expires_at);

CREATE TABLE admin_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES admin_accounts(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip_address INET,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX admin_sessions_admin_idx ON admin_sessions(admin_id, expires_at);

CREATE TABLE support_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  is_pinned BOOLEAN NOT NULL DEFAULT false,
  internal_note TEXT,
  user_history_cleared_at TIMESTAMPTZ,
  last_message_at TIMESTAMPTZ,
  unread_for_admin INTEGER NOT NULL DEFAULT 0 CHECK (unread_for_admin >= 0),
  unread_for_user INTEGER NOT NULL DEFAULT 0 CHECK (unread_for_user >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX support_conversations_activity_idx
  ON support_conversations(last_message_at DESC NULLS LAST);

CREATE TABLE conversation_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL UNIQUE,
  color VARCHAR(24),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE conversation_group_members (
  conversation_id UUID NOT NULL REFERENCES support_conversations(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES conversation_groups(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, group_id)
);

CREATE TABLE support_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES support_conversations(id) ON DELETE RESTRICT,
  sender_type message_sender_type NOT NULL,
  sender_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  sender_admin_id UUID REFERENCES admin_accounts(id) ON DELETE RESTRICT,
  content_type message_content_type NOT NULL,
  body VARCHAR(500),
  delivery_status message_delivery_status NOT NULL DEFAULT 'sent',
  recalled_at TIMESTAMPTZ,
  recalled_by_admin_id UUID REFERENCES admin_accounts(id) ON DELETE RESTRICT,
  admin_hidden_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  CHECK (
    (content_type = 'text' AND body IS NOT NULL AND length(body) BETWEEN 1 AND 500)
    OR (content_type = 'image' AND body IS NULL)
  ),
  CHECK (
    (sender_type = 'user' AND sender_user_id IS NOT NULL AND sender_admin_id IS NULL)
    OR (sender_type = 'admin' AND sender_admin_id IS NOT NULL AND sender_user_id IS NULL)
    OR (sender_type = 'system' AND sender_user_id IS NULL AND sender_admin_id IS NULL)
  )
);

CREATE INDEX support_messages_conversation_cursor_idx
  ON support_messages(conversation_id, created_at DESC, id DESC);

CREATE INDEX support_messages_unread_idx
  ON support_messages(conversation_id, sender_type, read_at)
  WHERE read_at IS NULL;

CREATE TABLE message_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL UNIQUE REFERENCES support_messages(id) ON DELETE RESTRICT,
  storage_key TEXT NOT NULL UNIQUE,
  mime_type VARCHAR(100) NOT NULL,
  byte_size BIGINT NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE daily_upload_usage (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  usage_date DATE NOT NULL,
  stored_bytes BIGINT NOT NULL DEFAULT 0 CHECK (stored_bytes >= 0 AND stored_bytes <= 104857600),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_date)
);
