ALTER TABLE users
  ADD COLUMN IF NOT EXISTS referral_code CHAR(4);

CREATE UNIQUE INDEX IF NOT EXISTS users_referral_code_uidx
  ON users(referral_code)
  WHERE referral_code IS NOT NULL;

DO $$
DECLARE
  target RECORD;
  alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  candidate TEXT;
  attempts INTEGER;
BEGIN
  FOR target IN SELECT id FROM users WHERE referral_code IS NULL LOOP
    attempts := 0;
    LOOP
      attempts := attempts + 1;
      candidate :=
        substr(alphabet, floor(random() * length(alphabet))::INTEGER + 1, 1)
        || lpad(floor(random() * 1000)::INTEGER::TEXT, 3, '0');

      BEGIN
        UPDATE users SET referral_code = candidate WHERE id = target.id;
        EXIT;
      EXCEPTION WHEN unique_violation THEN
        IF attempts >= 100 THEN
          RAISE EXCEPTION 'Unable to allocate a unique referral code after % attempts', attempts;
        END IF;
      END;
    END LOOP;
  END LOOP;
END $$;

ALTER TABLE users
  ALTER COLUMN referral_code SET NOT NULL;

ALTER TABLE users
  ADD CONSTRAINT users_referral_code_format
  CHECK (referral_code ~ '^[A-HJ-NP-Z][0-9]{3}$');
