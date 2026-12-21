import { CGNC_ACCOUNTS_SEED, DEFAULT_MOROCCAN_JOURNALS, type CgncAccountSeed } from "@kessef/ma-cgnc";

export type DemoLine = {
  id: string;
  accountCode: string;
  label: string;
  debitCentimes: number;
  creditCentimes: number;
  tiersName?: string;
  lettrageCode?: string | null;
};

export type DemoEntry = {
  id: string;
  journalCode: string;
  pieceNumber: string;
  entryDate: string;
  reference?: string;
  status: "posted" | "draft";
  lines: DemoLine[];
};

export const DEMO_ORG = {
  legalName: "Atlas Négoce SARL",
  slug: "atlas-negoce",
  ice: "001234567890123",
  identifiantFiscal: "1234567",
  rcNumber: "45231",
  rcCity: "Tanger",
  city: "Tanger, Maroc",
};

export const ACCOUNTS: readonly CgncAccountSeed[] = CGNC_ACCOUNTS_SEED;
export const JOURNALS = DEFAULT_MOROCCAN_JOURNALS;
export const FISCAL_YEAR = 2026;

const L = (accountCode: string, label: string, debit: number, credit: number, extra: Partial<DemoLine> = {}): DemoLine => ({
  id: `${accountCode}-${label}-${debit}-${credit}-${Math.random().toString(36).slice(2, 7)}`,
  accountCode, label, debitCentimes: debit, creditCentimes: credit, ...extra,
});

export const DEMO_ENTRIES: DemoEntry[] = [
  {
    id: "e1", journalCode: "VT", pieceNumber: "VT-2026-00001", entryDate: "2026-12-02", reference: "FA-2026-014", status: "posted",
    lines: [
      L("3421", "Facture client Al Manar — FA-2026-014 TTC", 120000, 0, { tiersName: "Al Manar Distribution" }),
      L("7124", "Ventes de services au Maroc", 0, 100000),
      L("4455", "TVA facturée 20%", 0, 20000),
    ],
  },
  {
    id: "e2", journalCode: "AC", pieceNumber: "AC-2026-00001", entryDate: "2026-12-03", reference: "FF-8841", status: "posted",
    lines: [
      L("6111", "Achats de marchandises — facture FF-8841", 850000, 0, { tiersName: "Souss Négoce" }),
      L("34552", "TVA récupérable sur charges 20%", 170000, 0),
      L("4411", "Fournisseur Souss Négoce à 30 jours", 0, 1020000, { tiersName: "Souss Négoce" }),
    ],
  },
  {
    id: "e3", journalCode: "BQ", pieceNumber: "BQ-2026-00001", entryDate: "2026-12-05", status: "posted",
    lines: [
      L("4411", "Règlement fournisseur Souss Négoce", 510000, 0, { tiersName: "Souss Négoce" }),
      L("5141", "Virement bancaire — règlement FF-8841 (50%)", 0, 510000),
    ],
  },
  {
    id: "e4", journalCode: "CA", pieceNumber: "CA-2026-00001", entryDate: "2026-12-06", status: "posted",
    lines: [
      L("5161", "Encaissement caisse — vente comptant", 24000, 0, { tiersName: "Client comptant" }),
      L("7124", "Ventes de services au Maroc (caisse)", 0, 20000),
      L("4455", "TVA facturée 20%", 0, 4000),
    ],
  },
  {
    id: "e6", journalCode: "BQ", pieceNumber: "BQ-2026-00002", entryDate: "2026-12-02", reference: "CHQ-7781", status: "posted",
    lines: [
      L("5141", "Remise chèque Al Manar — encaissement", 120000, 0, { tiersName: "Al Manar Distribution" }),
      L("3421", "Encaissement facture FA-2026-014", 0, 120000, { tiersName: "Al Manar Distribution" }),
    ],
  },
  {
    id: "e5", journalCode: "OD", pieceNumber: "OD-2026-00001", entryDate: "2026-12-08", status: "draft",
    lines: [
      L("6131", "Loyer décembre — bureau Tanger (brouillon)", 1200000, 0),
      L("4411", "Loyer décembre à payer", 0, 1200000, { tiersName: "Bailleur Centre-Ville" }),
    ],
  },
];

