# Kessef — Build & Deploy (Git + Cloudflare)

Commands are run from the **repo root** unless noted. All of them are copy-paste ready.

## 0. Prerequisites

```bash
node -v            # >= 22.12 required (Vite 8 / Vitest 4 / Wrangler 4 engines; see .nvmrc "22")
corepack enable    # provides pnpm via the packageManager field (optional)
pnpm -v            # 9.x
pnpm exec wrangler --version
pnpm exec wrangler login        # OR: export CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=...
```

## 0bis. Your Cloudflare resources (already created — 21 Dec 2026)

| Resource | Value | Where it's configured |
|---|---|---|
| D1 database | `kessef` · id `055a30b3-dec7-4490-9f70-6c9f4d4a48bd` | `apps/api/wrangler.toml` → `CONTROL_DB` **and** `TENANT_DB_001` (single-DB quickstart) |
| R2 bucket | `kessef` (Western Europe) | `wrangler.toml` → `FILES_BUCKET` (`bucket_name = "kessef"`) |
| Account ID | `99bee5e49f17b463a11027813ef71b80` | `wrangler.toml` → `account_id` |

> 🔐 **Security:** API tokens / R2 S3 keys are **never** stored in this repo (see
> `.dev.vars.example`). If a token was ever pasted into a chat/ticket, treat it as
> compromised: revoke it, create a new least-privilege token (Workers + D1 + R2 +
> KV + Queues **Edit**), and supply it via `wrangler login`, local env vars, or
> GitHub Secrets. The Worker accesses R2/D1 only through bindings — no S3 keys needed.
> Also: don't expose the bucket through its public `*.r2.dev` URL for private
> files — Kessef serves files through the Worker (signed by session), keep public access off.

### Run the full SQL on D1 — two ways

**A) Dashboard (no CLI):**
1. Cloudflare dashboard → **Storage & Databases → D1** → database **`kessef`**
2. **Console** tab → open `sql/kessef-full-setup.sql`, copy **all** of it, paste, **Execute**
3. That creates: control tables + tenant ledger tables + balance triggers +
   bank-reconciliation tables, and seeds **116 CGNC accounts**, 6 journals,
   fiscal year 2026, and a sample bank account. Idempotent — safe to re-run.

**B) Wrangler:**
```bash
cd apps/api
pnpm exec wrangler d1 execute kessef --remote --file=../../sql/kessef-full-setup.sql
# check:
pnpm exec wrangler d1 execute kessef --remote --command="SELECT COUNT(*) AS accounts FROM accounts;"
```

