#!/bin/sh
set -eu

escape_quotes() {
  printf '%s' "$1" | sed 's/"/""/g'
}

user_escaped=$(escape_quotes "${POSTGRES_USER}")
password_escaped=$(escape_quotes "${POSTGRES_PASSWORD}")

printf '"%s" "%s"\n' "${user_escaped}" "${password_escaped}" > /tmp/userlist.txt

cat > /tmp/pgbouncer.ini <<EOF
[databases]
${POSTGRES_DB} = host=${POSTGRES_HOST} port=${POSTGRES_INTERNAL_PORT} dbname=${POSTGRES_DB}

[pgbouncer]
listen_addr = 0.0.0.0
listen_port = ${PGBOUNCER_LISTEN_PORT}
auth_type = scram-sha-256
auth_file = /tmp/userlist.txt
pool_mode = ${PGBOUNCER_POOL_MODE}
max_client_conn = ${PGBOUNCER_MAX_CLIENT_CONN}
default_pool_size = ${PGBOUNCER_DEFAULT_POOL_SIZE}
reserve_pool_size = 5
max_db_connections = ${PGBOUNCER_DEFAULT_POOL_SIZE}
max_prepared_statements = ${PGBOUNCER_MAX_PREPARED_STATEMENTS}
ignore_startup_parameters = extra_float_digits,statement_timeout,lock_timeout,idle_in_transaction_session_timeout,options
server_reset_query = DISCARD ALL
admin_users = ${POSTGRES_USER}
stats_users = ${POSTGRES_USER}
pidfile = /tmp/pgbouncer.pid
syslog = 0
EOF

# One PgBouncer per container. Clear a stale pidfile left by an unclean
# stop (e.g. Docker Desktop shutdown), otherwise startup fails with
# "FATAL pidfile exists, another instance running?".
rm -f /tmp/pgbouncer.pid

exec pgbouncer /tmp/pgbouncer.ini
