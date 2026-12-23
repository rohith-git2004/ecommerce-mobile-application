# EuroCloud Mobile API (NestJS + SQL Server)

You build on your laptop. The server only receives a small **dist zip**.
The server settings (database, port) live in a **`.env` file next to dist, never inside it**, so an update never changes them.

```
LAPTOP (project folder)                 AWS  C:\mobile-backend
  src\                                    dist\            <- replaced on every update
  .env       (laptop database)            .env             <- server database + port (stays)
  npm run release  ──► release\*.zip ──►  node_modules\    <- installed once
                         (Slack)          logs\  .cache\  backup\  incoming\
                                          update-dist.bat  rollback.bat  setup-server.bat
```

---

## A. Every update (daily work)

**On your laptop**
1. Change code in `src`. Test with `npm run start:dev` (uses the laptop `.env`).
2. Run `npm run release`
   → builds `dist` and makes `release\mobile-api-dist-YYYYMMDD-HHMM.zip`
   (contains only `dist`, `package.json`, `package-lock.json` — no `.env`, no logs).
3. Send that zip to yourself on Slack.

**On the AWS server**
4. Download the zip from Slack into `C:\mobile-backend\incoming\`
5. Right-click `update-dist.bat` → **Run as administrator**

The script does exactly your manual steps, safely: unpack → stop service → save the old dist in `backup\` →
put the new dist → `npm install` only if `package.json` changed → start service → health check.
It prints the version and build time that are now live. The same info is at `/api/health`.

If the new version does not start: run `rollback.bat` (brings back the previous dist).
The last 5 old dist folders are kept in `backup\`.

---

## B. First time on the server

Your server already has `C:\mobile-backend` with the service `mobile-api`, so this is only a one-time switch:

1. Copy these files from `server-kit\` into `C:\mobile-backend`:
   `update-dist.bat`, `rollback.bat`, `setup-server.bat`, `healthcheck.js`, `make-env.js`
2. Create the folder `C:\mobile-backend\incoming` and put the release zip in it.
3. Run `update-dist.bat` as administrator. (First run installs the packages once — the server needs internet for that.)
4. Run `setup-server.bat` once as administrator. It keeps your `.env`; it only refreshes the service settings
   (log rotation, restart delay).
5. Now you may delete the old `src`, `setup-aws.bat`, `README-AWS.txt`. **Never delete** `.env`, `node_modules`, `.cache`.

On a brand-new server instead: install Node.js 20 LTS and NSSM (`C:\nssm\win64\nssm.exe`), create the folder,
copy `server-kit\*` there, extract the release zip there (you must see `dist`), run `setup-server.bat`.
It asks the database values and creates `.env`.

---

## C. Config file `.env`

Laptop: copy `.env.example` to `.env`. Server: `C:\mobile-backend\.env` (made by `setup-server.bat`, edit with Notepad).
After editing on the server: `C:\nssm\win64\nssm.exe restart mobile-api`

| Key | Meaning | AWS value |
|---|---|---|
| `NODE_ENV` | `production` turns on strict checks | `production` |
| `PORT` | API port (nginx forwards here) | `3000` |
| `HOST` | `127.0.0.1` = only nginx on the same server can reach it | `127.0.0.1` (or leave empty) |
| `CORS_ORIGINS` | allowed websites, comma separated, empty = all | empty |
| `DB_SERVER`, `DB_PORT`, `DB_NAME` | SQL Server | `localhost`, `1433`, `FAGEuroCloud` |
| `DB_USER`, `DB_PASSWORD` | SQL login (keep the quotes) | a read-only login |
| `JWT_SECRET` | 32+ random characters | made automatically |
| `AUTH_MODE` | `auto`, `plain`, `sha256`, `bcrypt` | `auto` |
| `SHOW_DB_ERRORS` | `true` sends real SQL errors to the app (testing only) | `false` |

If the config is wrong the API stops at once and `logs\err.log` says which key is missing
(before, it only showed `Login failed for user ''` and kept restarting).

---

## D. Nginx (not changed)

The files in `server-kit\nginx\` are your original ones for `fmob.api.euroclouderp.com`
(HTTP stage on port 8081, HTTPS stage after the certificate). The steps are the same as before:
copy to `conf\mobile-api.conf`, add the `include` line, `nginx.exe -t`, `nginx.exe -s reload`.
Test: `http://fmob.api.euroclouderp.com:8081/api/health`

