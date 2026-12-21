import { Hono } from "hono";
import { z } from "zod";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { accounts, entryLines, fiscalYears, journalEntries } from "@kessef/db/tenant";
import {
  amortissementNatureFor,
  buildAmortizationSchedule,
  buildTableau16Feuillets,
  computeBilan,
  computeLiasse,
  computeLiasse20,
  type AccountMovement,
  type LiasseSheet,
  type Liasse,
  rollupStatements,
  evaluateClosingGate,
  rollupTableau8,
  validateLiasseCrossChecks,
  type AccountBalance,
  type AmortisableAsset,
} from "@kessef/ma-cgnc";
import { zodIssues, type AppEnv } from "../env";

export const reportsRoute = new Hono<AppEnv>();

async function postedLinesInRange(c: any, from?: string, to?: string) {
  const db = drizzle(c.get("tenantDb"));
  const filters = [eq(journalEntries.status, "posted")];
  if (from) filters.push(gte(journalEntries.entryDate, from));
  if (to) filters.push(lte(journalEntries.entryDate, to));
  return db
    .select({
      accountCode: entryLines.accountCode, label: entryLines.label,
      debitCentimes: entryLines.debitCentimes, creditCentimes: entryLines.creditCentimes,
      entryDate: journalEntries.entryDate, pieceNumber: journalEntries.pieceNumber,
      journalId: journalEntries.journalId,
    })
    .from(entryLines)
    .innerJoin(journalEntries, eq(entryLines.entryId, journalEntries.id))
    .where(and(...filters))
    .orderBy(asc(journalEntries.entryDate), asc(entryLines.lineOrder));
}

function aggregateBalances(lines: Array<{ accountCode: string; debitCentimes: number; creditCentimes: number }>): AccountBalance[] {
  const byAccount = new Map<string, AccountBalance>();
  for (const l of lines) {
    const cur = byAccount.get(l.accountCode) ?? { code: l.accountCode, debitCentimes: 0, creditCentimes: 0 };
    cur.debitCentimes += l.debitCentimes;
    cur.creditCentimes += l.creditCentimes;
    byAccount.set(l.accountCode, cur);
  }
  return [...byAccount.values()];
}

reportsRoute.get("/balance", async (c) => {
  const db = drizzle(c.get("tenantDb"));
  const lines = await postedLinesInRange(c, c.req.query("from"), c.req.query("to"));
  const byAccount = aggregateBalances(lines);
  const accountRows = await db.select().from(accounts);
  const labels = new Map(accountRows.map((a) => [a.code, a.labelFr]));
  const items = byAccount.sort((a, b) => a.code.localeCompare(b.code)).map((b) => ({
    ...b, labelFr: labels.get(b.code) ?? "", soldeCentimes: b.debitCentimes - b.creditCentimes,
  }));
  const rollup = rollupStatements(items);
  return c.json({ items, totalDebitCentimes: items.reduce((s, i) => s + i.debitCentimes, 0), totalCreditCentimes: items.reduce((s, i) => s + i.creditCentimes, 0), rollup });
});

/**
 * Liasse Bilan (Tableau n°1) au 31/12: cumulative posted balances up to `to`
 * (default: all posted), with optional previous exercice closing (`prevTo`).
 * Actif is Brut / Amortissements & provisions / Net per nature (sheet rows).
 */
reportsRoute.get("/bilan", async (c) => {
  const to = c.req.query("to");
  const prevTo = c.req.query("prevTo");
  const lines = await postedLinesInRange(c, undefined, to);
  const prevLines = prevTo ? await postedLinesInRange(c, undefined, prevTo) : undefined;
  const bilan = computeBilan(
    aggregateBalances(lines),
    prevLines ? aggregateBalances(prevLines) : undefined,
  );
  return c.json({ closingDate: to ?? null, previousClosingDate: prevTo ?? null, bilan });
});

const amortAssetSchema = z.object({
  code: z.string().regex(/^\d{4}$/, "Code CGNC à 4 chiffres requis"),
  label: z.string().max(200).optional(),
  prixAcquisitionCentimes: z.number().int().positive(),
  valeurReevaluationCentimes: z.number().int().positive().nullable().optional(),
  valeurResiduelleCentimes: z.number().int().nonnegative().optional(),
  dateEntree: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format YYYY-MM-DD"),
  dureeAnnees: z.number().int().min(1).max(50),
  methode: z.enum(["lineaire", "progressif"]).optional(),
});
const amortBodySchema = z.object({
  exercice: z.number().int().min(2000).max(2100),
  assets: z.array(amortAssetSchema).min(1).max(100),
  sortiesByNature: z.record(z.string(), z.number().int().nonnegative()).optional(),
});

