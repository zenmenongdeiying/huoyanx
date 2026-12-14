ALTER TABLE users
  ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;

ALTER TABLE users
  ADD CONSTRAINT users_failed_login_attempts_nonnegative
  CHECK (failed_login_attempts >= 0);

CREATE TABLE IF NOT EXISTS login_security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  attempted_phone CHAR(11) NOT NULL,
  ip_address INET,
  user_agent TEXT,
  outcome VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (attempted_phone ~ '^[0-9]{11}$')
);

CREATE INDEX IF NOT EXISTS login_security_events_phone_time_idx
  ON login_security_events(attempted_phone, created_at DESC);

CREATE INDEX IF NOT EXISTS login_security_events_user_time_idx
  ON login_security_events(user_id, created_at DESC);
