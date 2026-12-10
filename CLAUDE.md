# CLAUDE.md — Youth Camp Platform (My Youth Camp)

Durable rules and pointers only. History lives in `git log`, `CHANGELOG.txt` (kept to 2026-07-31, plus the 7 Nov arch-round entries), `docs/`.
The full pre-trim file is `docs/archive/CLAUDE.full-2026-11-09.md` (also `CLAUDE.full-2026-10-02.md`).
Dates in docs are hand-written and drift: trust `git log` over a dated heading.

## What this is
Combined youth camp app: **Hub** (pre-camp: registrants, accommodation, blue card, payments) and **Portal**
(at-camp: twice-daily check-in, notes, notices, schedule, search, imports). Admin flips the whole app with
`POST /admin/mode` (`CampSettings.campMode`); other sessions pick it up on the next home navigation.
Prod: https://my-youth-camp.vercel.app. Stack: TS/Express + one-file SPA (`public/index.html`), Supabase Postgres.

## Deploy and safety rules (read first)
- GitHub `citipointe-youth/my-youth-camp`; **a push to `master` IS the prod deploy** (Vercel auto-deploys).
  Ship only with `bash scripts/ship.sh [--dry-run] <branch>` (clean tree, fast-forward of origin/master only,
  SW bump check, `npm test`, plain push). No force push (`protect-master` ruleset). Editing `ship.sh` needs Tom manually.
- Never run `newYear` / `reset` / Reset logs against prod without Tom. Since 2026-11-07 each needs an audit
  workbook export after the last wipe, even with `force`, and each nulls `lastExportedAt`. Reset logs deletes
  ~8,300 history rows: fresh export first. Admin UI sends `force` + `confirmWipe`; `newYear` needs a saved defaults snapshot.
- Verify with `npm run typecheck` + `npm test` + `npm run harness` (28 SPA harnesses, after SPA edits). Build lanes still do not start a
  dev server or drive a browser (flag CSS/layout for Tom to eyeball on a phone); only `node scripts/screenshot-run.js` drives a
  browser, on its own memory-mode instances (ports 4293/4294), never prod or the shared demo ports.
  A screenshot run also runs layout-lint (`scripts/layout-lint.js`, output `layout-lint.json` beside the shots); a layout fix is
  closed only by a passing lint plus the after shot. No need to poll Vercel after a push,
  but confirm `/sw.js` shows the new `CACHE` label before asking Tom to test on a device.
- Any SPA change: bump `CACHE` in `public/sw.js` (`camp-vNNN`; latest **camp-v163** = handover round, 10 Dec 2026 (status panel, roll-over guards, arrived people); previous camp-v162 = layout round 2, 7 Dec 2026; rollback: revert commit + new label).
  Find a label with `git log -S"camp-vNNN" -- public/sw.js`, not commit messages.
- Apply a migration to prod **before** pushing code that needs it; reconcile its history label to `'00NN'`.
  `supabase/migrations/` is truth: 0001-0037 in repo, **0036 is the latest applied**. `0037` (drops dead tables/columns) is NOT applied: apply it alone, only after its header's ship condition holds. Check `supabase_migrations.schema_migrations` for what is applied.
- Two deploy-only gotchas (not caught by tsc/vitest): `tsconfig` must emit CommonJS (`module: CommonJS`,
  `moduleResolution: Node`); `.gitignore` must keep `/data/` anchored (else `src/data/seed.ts` drops from git).
- Security rulings in force (do not re-raise): `docs/reference/auth-and-accounts.md`. Accepted limits: deleted or
  demoted accounts keep access up to 48 h; no sensitive-note alerts; no single-church notices.
- Sessions are stateless HMAC tokens (`SESSION_SECRET` required in prod), TTL **48 h** (`TOKEN_TTL_MS`, `auth.service.ts`).
  Logout is client-side only.

## Database and connections (prod)
- Supabase ref `nwfafrgojqkxylbppywo` (Sydney, Pro, Micro compute). App reads only `DATABASE_URL`: the **session pooler**
  (`aws-...pooler.supabase.com:5432`, user `postgres.<ref>`), never the IPv6-only direct host or `POSTGRES_URL*`.
  Re-verify it after any plan change or integration resync.
- Ceiling = Supavisor pool size / `client.ts` max (now 30 / 3 = ten Vercel instances). Change both together and redo the
  arithmetic. A plan upgrade buys no connections (`max_connections` scales with compute; Micro = 60). Set compute first, then pool size.
- `ALTER ROLE postgres SET statement_timeout='15s'` lives on the role, not in migrations: re-apply if the project is recreated,
  re-check after any resize (`select rolconfig from pg_roles where rolname='postgres'`). Runbook: `docs/SESSION-MODE-CUTOVER.md`.
- Burst load test of check-in (runbook step 8) is still owed before next camp (C9 added 3 statements per tap under a row lock).
- Cron `camp-push-tick` reads its bearer from Vault (`cron_secret`).

## Commands
`npm install`, `npm run dev` (port 4200, `PORT` overrides), `npm run typecheck`, `npm test`, `npm run harness`.
`PERSISTENCE=memory` (default, demo seed) | `json` (`DATA_DIR`) | `supabase` (prod, needs `DATABASE_URL`).
Other env vars: `CORS_ORIGINS`, `SESSION_SECRET`, `FIELD_ENCRYPTION_KEY` (+ `_ID`, `_PREV`, `_PREV_ID`; see `docs/archive/SECURITY-ACTIONS.md`), `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` (push), `CRON_SECRET`, `LOG_LEVEL`, `PORT`, `DATA_DIR`.