/**
 * Amortissements calculator (Tableau n°8 roll-forward + Tableau n°16 feuillets
 * per nature/taux group). Stateless: the caller persists the resulting
 * dotations as journal entries (6191/6192/6193 → 28xx) via POST /entries.
 */
reportsRoute.post("/amortissements/calculate", async (c) => {
  const parsed = amortBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ code: "VALIDATION_ERROR", message: "Payload invalide.", ...zodIssues(parsed.error) }, 400);
  }
  const { exercice, assets, sortiesByNature } = parsed.data;
  const typed = assets as AmortisableAsset[];
  return c.json({
    exercice,
    schedules: typed.map((a) => ({
      code: a.code,
      label: a.label ?? null,
      natureKey: amortissementNatureFor(a.code).key,
      dotationAccountCode: amortissementNatureFor(a.code).dotationAccountCode,
      amortAccountCode: amortissementNatureFor(a.code).amortAccountCode,
      rows: buildAmortizationSchedule(a),
    })),
    tableau8: rollupTableau8(typed, exercice, sortiesByNature ?? {}),
    feuillets16: buildTableau16Feuillets(typed, exercice),
  });
});

function aggregateMovements(lines: Array<{ accountCode: string; debitCentimes: number; creditCentimes: number }>): AccountMovement[] {
  const byAccount = new Map<string, AccountMovement>();
  for (const l of lines) {
    const cur = byAccount.get(l.accountCode) ?? { code: l.accountCode, debitCentimes: 0, creditCentimes: 0 };
    cur.debitCentimes += l.debitCentimes;
    cur.creditCentimes += l.creditCentimes;
    byAccount.set(l.accountCode, cur);
  }
  return [...byAccount.values()];
}

