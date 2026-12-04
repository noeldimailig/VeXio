# Deployment and Installation

This guide covers installing Arduino Bench on a server for classroom use. The
application is a single Node.js process that serves the built frontend, the
better-auth endpoints, and the classroom API. PostgreSQL stores all persistent
data.

For local development, see [Development and operations](development.md). For
the application design, see [Architecture and design](architecture.md).

## Production topology

```text
students / instructors
        |
        v
  HTTPS reverse proxy
  (nginx, Caddy, or a load balancer)
        |
        v
  Node.js: server.js  ---> PostgreSQL
  - dist/ static assets
  - /api/auth/* better-auth
  - /api/* classroom and simulator API
  - grading worker threads
```

The Node process must be able to reach PostgreSQL. The database should not be
exposed to the public internet.

## Prerequisites

- Linux server (Ubuntu 22.04/24.04, Debian 12, or similar) or Windows Server.
- Node.js **22.5.0 or newer** and npm.
- PostgreSQL **14 or newer**.
- A domain name pointing at the server.
- TLS termination through a reverse proxy or load balancer.
- At least 2 vCPU and 2 GB RAM for small classes. Automated grading runs in
  worker threads and is CPU-intensive during submission bursts.
- `git` if you deploy directly from the repository.

Embedded PGlite is convenient for evaluation, but use a real PostgreSQL server
for production. PGlite is single-process, stores its data on the application
host, and is not suitable for multiple Node instances or independent backups.

## 1. Create the PostgreSQL database

Run as a PostgreSQL administrator:

```bash
sudo -u postgres psql
```

```sql
CREATE ROLE avrjs LOGIN PASSWORD 'replace-with-a-strong-password';
CREATE DATABASE avrjs OWNER avrjs;
\q
```

The application creates its own tables, indexes, and better-auth tables on
startup. The database user therefore needs ownership of the database (or
equivalent schema-creation privileges). No manual SQL migration step is needed.

Connection string:

```text
postgres://avrjs:replace-with-a-strong-password@127.0.0.1:5432/avrjs
```

URL-encode special characters in the password. If the database requires TLS,
set `PGSSL=true`; the current implementation uses a relaxed certificate check,
so prefer a private network or a database endpoint you trust.

## 2. Install the application

Create a dedicated service account and install into `/opt/avrjs`:

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin avrjs
sudo mkdir -p /opt/avrjs
sudo chown avrjs:avrjs /opt/avrjs

sudo -u avrjs git clone <repository-url> /opt/avrjs
cd /opt/avrjs

sudo -u avrjs npm ci
sudo -u avrjs npm run build
sudo -u avrjs npm prune --omit=dev
```

`npm run build` creates `dist/`, which the Node server serves in production.
`npm prune --omit=dev` removes Vite and other build-only packages after the
build. If you rebuild later, run `npm ci` again first.

Verify that the build exists:

```bash
test -f /opt/avrjs/dist/index.html && echo "frontend build present"
```

## 3. Configure environment variables

Create `/etc/avrjs/avrjs.env`:

```bash
sudo install -d -m 0750 /etc/avrjs
sudo tee /etc/avrjs/avrjs.env >/dev/null <<'EOF'
NODE_ENV=production
HOST=127.0.0.1
PORT=3000

DATABASE_URL=postgres://avrjs:replace-with-a-strong-password@127.0.0.1:5432/avrjs
PG_POOL_MAX=10

BETTER_AUTH_SECRET=replace-with-a-long-random-secret
BETTER_AUTH_URL=https://bench.example.edu
APP_URL=https://bench.example.edu

INSTRUCTOR_SIGNUP_CODE=replace-with-a-long-instructor-code
PROCTOR_IDLE_SECONDS=120
EOF

sudo chown root:root /etc/avrjs/avrjs.env
sudo chmod 0600 /etc/avrjs/avrjs.env
```

Generate the auth secret with a cryptographically secure source:

```bash
openssl rand -hex 32
```

Set `HOST=127.0.0.1` when Node runs behind a reverse proxy on the same host. Set
`BETTER_AUTH_URL` and `APP_URL` to the exact public origin, including `https://`
and without a trailing slash. A mismatch causes better-auth to reject sign-in
and sign-up requests.

