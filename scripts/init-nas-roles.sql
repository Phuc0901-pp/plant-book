DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'plantbook_migrator') THEN
    CREATE ROLE plantbook_migrator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'plantbook_app') THEN
    CREATE ROLE plantbook_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'plantbook_readonly') THEN
    CREATE ROLE plantbook_readonly NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO plantbook_migrator, plantbook_app, plantbook_readonly;
GRANT CREATE ON SCHEMA public TO plantbook_migrator;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, plantbook_app, plantbook_readonly;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO plantbook_migrator;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO plantbook_migrator;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO plantbook_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO plantbook_app;

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE
  public.audit_logs,
  public.data_audit_logs,
  public.nfc_security_audit_logs,
  public.security_incidents
FROM plantbook_app;

GRANT SELECT ON ALL TABLES IN SCHEMA public TO plantbook_readonly;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO plantbook_readonly;
