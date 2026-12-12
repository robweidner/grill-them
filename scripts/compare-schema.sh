#!/usr/bin/env bash
# Compares the schema that the repository migrations build with the schema of a deployed project.
# It reads both databases and writes to neither.
#
# Run it before each apply to a deployed project. Continue only when it reports no difference
# and the dry run at the end lists exactly the file you mean to apply.
#
# 1. Build a database from the repository files only. Docker must run.
#
#      supabase start
#      supabase db reset                              # every file in supabase/migrations
#      supabase db reset --version 20261211055301     # or: stop at the last version the deployed project has
#
#    Use the second form when a file is pending. The comparison database must not contain it.
#    Never add --remote to `db reset`. That flag resets the deployed database.
#
# 2. Give the deployed database as a connection string that holds the database password.
#    With the password in the string, the CLI makes no login role on the project.
#    Take the string from the project's Connect dialog (Session pooler, port 5432).
#
#      export DEPLOYED_DB_URL='postgresql://postgres.<project ref>:<password>@<pooler host>:5432/postgres'
#      scripts/compare-schema.sh
#
#    LOCAL_DB_URL sets the other side. The default is the local stack.
#
# The script prints no connection string. Keep the password out of files and shell history.

set -euo pipefail

: "${DEPLOYED_DB_URL:?Set DEPLOYED_DB_URL to the connection string of the deployed database. It must hold the password.}"
LOCAL_DB_URL="${LOCAL_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"

here="$(cd "$(dirname "$0")" && pwd)"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT

# Schema only, with grants, for `public`. The removed lines differ on every run or by client version.
dump() {
  pg_dump "$1" --schema-only --schema=public --no-owner |
    grep -v -e '^\\restrict ' -e '^\\unrestrict ' -e '^-- Dumped ' -e '^-- PostgreSQL database dump'
}

catalog() {
  psql "$1" -X -q -A -t -v ON_ERROR_STOP=1 -f "$here/schema-catalog.sql"
}

dump "$LOCAL_DB_URL" >"$out/repository.dump.sql"
dump "$DEPLOYED_DB_URL" >"$out/deployed.dump.sql"
catalog "$LOCAL_DB_URL" >"$out/repository.catalog.txt"
catalog "$DEPLOYED_DB_URL" >"$out/deployed.catalog.txt"

status=0
echo "== Schema dump of public: repository files (-) against the deployed project (+)"
diff -u "$out/repository.dump.sql" "$out/deployed.dump.sql" && echo "No difference." || status=1
echo
echo "== Cron jobs, triggers on auth and storage tables, publication tables"
diff -u "$out/repository.catalog.txt" "$out/deployed.catalog.txt" && echo "No difference." || status=1
echo

if [ "$status" -ne 0 ]; then
  echo "The schemas differ. Stop. Do not apply a migration until the difference is explained."
  exit 1
fi

cat <<'NEXT'
The schemas match. Now run the dry run. It reads the migration history and applies nothing:

  supabase db push --dry-run --remote="$DEPLOYED_DB_URL"

Continue only when it lists exactly the file you mean to apply, or no file when nothing is pending.
Do not use --include-all, `supabase migration repair`, or `supabase db pull` on the deployed project.
NEXT