`INSTRUCTOR_SIGNUP_CODE` gates instructor account creation. Keep it set in
production and share it only with instructors. If it is unset, anyone who can
reach the sign-up page can create an instructor account.

See [.env.example](../.env.example) for the complete variable list.

## 4. Run the application with systemd

Create `/etc/systemd/system/avrjs.service`:

```ini
[Unit]
Description=Arduino Bench
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=avrjs
Group=avrjs
WorkingDirectory=/opt/avrjs
EnvironmentFile=/etc/avrjs/avrjs.env
ExecStart=/usr/bin/node server.js
Restart=on-failure
RestartSec=3
TimeoutStopSec=20

NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
```

If you use external PostgreSQL, the application should not need write access to
`/opt/avrjs`. If you run embedded PGlite instead, add:

```ini
ReadWritePaths=/opt/avrjs/data
```

Enable and start the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now avrjs
sudo systemctl status avrjs
```

Follow logs:

```bash
sudo journalctl -u avrjs -f
```

Check the public health endpoint locally:

```bash
curl http://127.0.0.1:3000/api/health
```

Expected response:

```json
{"ok":true,"database":"postgres"}
```

## 5. Put a TLS reverse proxy in front

### nginx

```nginx
server {
    listen 80;
    server_name bench.example.edu;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name bench.example.edu;

    ssl_certificate     /etc/letsencrypt/live/bench.example.edu/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/bench.example.edu/privkey.pem;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}
```

Obtain certificates with your normal ACME workflow, for example Certbot. After
changing nginx configuration:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

### Caddy

Caddy obtains and renews certificates automatically:

```caddyfile
bench.example.edu {
    reverse_proxy 127.0.0.1:3000
}
```

### Load balancer

Terminate TLS at the balancer, forward HTTP to the Node instances, and preserve
the original `Host` and `X-Forwarded-Proto` headers. Set `HOST=0.0.0.0` only when
the Node process must be reachable from another host, and restrict access with
firewall rules so only the proxy can connect.

## 6. First-run checklist

1. Open `https://bench.example.edu`.
2. Confirm `/api/health` returns `ok: true`.
3. Create the first instructor account with `INSTRUCTOR_SIGNUP_CODE`.
4. Create a class and note its join code.
5. Create an activity with a test case, assign it, and submit a student attempt
   from a second browser.
6. Confirm the instructor sees the submission, automated score, and any
   proctoring flags.

The application applies better-auth and application schema migrations
automatically on every startup. Still take a database backup before upgrading.

## Database backups

Use PostgreSQL's native tooling. Example daily custom-format backup:

```bash
install -d -m 0750 /var/backups/avrjs
pg_dump "$DATABASE_URL" --format=custom \
  --file="/var/backups/avrjs/avrjs-$(date +%F).dump"
```

Restore into an empty or maintenance database:

```bash
pg_restore --clean --if-exists --no-owner \
  --dbname="$DATABASE_URL" /var/backups/avrjs/avrjs-2026-01-01.dump
```

Schedule backups outside the application, copy them off the server, and test a
restore periodically. If you use embedded PGlite for a non-critical install,
stop the service before copying `PGLITE_DIR`; never copy a live PGlite directory.

## Upgrades

Back up the database, then:

```bash
cd /opt/avrjs

sudo -u avrjs git pull
sudo -u avrjs npm ci
sudo -u avrjs npm run build
sudo -u avrjs npm prune --omit=dev

sudo systemctl restart avrjs
```

After restart, check the health endpoint and the service logs. Schema changes are
applied at startup. Keep the previous release and a recent database backup so
you can roll back both the code and the schema if necessary.

When running multiple instances during a schema upgrade, start one upgraded
instance first and wait for migrations to finish before starting or restarting
the others. Older instances should not keep serving traffic while the schema is
changing.

For a zero-downtime setup, run two Node instances behind a load balancer, point
both at the same PostgreSQL database, and take one instance out of rotation while
upgrading it. Do not use embedded PGlite for this arrangement.

## Docker deployment

The included `docker-compose.yml` starts only PostgreSQL. You can run the Node
process on the host as described above, or build an application image.