const madFr = (centimes: number) => (centimes / 100).toFixed(2).replace(".", ",");
const csvCell = (v: string | number | null): string => {
  if (v === null) return "";
  const s = typeof v === "number" ? madFr(v) : v;
  return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
function sheetsToCsv(sheets: readonly LiasseSheet[]): string {
  const out: string[] = [];
  for (const s of sheets) {
    out.push(s.title);
    out.push(s.headers.map(csvCell).join(";"));
    for (const row of s.rows) out.push(row.map(csvCell).join(";"));
    out.push("");
  }
  return out.join("\n");
}

async function buildLiasse20(c: any) {
  const toQ = c.req.query("to") as string | undefined;
  const prevToQ = c.req.query("prevTo") as string | undefined;
  const yearQ = Number(c.req.query("year"));
  const exercice = Number.isFinite(yearQ) && yearQ > 0 ? yearQ : toQ ? Number(toQ.slice(0, 4)) : new Date().getUTCFullYear();
  const to = toQ ?? `${exercice}-12-31`;
  const prevTo = prevToQ ?? `${exercice - 1}-12-31`;
  const distRaw = c.req.query("distributionsCentimes");
  const lines = await postedLinesInRange(c, undefined, to);
  const prevLines = await postedLinesInRange(c, undefined, prevTo);
  const movLines = await postedLinesInRange(c, `${exercice}-01-01`, to);
  const prevMovLines = await postedLinesInRange(c, `${exercice - 1}-01-01`, prevTo);
  const liasse20 = computeLiasse20({
    balances: aggregateBalances(lines),
    previousBalances: aggregateBalances(prevLines),
    movements: aggregateMovements(movLines),
    previousMovements: aggregateMovements(prevMovLines),
    exercice,
    options: { distributionsCentimes: distRaw ? Math.max(Math.trunc(Number(distRaw)) || 0, 0) : 0 },
  });
  return { exercice, to, prevTo, liasse20 };
}

reportsRoute.get("/liasse", async (c) => {
  const to = c.req.query("to");
  const prevTo = c.req.query("prevTo");
  const distRaw = c.req.query("distributionsCentimes");
  const lines = await postedLinesInRange(c, undefined, to);
  const prevLines = prevTo ? await postedLinesInRange(c, undefined, prevTo) : undefined;
  const liasse = computeLiasse(
    aggregateBalances(lines),
    prevLines ? aggregateBalances(prevLines) : undefined,
    { distributionsCentimes: distRaw ? Math.max(Math.trunc(Number(distRaw)) || 0, 0) : 0 },
  );
  return c.json({ closingDate: to ?? null, previousClosingDate: prevTo ?? null, liasse });
});

/** Full liasse — all 20 tableaux (PAGE1 + TAB1→TAB20) wired to the chart of accounts. */
reportsRoute.get("/liasse20", async (c) => {
  const { exercice, to, prevTo, liasse20 } = await buildLiasse20(c);
  return c.json({ ...liasse20, exercice, closingDate: to, previousClosingDate: prevTo });
});

reportsRoute.get("/liasse.csv", async (c) => {
  const { exercice, liasse20 } = await buildLiasse20(c);
  c.header("Content-Disposition", `attachment; filename="liasse-kessef-${exercice}.csv"`);
  return c.text("\ufeff" + sheetsToCsv(liasse20.sheets), 200, { "Content-Type": "text/csv; charset=utf-8" });
});

reportsRoute.get("/liasse20.csv", async (c) => {
  const { exercice, liasse20 } = await buildLiasse20(c);
  c.header("Content-Disposition", `attachment; filename="liasse-kessef-${exercice}.csv"`);
  return c.text("\ufeff" + sheetsToCsv(liasse20.sheets), 200, { "Content-Type": "text/csv; charset=utf-8" });
});

reportsRoute.get("/grand-livre", async (c) => {
  const accountCode = c.req.query("accountCode");
  const all = await postedLinesInRange(c, c.req.query("from"), c.req.query("to"));
  const items = accountCode ? all.filter((l) => l.accountCode === accountCode) : all;
  let running = 0;
  const withRunning = items.map((l) => { running += l.debitCentimes - l.creditCentimes; return { ...l, runningSoldeCentimes: running }; });
  return c.json({ items: withRunning });
});

reportsRoute.get("/journal-general", async (c) => {
  const items = await postedLinesInRange(c, c.req.query("from"), c.req.query("to"));
  return c.json({ items });
});

/** Cross-checks + closing gate for a period (balances up to `to`). */
async function computeClosingReport(c: any, to?: string) {
  const lines = await postedLinesInRange(c, undefined, to);
  const balances = aggregateBalances(lines);
  const liasse = computeLiasse(balances);
  const liasse20 = computeLiasse20({ balances, movements: balances });
  const checks = validateLiasseCrossChecks({ liasse, liasse20, balances });
  return { balances, checks, gate: evaluateClosingGate(checks) };
}

/** GET /closing-report?to=YYYY-MM-DD — validation report without closing. */
reportsRoute.get("/closing-report", async (c) => {
  const to = c.req.query("to");
  const { checks, gate } = await computeClosingReport(c, to);
  return c.json({ closingDate: to ?? null, checks, canClose: gate.canClose, blocking: gate.blocking });
});

const closeExerciceSchema = z.object({ fiscalYearId: z.string().min(1) });

/**
 * POST /close-exercice { fiscalYearId } — gatekeeper: the fiscal year is
 * marked closed ONLY when every cross-check passes (bilan équilibré, CPC,
 * TAB4/6/8/9/12/13/14/16/20 vs balance). Otherwise 422 with the blockers.
 */
reportsRoute.post("/close-exercice", async (c) => {
  const parsed = closeExerciceSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ code: "VALIDATION_ERROR", message: "fiscalYearId requis.", ...zodIssues(parsed.error) }, 400);
  }
  const db = drizzle(c.get("tenantDb"));
  const fyRows = await db.select().from(fiscalYears).where(eq(fiscalYears.id, parsed.data.fiscalYearId)).limit(1);
  const fy = fyRows[0];
  if (!fy) return c.json({ code: "NOT_FOUND", message: "Exercice fiscal introuvable." }, 404);
  if (fy.status === "closed") return c.json({ code: "ALREADY_CLOSED", message: "Exercice déjà clôturé." }, 409);

  const { checks, gate } = await computeClosingReport(c, fy.endDate);
  if (!gate.canClose) {
    return c.json({
      code: "CLOSING_BLOCKED",
      message: `Clôture bloquée : ${gate.blocking.length} contrôle(s) en écart.`,
      checks, blocking: gate.blocking,
    }, 422);
  }
  const closedAt = Date.now();
  await db.update(fiscalYears).set({ status: "closed", closedAt }).where(eq(fiscalYears.id, fy.id));
  return c.json({ ok: true, fiscalYearId: fy.id, code: fy.code, closedAt, checksPassed: checks.length });
});
