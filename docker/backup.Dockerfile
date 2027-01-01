FROM postgres:16-alpine
RUN apk add --no-cache openssl
COPY scripts/backup.sh /usr/local/bin/backup.sh
COPY scripts/restore.sh /usr/local/bin/restore.sh
RUN chmod +x /usr/local/bin/backup.sh /usr/local/bin/restore.sh
ENTRYPOINT ["sh", "-c", "echo '0 2 * * * /bin/sh /usr/local/bin/backup.sh' | crontab - && crond -f -l 2"]