Example `Dockerfile`:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY server.js ./
COPY server ./server
EXPOSE 3000
CMD ["node", "server.js"]
```

Example application service to add to `docker-compose.yml`:

```yaml
services:
  app:
    build: .
    restart: unless-stopped
    env_file:
      - .env
    environment:
      HOST: 0.0.0.0
      PORT: 3000
      DATABASE_URL: postgres://avrjs:avrjs@postgres:5432/avrjs
      BETTER_AUTH_URL: https://bench.example.edu
      APP_URL: https://bench.example.edu
    ports:
      - "127.0.0.1:3000:3000"
    depends_on:
      postgres:
        condition: service_healthy
```

Put a TLS reverse proxy in front of the published port. Do not publish
PostgreSQL's port publicly. Container restarts recreate the process, so keep
`BETTER_AUTH_SECRET` stable in `.env` or your secret manager.

## Windows Server

The same build works on Windows:

```powershell
npm ci
npm run build
npm prune --omit=dev
$env:DATABASE_URL = 'postgres://avrjs:password@db-host:5432/avrjs'
$env:BETTER_AUTH_SECRET = 'replace-with-a-long-random-secret'
$env:BETTER_AUTH_URL = 'https://bench.example.edu'
$env:APP_URL = 'https://bench.example.edu'
$env:INSTRUCTOR_SIGNUP_CODE = 'replace-with-a-long-instructor-code'
npm start
```

Run the process under a service manager such as NSSM or Windows Service
Wrapper, and terminate TLS with IIS ARR, nginx, or a load balancer. Set
environment variables at the machine or service level rather than in a shell
window used only for testing.

## Health, logs, and monitoring

- Health check: `GET /api/health` (public). It confirms that the Node process is
  responding; it does not perform a database round-trip.
- Application logs: `journalctl -u avrjs` or the container log driver.
- Watch for PostgreSQL pool errors, failed proctoring sweeps, and grading worker
  failures in the logs.
- Monitor CPU during submission windows. Grading uses worker threads with time
  and cycle limits, but many simultaneous submissions still consume CPU.
- `PG_POOL_MAX` is per Node process. Keep the total across all instances below
  the PostgreSQL connection limit.
- `PROCTOR_IDLE_SECONDS` controls the idle threshold used by the background
  sweep. Per-assignment idle settings still apply to the browser-side monitor.

## Security checklist

- Serve only over HTTPS; keep HTTP redirected to HTTPS.
- Set a strong, stable `BETTER_AUTH_SECRET`. Changing it invalidates sessions.
- Keep `INSTRUCTOR_SIGNUP_CODE` set and rotate it when needed.
- Use a strong PostgreSQL password and restrict database network access.
- Keep `/etc/avrjs/avrjs.env` readable only by root.
- Bind Node to `127.0.0.1` when a reverse proxy runs on the same host.
- Back up the database and test restores.
- Treat sketches as executable code. The interpreter's `system()` implementation
  uses JavaScript `eval`; only allow trusted users to submit or run sketches.
- Restrict instructor accounts to trusted staff. There is no separate
  administrator role or self-service password reset flow.

## Troubleshooting

**`dist/ exists but has no index.html` or a blank page**

Run `npm run build` as the service user and restart the service.

**Sign-in or sign-up returns 403 / "invalid origin"**

`BETTER_AUTH_URL` or `APP_URL` does not exactly match the browser origin. Use
the public scheme and host, for example `https://bench.example.edu`, with no
trailing slash.

**Cookies are not set behind the proxy**

Confirm the proxy preserves `Host`, sets `X-Forwarded-Proto`, and that the
public URL uses HTTPS. The auth base URL must match the public origin.

**Database connection refused or authentication failed**

Check `DATABASE_URL`, URL-encode the password, confirm PostgreSQL is listening,
and verify `pg_hba.conf`. If TLS is required, set `PGSSL=true`.

**Schema or migration errors at startup**

The database user needs ownership or schema-creation privileges. Create the
database with `OWNER avrjs` as shown above, or grant equivalent permissions.

**Embedded PGlite fails to start**

Another process may be using the same `PGLITE_DIR`. PGlite supports one writer;
use external PostgreSQL for multiple application instances.

**Submissions stay "In progress"**

Confirm the browser can reach `/api`, the activity was started through the
portal, and the system clock is correct. Check the service logs for failed
proctoring sweeps or submissions.
