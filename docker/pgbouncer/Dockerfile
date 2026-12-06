FROM alpine:3.21

RUN apk add --no-cache pgbouncer postgresql16-client \
  && addgroup -S pgbouncer \
  && adduser -S -D -H -G pgbouncer pgbouncer \
  && mkdir -p /etc/pgbouncer \
  && chown pgbouncer:pgbouncer /etc/pgbouncer

COPY entrypoint.sh /entrypoint.sh
RUN chmod 755 /entrypoint.sh

EXPOSE 5432
USER pgbouncer
ENTRYPOINT ["/entrypoint.sh"]
