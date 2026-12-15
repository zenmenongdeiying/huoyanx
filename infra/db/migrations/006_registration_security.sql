CREATE TABLE system_settings (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  open_registration BOOLEAN NOT NULL DEFAULT true,
  referral_code_required BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO system_settings(id) VALUES (1);

CREATE TABLE registration_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone CHAR(11) NOT NULL,
  code_hash CHAR(64) NOT NULL,
  answer_hash CHAR(64) NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX registration_challenges_phone_created_idx
  ON registration_challenges(phone, created_at DESC);

CREATE TABLE registration_rate_limits (
  scope VARCHAR(8) NOT NULL CHECK (scope IN ('phone', 'ip')),
  key_hash CHAR(64) NOT NULL,
  request_date DATE NOT NULL DEFAULT CURRENT_DATE,
  request_count SMALLINT NOT NULL DEFAULT 0 CHECK (request_count BETWEEN 0 AND 3),
  last_requested_at TIMESTAMPTZ,
  PRIMARY KEY (scope, key_hash, request_date)
);

CREATE INDEX registration_rate_limits_date_idx
  ON registration_rate_limits(request_date);
