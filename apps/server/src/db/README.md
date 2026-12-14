# Database

SQL migrations are versioned in `infra/db/migrations` and applied in order.

- Never edit an already-applied migration; add a new numbered migration.
- Apply migrations with `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <migration-file>`.
- Take a verified backup before applying production migrations.
- The application database role should not be a PostgreSQL superuser.
- Store production credentials in the hosting provider's secret manager, never in Git.