/** "À traiter" items — the Kessef equivalent of the reference screenshot's mismatch table. */
export type AttentionItem = {
  id: string;
  title: string;
  detail: string;
  amountCentimes: number;
  foundBy: string;
  suggestedFix: string;
  severity: "high" | "medium";
};

export const ATTENTION_ITEMS: AttentionItem[] = [
  {
    id: "a1", title: "Souss Négoce — FF-8841", amountCentimes: 510000,
    detail: "Solde fournisseur ouvert de 510 000,00 MAD après le premier règlement du 05/12.",
    foundBy: "Lettrage 4411", suggestedFix: "Programmer le solde ou lettrer le virement restant", severity: "medium",
  },
  {
    id: "a2", title: "OD-2026-00001 — Loyer décembre", amountCentimes: 1200000,
    detail: "Écriture en brouillon depuis le 08/12 : 12 000,00 MAD non validée.",
    foundBy: "Kessef", suggestedFix: "Valider l'écriture ou la contrepasser", severity: "high",
  },
  {
    id: "a3", title: "TVA décembre — SIMPL-TVA", amountCentimes: 24000,
    detail: "TVA facturée nette de 240,00 MAD à déclarer avant le 31/12 (4455 − 34552).",
    foundBy: "Kessef EDI", suggestedFix: "Générer le fichier SIMPL-TVA", severity: "medium",
  },
];

export function entryTotals(e: DemoEntry) {
  return {
    debit: e.lines.reduce((s, l) => s + l.debitCentimes, 0),
    credit: e.lines.reduce((s, l) => s + l.creditCentimes, 0),
  };
}

export function allPostedLines(entries: DemoEntry[]): DemoLine[] {
  return entries.filter((e) => e.status === "posted").flatMap((e) => e.lines);
}

export function accountBalances(entries: DemoEntry[]) {
  const map = new Map<string, { code: string; debitCentimes: number; creditCentimes: number }>();
  for (const l of allPostedLines(entries)) {
    const cur = map.get(l.accountCode) ?? { code: l.accountCode, debitCentimes: 0, creditCentimes: 0 };
    cur.debitCentimes += l.debitCentimes;
    cur.creditCentimes += l.creditCentimes;
    map.set(l.accountCode, cur);
  }
  return [...map.values()].sort((a, b) => a.code.localeCompare(b.code));
}

/** Bank statement line (signed centimes: + in / − out) for the reconciliation demo. */
export type DemoBankLine = {
  id: string;
  valueDate: string;
  label: string;
  amountCentimes: number;
  reference?: string;
  matchedLedgerLineId?: string | null;
  lettrageCode?: string | null;
};

export const DEMO_BANK_ACCOUNT = { id: "bank_atlas_001", code: "BQ-ATLAS-001", label: "Banque Atlas — compte principal", glAccountCode: "5141" };

export const DEMO_BANK_LINES: DemoBankLine[] = [
  { id: "bl1", valueDate: "2026-12-02", label: "Remise chèque — Al Manar Distribution", amountCentimes: 120000, reference: "CHQ-7781" },
  { id: "bl2", valueDate: "2026-12-05", label: "Virement émis — Souss Négoce (FF-8841)", amountCentimes: -510000, reference: "FF-8841" },
  { id: "bl3", valueDate: "2026-12-09", label: "Prélèvement loyer bureau — Centre-Ville", amountCentimes: -1200000, reference: "DD-LOYER-12" },
  { id: "bl4", valueDate: "2026-12-20", label: "Frais bancaires & commissions", amountCentimes: -15000 },
  { id: "bl5", valueDate: "2026-12-21", label: "Intérêts créditeurs", amountCentimes: 3200 },
];