---

## E. Useful checks

| What | How |
|---|---|
| Which version is live | open `/api/health` → `version`, `builtAt` |
| Logs | `C:\mobile-backend\logs\out.log` and `err.log` |
| Data loaded | `out.log` shows `Data 'transactions' loaded` |
| Stop / start / restart | `net stop mobile-api` / `net start mobile-api` / `nssm restart mobile-api` |
| App says "Preparing data" | normal for the first minute after a start; the app retries by itself |

## F. Adding a new feature (a new folder)

To add a new functionality, make a new folder under `src` (e.g. `src/reports`) with its own controller/service
files, the same way `src/data` and `src/auth` are built. Then register it in **`src/app.module.ts`**:
add the import line and list your new controller(s)/service(s) in `controllers`/`providers`. That is the only
file that needs to know about it. Nothing in `scripts/`, `server-kit/` or the `.bat` files changes — they
always just build and ship whatever is in `src`, whatever folders it has.

```ts
// src/app.module.ts
import { ReportsController } from './reports/reports.controller';
import { ReportsService } from './reports/reports.service';

@Module({
  ...
  controllers: [AuthController, DataController, HealthController, ReportsController],
  providers: [DbService, CubeService, TableService, DashboardService, JwtGuard, ReportsService],
})
```

Then `npm run start:dev` to test, and `npm run release` (or `release:customer`, see below) as usual - the
new folder's code goes into `dist` automatically, no extra step.

## G. Giving the backend to a customer (code hidden)

A normal `npm run build`/`release` makes a `dist` with one readable `.js` file per source file - a customer
opening `dist` can read and edit your logic, which is exactly how things break.

Use **`npm run build:customer`** instead when the dist is going to leave your hands. It compiles the same
code, then bundles your own `src` into **one file**, `dist/main.js`, with short meaningless names and no
comments, instead of real source files. There is nothing to open and "fix" by hand.

```
npm run release             ->  normal readable build, then zip  (your own AWS server)
npm run release:customer    ->  hidden single-file build, then zip  (anything leaving your hands)
```

Use **`npm run release:customer`** as ONE command for a customer build - it builds the hidden
version and zips it in the right order automatically. Don't run `build:customer` and plain `release`
as two separate commands: plain `release` always does a normal, readable build first (that's what
it's for, for your own server), so run after `build:customer` it would silently overwrite the hidden
dist with the readable one before zipping it - `release:customer` is the one that can't do that.
Everything else - `.env`, `update-dist.bat`, `setup-server.bat`, `node_modules` - is exactly the same
either way; only how `dist` looks changes. `node_modules` (open-source packages like NestJS, mssql) is
never hidden - there is no reason to, and hiding it is not possible for a customer who will run
`npm install` themselves.

Note: `npm run build:customer` needs `webpack`, `webpack-node-externals` and `terser-webpack-plugin`
(already in `devDependencies` - `npm install` on your laptop gets them, nothing extra to do).

## H. Git

`.gitignore` already leaves out `node_modules`, `dist`, `release`, `.env`, `logs`, `.cache`.
Commit `package-lock.json` (it is created the first time you run `npm install`).

## I. Project map

```
src/main.ts              start (checks config, port, CORS)
src/config/load-env.ts   loads .env from the app folder (not from dist), config check
src/health/              GET /api/health (no login)
src/auth/                POST /api/auth/login, GET /api/auth/me
src/data/                dashboard, summary, aggregate, rows, values (in-memory cube + SQL)
src/tables/              one file per ERP table - add a table = new file + one line in index.ts
scripts/make-release.js  makes the zip for the server
server-kit/              files that live on the server (copied once)
```