> Single-DB note: control + tenant tables share this one D1 for the quickstart
> (table names don't collide). To split per-company later, follow §5 — each
> tenant gets its own D1 with only the tenant section of the script.

## 0ter. Cloudflare Dashboard setup (the "Set up your application" screens)

Cloudflare Git integration creates **two separate projects** from this one repo:

### A) API — a *Worker* project (your screenshot)

| Field | Value |
|---|---|
| Project name | `kessef-api` ← rename (not `kessef-web`; must match `name` in `apps/api/wrangler.toml`) |
| **Root directory** (Advanced settings) | `apps/api` ← **critical**: without it, `wrangler deploy` runs at the repo root, finds no `wrangler.toml`, and fails |
| Build command | *(leave empty — Wrangler bundles the TypeScript itself)* |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler deploy` (or leave the default; preview builds are off-screen in most setups) |
| Enable Preview builds | **OFF for now** — preview Workers would share the production D1/R2 bindings |

**Env vars (Advanced settings → Variables):**

| Name | Value | Type |
|---|---|---|
| `NODE_VERSION` | `22` | build/runtime variable |
| `ALLOWED_ORIGINS` | `https://kessef-web.pages.dev,https://kessef.ma,http://localhost:5173` | runtime variable (replace with your real Pages domain after §B) |

No `CLOUDFLARE_API_TOKEN` is needed here — the Git integration authenticates
itself. Tokens/secrets are only for **GitHub Actions** (`deploy.yml`):
Repo → Settings → Secrets and variables → Actions → `CLOUDFLARE_API_TOKEN`
(your **rotated** token) + `CLOUDFLARE_ACCOUNT_ID`.

**Before clicking Deploy:** the KV namespace and Queues must exist and the KV
id must be pasted into `wrangler.toml` (dashboard will fail validation on the
`REPLACE_WITH_*` placeholder):
```bash
cd apps/api
pnpm exec wrangler kv namespace create TENANT_CACHE   # paste ID into wrangler.toml
pnpm exec wrangler queues create kessef-edi-jobs
pnpm exec wrangler queues create kessef-import-jobs
pnpm exec wrangler queues create kessef-edi-jobs-dlq
pnpm exec wrangler queues create kessef-import-jobs-dlq
```

### B) Web — a *Pages* project (separate!)

Workers & Pages → **Create → Pages → Import repository** (not "Workers"):

| Field | Value |
|---|---|
| Project name | `kessef-web` |
| Production branch | `main` |
| Root directory | *(empty = repo root)* ← do **not** set `apps/web`: workspace packages live outside it |
| Build command | `pnpm install --frozen-lockfile && pnpm --filter @kessef/web build` |
| Build output directory | `apps/web/dist` |

**Env vars (Pages → Settings → Environment variables):**

| Name | Value |
|---|---|
| `NODE_VERSION` | `22` |
| `VITE_API_URL` | `https://kessef-api.<your-subdomain>.workers.dev` — copy the exact Worker URL after §A deploys, save, redeploy Pages |

### C) D1 Console: fixing "No SQL statements detected"

Pasting the whole 424-line file at once (and its old `PRAGMA` lines) makes the
Console parser bail out. Fixed in this repo — `PRAGMA` removed from all SQL.
Use **either**:

- **Recommended (one command, handles the whole file):**
  ```bash
  cd apps/api
  pnpm exec wrangler d1 execute kessef --remote --file=../../sql/kessef-full-setup.sql
  ```
- **Console:** open `sql/console/` and paste **one file at a time**, Execute, then the next:
  `01-control.sql` → `02-tenant-ledger.sql` → `03-triggers.sql` → `04-bank.sql` → `05-seed.sql` → `06-verify.sql`
  (06 should show `accounts = 116`, `journals = 6`.)
  If `03-triggers.sql` is still split incorrectly by the Console, run each
  `CREATE TRIGGER … END;` block separately — same content.

Deploy order: **KV+Queues → SQL (§C) → Worker (§A) → Pages (§B) → set
`ALLOWED_ORIGINS` + `VITE_API_URL` → smoke test both URLs.**

## 1. Install, test, build (local sanity)

```bash
pnpm install
pnpm test                                   # 34 tests: ledger, CGNC, EDI, import, reconciliation
pnpm turbo typecheck                        # strict TS for every package/app
pnpm --filter @kessef/web build             # -> apps/web/dist
pnpm --filter @kessef/api build             # tsc --noEmit
```

## 2. Git (the ZIP is already git-ready)

```bash
git init -b main
git add .
git status                                  # node_modules/ and dist/ are ignored via .gitignore
git commit -m "Kessef: Moroccan CGNC accounting SaaS (D1 per tenant, SIMPL EDI, bank reco, Excel import)"
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

GitHub Actions (`.github/workflows/`) will then run CI on PRs and, on merge to
`main`, tests + D1 migrations + Worker deploy. Add repo secrets:
`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

## 3. Create Cloudflare resources (once)

```bash
cd apps/api   # wrangler picks up wrangler.toml (bindings/migrations dirs)

# D1 — control plane
pnpm exec wrangler d1 create kessef-control

# KV — tenant routing cache
pnpm exec wrangler kv namespace create TENANT_CACHE

# R2 — invoices, PDFs, SIMPL XML, import CSVs/reports
pnpm exec wrangler r2 bucket create kessef-files

# Queues — EDI + bulk import (+ dead-letter queues)
pnpm exec wrangler queues create kessef-edi-jobs
pnpm exec wrangler queues create kessef-edi-jobs-dlq
pnpm exec wrangler queues create kessef-import-jobs
pnpm exec wrangler queues create kessef-import-jobs-dlq
```

Copy every returned ID into `apps/api/wrangler.toml`
(`REPLACE_WITH_*` placeholders). **One D1 per company** — created later by
step 5, each new tenant adds a `[[d1_databases]]` block with binding
`TENANT_DB_00x` and you redeploy the API.

## 4. D1 / SQL commands

Migrations live in `packages/db/migrations/{control,tenant}/` and are wired
via `migrations_dir` in `wrangler.toml`, so you only name the database:

```bash
cd apps/api

# --- apply migrations (tracked, idempotent) ---
pnpm exec wrangler d1 migrations apply kessef-control --local     # local sandbox DB
pnpm exec wrangler d1 migrations apply kessef-control --remote    # production

# a tenant DB (after `wrangler d1 create`, §5 does this automatically)
pnpm exec wrangler d1 migrations apply kessef-tenant-atlas-negoce --local
pnpm exec wrangler d1 migrations apply kessef-tenant-atlas-negoce --remote

# --- run one SQL file directly (seed / one-off fix; NOT tracked as migration) ---
pnpm exec wrangler d1 execute kessef-control --remote \
  --file=../../packages/db/migrations/control/0001_import_jobs.sql
pnpm exec wrangler d1 execute kessef-tenant-atlas-negoce --remote \
  --file=../../packages/db/migrations/tenant/0002_bank_reconciliation.sql

# --- run an ad-hoc query ---
pnpm exec wrangler d1 execute kessef-control --remote \
  --command="SELECT slug, legal_name, d1_binding_name FROM organizations;"
pnpm exec wrangler d1 execute kessef-tenant-atlas-negoce --local \
  --command="SELECT code, label_fr FROM accounts LIMIT 5;"

# --- inspect / backup ---
pnpm exec wrangler d1 list
pnpm exec wrangler d1 info kessef-control --remote
pnpm exec wrangler d1 export kessef-tenant-atlas-negoce --remote --output=backup-atlas.sql
```

> ⚠ `--local` writes to `.wrangler/state` on your machine; `--remote` hits the
> real Cloudflare account. Migrations are preferred over raw `--file` because
> Wrangler tracks which ones already ran.

## 5. Onboard a company (tenant) end-to-end

```bash
cd ../..   # repo root
npx tsx scripts/provision-tenant-d1.ts \
  --slug atlas-negoce --name "Atlas Négoce SARL" \
  --ice 001234567890123 --if 1234567 --rc 45231 --rc-city Tanger \
  --binding TENANT_DB_001 --owner-user-id <uuid-of-owner> \
  --year 2026
# -> creates the D1, applies tenant migrations, seeds CGNC + journals + FY2026,
#    registers org + owner in CONTROL_DB, prints the [[d1_databases]] block.
```

Paste the printed block into `apps/api/wrangler.toml`, then redeploy the API (§6).

Apply future tenant migrations to **all** tenants at once:

```bash
npx tsx scripts/migrate-tenants.ts            # remote (default)
npx tsx scripts/migrate-tenants.ts --local    # local state
```

## 6. Deploy the API (Cloudflare Workers)

```bash
pnpm --filter @kessef/api dev                 # local: wrangler dev, D1/R2/KV/Queues emulated, :8787
pnpm --filter @kessef/api deploy              # production: wrangler deploy
# staging:  cd apps/api && pnpm exec wrangler deploy --env staging
pnpm exec wrangler tail --config apps/api/wrangler.toml   # live logs
```

After the first web deploy (§7), set the real web origin in `wrangler.toml`
`ALLOWED_ORIGINS` (comma-separated) and redeploy the API.

## 7. Deploy the Web (Cloudflare Pages)

```bash
pnpm --filter @kessef/web build               # vite build -> apps/web/dist
pnpm exec wrangler pages deploy apps/web/dist --project-name kessef-web
```

First time only: `pnpm exec wrangler pages project create kessef-web`
(or just run the deploy command — Wrangler offers to create it).

| Pages setting | Value |
|---|---|
| Build command | `pnpm --filter @kessef/web build` |
| Build output directory | `apps/web/dist` |
| Root directory | *(repo root)* |
| Env var (if API on another origin) | `VITE_API_URL=https://kessef-api.<account>.workers.dev` |

In local dev, Vite proxies `/api` → `http://127.0.0.1:8787` automatically
(see `apps/web/vite.config.ts`), so no CORS/env setup is needed locally.

## 8. Full production order (first deploy checklist)

```bash
pnpm install && pnpm test
# 1. create resources (§3) + fill IDs in apps/api/wrangler.toml
# 2. control DB migrations (remote)
cd apps/api && pnpm exec wrangler d1 migrations apply kessef-control --remote && cd ../..
# 3. provision first tenant (§5) + paste binding block into wrangler.toml
# 4. deploy API            -> pnpm --filter @kessef/api deploy
# 5. build + deploy web    -> §7, note the Pages URL
# 6. set ALLOWED_ORIGINS=https://<pages-url>,https://kessef.ma in wrangler.toml vars
# 7. redeploy API          -> pnpm --filter @kessef/api deploy
# 8. smoke test: register a user -> create tenant via provision script -> log in -> post an entry
```

Subsequent releases: `git pull` → `pnpm install` → `pnpm test` →
`npx tsx scripts/migrate-tenants.ts` (+ control migration from §4) →
`pnpm --filter @kessef/api deploy` → `pnpm --filter @kessef/web build` + Pages deploy.

## 9. Module map (what runs where)

| Module | Web page | API routes | Async |
|---|---|---|---|
| Journal (keyboard-first) | Journal | `POST /api/ledger/entries[/:id/post|reverse]` | — |
| Balance / Grand Livre / Journal Général | Balance, Grand Livre | `GET /api/ledger/reports/*` | — |
| **Bank reconciliation** | **Banque** | `GET/POST /api/ledger/bank/accounts[…/lines]`, `…/reconciliation/{summary,suggestions,auto-match,match,:id/unmatch}` | — (sync, D1 batch) |
| **Bulk Excel/CSV import** | **Import Excel** | `POST/GET /api/ledger/imports[/:id/report]` | **Queue `kessef-import-jobs`** → R2 → draft entries |
| SIMPL-IS / SIMPL-TVA EDI | Exports EDI | `POST /api/ledger/edi/*` | **Queue `kessef-edi-jobs`** → XML in R2 |

## 10. Troubleshooting

- `TENANT_BINDING_MISSING` → the tenant's `[[d1_databases]]` block is not in
  `wrangler.toml` (or you didn't redeploy the API after adding it).
- `ORG_ACCESS_DENIED` → `X-Kessef-Org-Id` doesn't match a membership row.
- Migrations "no migrations to apply" on a fresh DB → you used `--local`
  against remote state (or vice versa); check the flag.
- Queue consumer errors → `pnpm exec wrangler queues list`, then check the
  DLQ (`kessef-*-jobs-dlq`) and `edi_jobs` / `import_jobs` tables for messages.
