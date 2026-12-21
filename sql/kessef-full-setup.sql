-- =====================================================================
-- KESSEF — FULL D1 SETUP SCRIPT (single database quickstart)
-- =====================================================================
-- How to run:
--   Option A (Cloudflare dashboard): D1 > kessef > Console > paste this
--     whole file > Execute.
--   Option B (Wrangler): from apps/api/
--     pnpm exec wrangler d1 execute kessef --remote --file=../../sql/kessef-full-setup.sql
--
-- This ONE database hosts BOTH planes for a single-company start:
--   control plane : users, organizations, memberships, sessions, edi_jobs, import_jobs
--   tenant plane  : fiscal_years, journals, accounts, tiers, journal_entries,
--                   entry_lines, bank_accounts, bank_statement_lines
-- Table names do not collide, so sharing one D1 works. For multi-tenant
-- production later, give each company its own D1 (see DEPLOY.md §5) —
-- the tenant section below is exactly what each tenant DB needs.
--
-- Idempotent: CREATE TABLE/INDEX/TRIGGER IF NOT EXISTS + INSERT OR IGNORE.
-- Safe to re-run. Money is INTEGER centimes everywhere.
-- =====================================================================


-- =====================================================================
-- 1) CONTROL PLANE — users / orgs / sessions / EDI + import jobs
-- =====================================================================

-- Kessef control plane (kessef-control D1): users, orgs, sessions, EDI jobs.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'fr' CHECK (locale IN ('fr','ar','en')),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  legal_name TEXT NOT NULL,
  legal_form TEXT NOT NULL CHECK (legal_form IN ('SARL','SARL_AU','SA','SNC','AUTO_ENTREPRENEUR','OTHER')),
  ice TEXT NOT NULL,
  identifiant_fiscal TEXT NOT NULL,
  rc_number TEXT,
  rc_city TEXT,
  taxe_professionnelle TEXT,
  cnss_number TEXT,
  d1_database_id TEXT NOT NULL UNIQUE,
  d1_binding_name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'starter' CHECK (plan IN ('starter','pro','fiduciaire')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','archived')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orgs_ice ON organizations(ice);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','accountant','fiduciaire','viewer')),
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_membership_user_org ON memberships(user_id, org_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_org_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS edi_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('SIMPL_IS','SIMPL_TVA','BALANCE_PDF')),
  period_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','processing','done','failed')),
  r2_object_key TEXT,
  error_message TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_edi_jobs_org ON edi_jobs(org_id, created_at);


-- Kessef control plane: bulk Excel/CSV import jobs via Cloudflare Queues.

CREATE TABLE IF NOT EXISTS import_jobs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'EXCEL_JOURNAL' CHECK (kind IN ('EXCEL_JOURNAL','CSV_JOURNAL')),
  fiscal_year INTEGER NOT NULL,
  default_journal_code TEXT,
  r2_object_key TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued','processing','done','failed')),
  row_count INTEGER,
  group_count INTEGER,
  created_group_count INTEGER,
  error_count INTEGER,
  error_message TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_import_jobs_org ON import_jobs(org_id, created_at);


-- =====================================================================
-- 2) TENANT LEDGER — fiscal years / journals / CGNC accounts / tiers / entries
-- =====================================================================

-- Kessef tenant ledger (one D1 per company). Money = INTEGER centimes.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS fiscal_years (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closing','closed')),
  closed_at INTEGER
);

CREATE TABLE IF NOT EXISTS journals (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('purchase','sales','bank','cash','misc','opening')),
  default_account_code TEXT,
  next_piece_seq INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS accounts (
  code TEXT PRIMARY KEY,
  label_fr TEXT NOT NULL,
  label_ar TEXT,
  cgnc_class INTEGER NOT NULL CHECK (cgnc_class BETWEEN 1 AND 9),
  normal_side TEXT NOT NULL CHECK (normal_side IN ('debit','credit')),
  allow_direct_posting INTEGER NOT NULL DEFAULT 1,
  is_reconcilable INTEGER NOT NULL DEFAULT 0,
  vat_rate_bp INTEGER
);
CREATE INDEX IF NOT EXISTS idx_accounts_class ON accounts(cgnc_class);

CREATE TABLE IF NOT EXISTS tiers (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('client','supplier','both')),
  name TEXT NOT NULL,
  ice TEXT,
  identifiant_fiscal TEXT,
  account_code TEXT NOT NULL REFERENCES accounts(code),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tiers_ice ON tiers(ice);

CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  fiscal_year_id TEXT NOT NULL REFERENCES fiscal_years(id),
  journal_id TEXT NOT NULL REFERENCES journals(id),
  piece_number TEXT NOT NULL,
  entry_date TEXT NOT NULL,
  reference TEXT,
  attachment_r2_key TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted')),
  posted_at INTEGER,
  posted_by_user_id TEXT,
  audit_hash TEXT,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_journal_piece ON journal_entries(fiscal_year_id, journal_id, piece_number);
