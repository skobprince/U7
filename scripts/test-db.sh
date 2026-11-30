#!/usr/bin/env bash
# Runs the U7 migrations, seed and security tests against a throwaway database
# on a local PostgreSQL server. Connection settings come from the standard
# PG* environment variables, for example:
#   PGHOST=localhost PGPORT=5432 PGUSER=postgres scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DB="u7_test_$$"
psql -d postgres -q -c "create database $DB"
trap 'psql -d postgres -q -c "drop database if exists $DB" >/dev/null' EXIT

run() { psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$1"; }

run db-tests/mock-supabase.sql
for f in supabase/migrations/*.sql; do run "$f"; done
run supabase/seed.sql
out=$(run db-tests/rls.test.sql 2>&1) || { echo "$out" | grep -E "FAIL|ERROR"; exit 1; }
echo "$out" | grep -E "OK|PASSED" | sed 's/^.*NOTICE:  //'
