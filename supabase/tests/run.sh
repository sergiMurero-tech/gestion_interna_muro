#!/usr/bin/env bash
# Aplica todas las migraciones en una base de datos local NUEVA y prueba los permisos.
# Uso: PGHOST=... PGUSER=... supabase/tests/run.sh [nombre_bd]
set -euo pipefail
cd "$(dirname "$0")/.."
db="${1:-muro_test_$$}"
createdb "$db"
trap '[ -n "${KEEP_DB:-}" ] || dropdb "$db"' EXIT
run() { PGOPTIONS="-c client_min_messages=warning" psql -X -q -v ON_ERROR_STOP=1 -d "$db" -f "$1"; }
run tests/00_supabase_stub.sql
for f in migrations/*.sql; do run "$f" >/dev/null; done
for f in migrations/001[1-9]*.sql; do run "$f" >/dev/null; done   # deben poder repetirse
psql -X -q -t -d "$db" -f tests/inscripciones.sql -f tests/documentos_avisos.sql -f tests/cuotas_renovaciones.sql -f tests/idiomas.sql -f tests/pagos_tarjeta.sql 2>&1 | sed -n 's/.*NOTICE: *//p; /ERROR/p'
test "${PIPESTATUS[0]}" -eq 0
