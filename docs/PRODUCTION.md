# Production setup with PM2

Use **Node.js 22.12+ (22.x)** and **npm 10+**. Run the following commands from
the project root as the same deployment user. Examples assume the project is at
`/srv/didban/app`; replace this path and `didban.example.com` as needed.

## 1. Set environment files

Create **`apps/api/.env`**:

```dotenv
NODE_ENV=production
PORT=3001
WEB_ORIGIN=https://didban.example.com
DATABASE_URL=file:/srv/didban/data/production.db
BALE_BOT_TOKEN=
BALE_CHAT_ID=
```

- `WEB_ORIGIN`: public website address, without a trailing slash.
- `DATABASE_URL`: absolute database path. Keep this file outside the application
  folder so it survives updates. Its directory must be writable by the deployment user.
- Set both Bale values to enable notifications; otherwise leave them empty.

Create **`apps/web/.env.production`**:

```dotenv
API_URL=http://127.0.0.1:3001/api
```

Do not leave development overrides in `apps/web/.env.local` or
`.env.production.local`. Keep existing production env files when updating.

```bash
chmod 600 apps/api/.env apps/web/.env.production
mkdir -p /srv/didban/data
```

## 2. Install and build

```bash
cd /srv/didban/app
nvm install
nvm use
npm install -g pm2
npm ci --include=dev
npm run db:generate
npm run build
```

If Node 22 is installed without nvm, skip the two nvm commands. Use Node 22 for
installation, builds, and PM2; do not copy `node_modules` from another machine.

Initialize the database file and apply migrations:

```bash
node --env-file=apps/api/.env <<'NODE'
const Database = require('better-sqlite3');
const { resolveDatabaseUrl } = require('./apps/api/dist/config/database');
new Database(resolveDatabaseUrl(process.env.DATABASE_URL).slice(5)).close();
NODE
npm run db:deploy
```

**First installation only:** before running the seed, replace the development
usernames/passwords in **`apps/api/prisma/seed.ts`** with the client's chosen login
credentials. Keep those credentials private; do not commit or redistribute the
edited seed. Then run:

```bash
npm run db:seed
```

Seeding preserves existing accounts/passwords. It does not reset passwords.
Do not run it with the development credentials in production.

## 3. Start with PM2

Create **`ecosystem.config.js`** in the project root:

```javascript
module.exports = {
  apps: [
    {
      name: 'didban-api',
      cwd: `${__dirname}/apps/api`,
      script: 'dist/main.js',
      interpreter: process.execPath,
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
    },
    {
      name: 'didban-web',
      cwd: `${__dirname}/apps/web`,
      script: `${__dirname}/node_modules/next/dist/bin/next`,
      args: 'start --hostname 127.0.0.1 --port 3000',
      interpreter: process.execPath,
      instances: 1,
      exec_mode: 'fork',
      env: { NODE_ENV: 'production' },
    },
  ],
};
```

```bash
pm2 start ecosystem.config.js
pm2 status
pm2 save
pm2 startup
```

Run the administrator command printed by `pm2 startup` to enable startup after
server reboot. Run PM2 as the same deployment user each time. Keep the API at
**one instance** to avoid duplicate scheduled observations.

## 4. Main addresses

Configure your hosting/reverse proxy to serve **HTTPS** on your public domain
and forward requests to `127.0.0.1:3000`. Preserve the public Host header, allow
at least 180 seconds for request timeouts, and keep port 3001 private.
Production login requires HTTPS.

| Page / check | Address |
| --- | --- |
| Website | `https://didban.example.com` |
| Login | `https://didban.example.com/login` |
| Dashboard | `https://didban.example.com/dashboard` |
| Observation history | `https://didban.example.com/dashboard/observations` |
| Local health check | `http://127.0.0.1:3001/api/health` |

```bash
curl --fail http://127.0.0.1:3001/api/health
```

Expected response:

```json
{"status":"ok","service":"didban-api"}
```

## 5. Logs and updates

```bash
pm2 logs didban-api --lines 100
pm2 logs didban-web --lines 100
```

For an update, first take a verified database backup. Stop the apps, replace the
source while preserving env files, the PM2 config, and the database, then run:

```bash
pm2 stop didban-api didban-web
# Install the new source here, then continue from the project root.
nvm use
npm ci --include=dev
npm run db:generate
npm run build
npm run db:deploy
pm2 restart ecosystem.config.js --update-env
pm2 save
```

Do not delete the database or run `prisma migrate reset`. After changing env
files, restart the apps. Rebuild before restarting if application code changes.

PM2 reference: [process configuration](https://pm2.keymetrics.io/docs/usage/application-declaration/)
and [startup after reboot](https://pm2.keymetrics.io/docs/usage/startup/).
DIDBAN_ADMIN_USERNAME