CREATE INDEX IF NOT EXISTS idx_entries_date ON journal_entries(entry_date);
CREATE INDEX IF NOT EXISTS idx_entries_status ON journal_entries(status);

CREATE TABLE IF NOT EXISTS entry_lines (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  line_order INTEGER NOT NULL,
  account_code TEXT NOT NULL REFERENCES accounts(code),
  tiers_id TEXT REFERENCES tiers(id),
  label TEXT NOT NULL,
  debit_centimes INTEGER NOT NULL DEFAULT 0,
  credit_centimes INTEGER NOT NULL DEFAULT 0,
  lettrage_code TEXT,
  vat_code TEXT,
  due_date TEXT,
  CHECK ((debit_centimes > 0 AND credit_centimes = 0) OR (credit_centimes > 0 AND debit_centimes = 0))
);
CREATE INDEX IF NOT EXISTS idx_lines_entry ON entry_lines(entry_id, line_order);
CREATE INDEX IF NOT EXISTS idx_lines_account ON entry_lines(account_code);
CREATE INDEX IF NOT EXISTS idx_lines_lettrage ON entry_lines(account_code, lettrage_code);


-- =====================================================================
-- 3) BALANCE TRIGGERS — block unbalanced posts, freeze posted entries
-- =====================================================================

-- Balance enforcement at the database level.
-- Workflow: insert header as 'draft' + all lines, then flip status='posted'
-- as the last statement of the SAME D1 batch(). These triggers make it
-- impossible to post an unbalanced (or <2 lines) entry, or to edit/delete
-- lines of an already-posted entry — even if application code regresses.

CREATE TRIGGER IF NOT EXISTS trg_block_unbalanced_post
BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'posted' AND OLD.status = 'draft'
BEGIN
  SELECT CASE
    WHEN (SELECT COUNT(*) FROM entry_lines WHERE entry_id = NEW.id) < 2
      THEN RAISE(ABORT, 'ENTRY_REQUIRES_AT_LEAST_TWO_LINES')
    WHEN (
      SELECT COALESCE(SUM(debit_centimes), 0) - COALESCE(SUM(credit_centimes), 0)
      FROM entry_lines WHERE entry_id = NEW.id
    ) != 0
      THEN RAISE(ABORT, 'ENTRY_UNBALANCED')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_block_edit_posted_lines
BEFORE UPDATE ON entry_lines
WHEN (SELECT status FROM journal_entries WHERE id = OLD.entry_id) = 'posted'
BEGIN
  SELECT RAISE(ABORT, 'POSTED_ENTRY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_block_delete_posted_lines
BEFORE DELETE ON entry_lines
WHEN (SELECT status FROM journal_entries WHERE id = OLD.entry_id) = 'posted'
BEGIN
  SELECT RAISE(ABORT, 'POSTED_ENTRY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS trg_block_delete_posted_entry
BEFORE DELETE ON journal_entries
WHEN OLD.status = 'posted'
BEGIN
  SELECT RAISE(ABORT, 'POSTED_ENTRY_IMMUTABLE');
END;


-- =====================================================================
-- 4) BANK RECONCILIATION — bank accounts + statement lines
-- =====================================================================

-- Kessef tenant: bank reconciliation (rapprochement bancaire).
-- Amounts are signed integer centimes from the bank's point of view (+ in / - out).

CREATE TABLE IF NOT EXISTS bank_accounts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  bank_name TEXT,
  account_number_masked TEXT,
  gl_account_code TEXT NOT NULL REFERENCES accounts(code),
  currency TEXT NOT NULL DEFAULT 'MAD',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bank_statement_lines (
  id TEXT PRIMARY KEY,
  bank_account_id TEXT NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
  value_date TEXT NOT NULL,
  label TEXT NOT NULL,
  amount_centimes INTEGER NOT NULL,
  reference TEXT,
  external_id TEXT,
  import_batch_id TEXT,
  matched_ledger_line_id TEXT REFERENCES entry_lines(id) ON DELETE SET NULL,
  lettrage_code TEXT,
  created_at INTEGER NOT NULL,
  CHECK (amount_centimes != 0)
);
CREATE INDEX IF NOT EXISTS idx_bank_lines_unmatched ON bank_statement_lines(bank_account_id, matched_ledger_line_id);
CREATE INDEX IF NOT EXISTS idx_bank_lines_date ON bank_statement_lines(value_date);
-- SQLite treats NULLs as distinct in UNIQUE indexes: dedupe only applies when external_id is supplied.
CREATE UNIQUE INDEX IF NOT EXISTS uq_bank_external ON bank_statement_lines(bank_account_id, external_id);


-- =====================================================================
-- 5) SEED — CGNC chart of accounts (packages/ma-cgnc), journals, FY2026,
--    sample bank account. INSERT OR IGNORE = safe to re-run.
-- =====================================================================

INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1111','Capital social','رأس المال الاجتماعي',1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1117','Capital personnel',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1121','Primes d''émission',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1140','Réserve légale','الاحتياطي القانوني',1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1151','Réserves statutaires ou contractuelles',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1152','Réserves facultatives',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1161','Report à nouveau (solde créditeur)',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1169','Report à nouveau (solde débiteur)',NULL,1,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1181','Résultats nets en instance d''affectation (solde créditeur)',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1191','Résultat net de l''exercice (solde créditeur)',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1199','Résultat net de l''exercice (solde débiteur)',NULL,1,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1481','Emprunts auprès des établissements de crédit',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1486','Fournisseurs d''immobilisations',NULL,1,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('1511','Provisions pour litiges et charges',NULL,1,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2111','Frais de constitution',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2117','Frais de publicité',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2220','Brevets, marques, droits et valeurs similaires',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2230','Fonds commercial',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2313','Terrains bâtis',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2321','Bâtiments',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2327','Agencements et aménagements des constructions',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2331','Installations techniques',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2332','Matériel et outillage',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2340','Matériel de transport',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2351','Mobilier de bureau',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2352','Matériel de bureau',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2355','Matériel informatique',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2486','Dépôts et cautionnements versés',NULL,2,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2811','Amortissements des frais préliminaires',NULL,2,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2822','Amortissements des brevets, marques, droits et valeurs similaires',NULL,2,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2833','Amortissements des installations techniques, matériel et outillage',NULL,2,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2834','Amortissements du matériel de transport',NULL,2,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('2835','Amortissements du mobilier, matériel de bureau et aménagements divers',NULL,2,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3111','Marchandises (groupe A)',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3121','Matières premières',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3123','Emballages',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3411','Fournisseurs - avances et acomptes versés sur commandes d''exploitation',NULL,3,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3421','Clients','الزبناء',3,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3424','Clients douteux ou litigieux',NULL,3,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3425','Clients - effets à recevoir',NULL,3,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3427','Clients - factures à établir et créances sur travaux non encore facturables',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3431','Avances et acomptes au personnel',NULL,3,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3453','Acomptes sur impôts sur les résultats (acomptes IS)',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('34551','État - TVA récupérable sur immobilisations',NULL,3,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('34552','État - TVA récupérable sur charges',NULL,3,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3456','État - crédit de TVA (suivant déclaration)',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3491','Charges constatées d''avance',NULL,3,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3911','Provisions pour dépréciation des marchandises',NULL,3,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('3942','Provisions pour dépréciation des clients et comptes rattachés',NULL,3,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4411','Fournisseurs','الموردون',4,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4415','Fournisseurs - effets à payer',NULL,4,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4417','Fournisseurs - factures non parvenues',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4421','Clients - avances et acomptes reçus sur commandes en cours',NULL,4,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4432','Rémunérations dues au personnel',NULL,4,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4441','Caisse Nationale de la Sécurité Sociale (CNSS)',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4443','Caisses de retraite',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4445','Mutuelles (AMO)',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('44525','État - IR (retenue à la source)',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4453','État - impôts sur les résultats',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4455','État - TVA facturée','الدولة - الضريبة على القيمة المضافة المفوترة',4,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4456','État - TVA due (suivant déclarations)',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4463','Comptes courants des associés créditeurs',NULL,4,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('4491','Produits constatés d''avance',NULL,4,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('5111','Chèques à encaisser ou à l''encaissement',NULL,5,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('5115','Virements de fonds',NULL,5,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('5141','Banques (soldes débiteurs)','الأبناك',5,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('5146','Chèques postaux',NULL,5,'debit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('5161','Caisses','الصندوق',5,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('5541','Banques (soldes créditeurs)',NULL,5,'credit',1,1,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6111','Achats de marchandises « groupe A »',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6114','Variation des stocks de marchandises',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6119','Rabais, remises et ristournes obtenus sur achats de marchandises',NULL,6,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6121','Achats de matières premières',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6123','Achats d''emballages',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('61251','Achats de fournitures non stockables (eau, électricité)',NULL,6,'debit',1,0,700);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('61254','Achats de fournitures de bureau',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6131','Locations et charges locatives',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6133','Entretien et réparations',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6134','Primes d''assurances',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6136','Rémunérations d''intermédiaires et honoraires',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6141','Études, recherches et documentation',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6142','Transports',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6143','Déplacements, missions et réceptions',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6144','Publicité, publications et relations publiques',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6145','Frais postaux et frais de télécommunications',NULL,6,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6147','Services bancaires',NULL,6,'debit',1,0,1000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6161','Impôts et taxes directs',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6163','Impôts, taxes et droits assimilés (autres)',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6167','Impôts, taxes et droits assimilés',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6171','Rémunérations du personnel',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6174','Charges sociales',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6191','Dotations d''exploitation aux amortissements de l''immobilisation en non-valeurs',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6192','Dotations d''exploitation aux amortissements des immobilisations incorporelles',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6193','Dotations d''exploitation aux amortissements des immobilisations corporelles',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6311','Intérêts des emprunts et dettes',NULL,6,'debit',1,0,1000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6331','Pertes de change propres à l''exercice',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6585','Créances devenues irrécouvrables',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6701','Impôts sur les bénéfices',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('6705','Imposition minimale annuelle des sociétés (cotisation minimale)',NULL,6,'debit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7111','Ventes de marchandises au Maroc',NULL,7,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7113','Ventes de marchandises à l''étranger (export)',NULL,7,'credit',1,0,0);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7119','Rabais, remises et ristournes accordés par l''entreprise',NULL,7,'debit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7121','Ventes de biens produits au Maroc',NULL,7,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7124','Ventes de services produits au Maroc',NULL,7,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7125','Ventes de services produits à l''étranger (export)',NULL,7,'credit',1,0,0);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7126','Redevances pour brevets, marques, droits et valeurs similaires',NULL,7,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7127','Ventes et produits accessoires',NULL,7,'credit',1,0,2000);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7331','Gains de change propres à l''exercice',NULL,7,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7381','Intérêts et produits assimilés',NULL,7,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('7513','Produits des cessions des immobilisations corporelles',NULL,7,'credit',1,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('8100','Résultat d''exploitation',NULL,8,'credit',0,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('8300','Résultat financier',NULL,8,'credit',0,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('8400','Résultat courant',NULL,8,'credit',0,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('8500','Résultat non courant',NULL,8,'credit',0,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('8600','Résultat avant impôts',NULL,8,'credit',0,0,NULL);
INSERT OR IGNORE INTO accounts (code,label_fr,label_ar,cgnc_class,normal_side,allow_direct_posting,is_reconcilable,vat_rate_bp) VALUES ('8800','Résultat après impôts',NULL,8,'credit',0,0,NULL);
INSERT OR IGNORE INTO journals (id,code,label,type,default_account_code,next_piece_seq,is_active) VALUES ('jrn_ac','AC','Journal des Achats','purchase','4411',1,1);
INSERT OR IGNORE INTO journals (id,code,label,type,default_account_code,next_piece_seq,is_active) VALUES ('jrn_vt','VT','Journal des Ventes','sales','3421',1,1);
INSERT OR IGNORE INTO journals (id,code,label,type,default_account_code,next_piece_seq,is_active) VALUES ('jrn_bq','BQ','Journal de Banque','bank','5141',1,1);
INSERT OR IGNORE INTO journals (id,code,label,type,default_account_code,next_piece_seq,is_active) VALUES ('jrn_ca','CA','Journal de Caisse','cash','5161',1,1);
INSERT OR IGNORE INTO journals (id,code,label,type,default_account_code,next_piece_seq,is_active) VALUES ('jrn_od','OD','Opérations Diverses','misc',NULL,1,1);
INSERT OR IGNORE INTO journals (id,code,label,type,default_account_code,next_piece_seq,is_active) VALUES ('jrn_an','AN','À-Nouveaux','opening',NULL,1,1);
INSERT OR IGNORE INTO fiscal_years (id,code,start_date,end_date,status,closed_at) VALUES ('fy_2026','2026','2026-01-01','2026-12-31','open',NULL);
INSERT OR IGNORE INTO bank_accounts (id,code,label,bank_name,account_number_masked,gl_account_code,currency,is_active,created_at) VALUES ('bank_atlas_001','BQ-ATLAS-001','Banque Atlas — compte principal','Banque Populaire / CIH (à adapter)',NULL,'5141','MAD',1,CAST(strftime('%s','2026-12-21') AS INTEGER)*1000);


-- =====================================================================
-- 6) VERIFICATION QUERIES (uncomment & run in the D1 console to check)
-- =====================================================================
-- SELECT 'accounts', COUNT(*) FROM accounts
-- UNION ALL SELECT 'journals', COUNT(*) FROM journals
-- UNION ALL SELECT 'fiscal_years', COUNT(*) FROM fiscal_years
-- UNION ALL SELECT 'bank_accounts', COUNT(*) FROM bank_accounts
-- UNION ALL SELECT 'users(control)', COUNT(*) FROM users;
--
-- SELECT code, label_fr, cgnc_class FROM accounts WHERE code IN ('3421','4411','4455','5141','7124') ORDER BY code;
--
-- SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name;
