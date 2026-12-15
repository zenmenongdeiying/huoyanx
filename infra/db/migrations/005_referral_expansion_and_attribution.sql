ALTER TABLE users
  ALTER COLUMN referral_code TYPE VARCHAR(33)
  USING rtrim(referral_code);

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_referral_code_format;

DROP INDEX IF EXISTS users_referral_code_uidx;

CREATE UNIQUE INDEX users_referral_code_uidx
  ON users(referral_code);

ALTER TABLE users
  ADD CONSTRAINT users_referral_code_format
  CHECK (referral_code ~ '^[A-HJ-NP-Z][0-9]{3,32});

ALTER TABLE users
  ADD COLUMN referred_by_user_id UUID
  REFERENCES users(id) ON DELETE RESTRICT;

CREATE INDEX users_referred_by_created_idx
  ON users(referred_by_user_id, created_at DESC)
  WHERE referred_by_user_id IS NOT NULL;

CREATE TABLE referral_code_allocator (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  digit_length SMALLINT NOT NULL CHECK (digit_length BETWEEN 3 AND 32),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO referral_code_allocator(id, digit_length)
SELECT 1,
       CASE WHEN count(*) >= 21600 THEN 4 ELSE 3 END
FROM users
WHERE referral_code ~ '^[A-HJ-NP-Z][0-9]{3}$';
);

ALTER TABLE users
  ADD COLUMN referred_by_user_id UUID
  REFERENCES users(id) ON DELETE RESTRICT;

CREATE INDEX users_referred_by_created_idx
  ON users(referred_by_user_id, created_at DESC)
  WHERE referred_by_user_id IS NOT NULL;

CREATE TABLE referral_code_allocator (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  digit_length SMALLINT NOT NULL CHECK (digit_length IN (3, 4)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO referral_code_allocator(id, digit_length)
SELECT 1,
       CASE WHEN count(*) >= 21600 THEN 4 ELSE 3 END
FROM users
WHERE referral_code ~ '^[A-HJ-NP-Z][0-9]{3}$';
