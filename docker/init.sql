CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create restricted runtime role (abnoub_app) if it does not exist.
-- Note: migrations run as POSTGRES_USER (owner); runtime app connects as abnoub_app.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'abnoub_app') THEN
    CREATE ROLE abnoub_app LOGIN PASSWORD 'change_me_app_password';
  END IF;
END
$$;
