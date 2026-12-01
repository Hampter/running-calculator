#!/bin/sh
set -eu

docker run --rm --user postgres --entrypoint sh \
  -v "$PWD:/workspace:ro" postgres:17 -c '
    set -eu
    initdb -D /tmp/coach-policy-db --auth=trust >/dev/null
    pg_ctl -D /tmp/coach-policy-db -o "-k /tmp -c listen_addresses=\"\"" -w start >/dev/null
    psql -h /tmp -d postgres -v ON_ERROR_STOP=1 -f /workspace/tests/coach-policies.sql
    pg_ctl -D /tmp/coach-policy-db -m fast -w stop >/dev/null
  '