## Architecture
`api (Express) -> controllers -> services -> repositories (interfaces) -> core`
- `src/core/` pure types, entities, Zod schemas, errors. `src/repositories/` interfaces + in-memory + contract tests.
- `src/services/` all business logic and RBAC; Zod validation happens inside services.
- `src/api/` thin controllers -> declarative route table (`http/router.ts`); Express only under `src/api/http/` and `src/api/middleware/`.
- `src/container.ts` is the only file naming concrete repos: `supabaseRepos(sql)`, `memoryRepos()`, `buildServices(repos)`,
  `buildContainer()`, `buildMemoryContainer()` for tests. Controllers get services only (no raw repos). One dashboard cache,
  flushed by repo-write wrappers; `people.transition` is deliberately not wrapped.
- Strict TS (`noUncheckedIndexedAccess`), extensionless imports, an `index.ts` barrel per folder.
- **RBAC lives in `src/services/access-control.ts`** (permissions, `inScope`, `reach`, `isOversight`). Never scatter role checks.
  Truth table pinned in `access-policy.a1.test.ts`; a snapshot change is an access change. `role-floor.test.ts` guards route floors.
- Settings writers use `patchSingleton` (column-scoped); `saveSingleton` is seed-only. Stamps go through `SettingsService`.

## Roles (summary; detail in `docs/reference/auth-and-accounts.md`)
`church` (own church; no person delete, no first-aid records, never sensitive notes) · `zoneLeader` (zone-scoped) ·
`director` (camp-wide, import) · `admin` (everything; the original admin from `findOriginalAdmin` cannot be deleted,
deactivated or demoted) · `firstAid` (attendance + first-aid notes only, money fields null) · `prayer` (prayer notes,
`note:read:student`; no parent phone/guardian/mobile, money null). firstAid and prayer keep reach to a student cancelled
after arrival (T-2). `attendance:write` is separate from `checkin:write`. Admin-set passwords force a change on first login.

## Presence model (critical invariant)
- `atCamp` (physically on site) and `lifecycle` (`registered > arrived > checked_out > departed | cancelled`) are orthogonal.
- All presence decisions are in the pure `src/services/presence.ts` `transition(person, intent, ctx)`; writes go only through
  `IPersonRepository.transition` / `transitionMany` / `clearPresence` (row-locked on Supabase). A plain `save` never writes presence or history.
- The `checkIn` intent only appends to `checkInHistory`, never touches `atCamp`/`lifecycle`, is idempotent per (session, person, type),
  and **must never gain a refusal** (the offline queue drops a tap on any 4xx; 5xx/timeout stays queued).
- "Checked in" is **last-entry-wins** (`src/services/session-roster.ts`); keep the upsert before `appendHistories`.
- Check-in sessions derive from `checkInDays`: two per day (`${day}~am` / `~pm`), first day PM only, last day AM only.

## SPA rules
- One file, `public/index.html`; tokens are CSS variables in `:root` (no hardcoded hex for them); font Plus Jakarta Sans.
- The SPA talks the real API: bare JSON results, errors are HTTP status + `{code,message}`; `/campers` is a bare array.
- Previews (`PREVIEW_MODE`, `ACCOUNT_PREVIEW`) are client-only; `api()` blocks every non-GET while either is on. Session start/teardown is
  `enterShell(kind)` / `leave(reason)` / `_queueStep(kind)`; entering a preview parks the check-in queue.
- Efficiency rules: `/registrants` fetched once in `RENDER.home`; pulse does not fetch `/campers`; `/notifications` fetched once on at-camp home.
- Accommodation: pure logic in `src/services/accommodation-allocation.ts`; rooms are single-gender; lock = `CampSettings.accommodationLocked`.

## Where things live
- `docs/reference/` — read the matching file before editing an area: accommodation, at-camp-screens, auth-and-accounts,
  budget-money, imports, infrastructure-and-safety, notifications-push, spa-platform-lessons.
- `docs/PLANNED-IMPROVEMENTS.md` backlog and rulings (declined items: do not build without asking). `docs/archive/PROGRAM-LOG.md`, `docs/archive/CODE-QUALITY-LOG.md`.
- `debug.md` symptom router (grep symbol names; line numbers drift). `docs/archive/` is historical.
- Round records outside the repo: `C:\Users\ThomasPC\src\camp-arch-2026-11-07\` (REPORT.md, STATUS.md, RULINGS.md).
- Handover round 10 Dec: spec `docs/superpowers/specs/2026-12-10-handover-build.md`, plan `docs/superpowers/plans/2026-12-10-handover-build.md` (`camp-v163`; console reads its dates from the app, so the console release and its "Update the camp schedule" press follow the camp ship).
- Round spec 6 Dec: `docs/superpowers/specs/2026-12-06-camp-round-spec.md` (Ship B `camp-v160`, migrations 0034-0036; layout rounds `camp-v161`, `camp-v162`).
- Shipped 7 Nov 2026 arch round: Phase A `camp-v151` (6e44f59), B `camp-v152` (faf06d1), C1-C16 `camp-v153` to `v157`, final patch `camp-v158` (be3e29c);
  1737 tests. QA round `camp-v146` to `v148`; security batch `camp-v149`; Undo cancel `camp-v150`.
- Demo seed logins (`victory`, `yellowzone`, `director`, `admin`; password `demo1234`) exist only in `PERSISTENCE=memory`.
