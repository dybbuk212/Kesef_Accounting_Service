import { Hono } from "hono";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { accounts, entryLines, journalEntries } from "@kessef/db/tenant";
import { rollupStatements } from "@kessef/ma-cgnc";
import type { AppEnv } from "../env";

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

reportsRoute.get("/balance", async (c) => {
  const db = drizzle(c.get("tenantDb"));
  const lines = await postedLinesInRange(c, c.req.query("from"), c.req.query("to"));
  const byAccount = new Map<string, { code: string; debitCentimes: number; creditCentimes: number }>();
  for (const l of lines) {
    const cur = byAccount.get(l.accountCode) ?? { code: l.accountCode, debitCentimes: 0, creditCentimes: 0 };
    cur.debitCentimes += l.debitCentimes; cur.creditCentimes += l.creditCentimes;
    byAccount.set(l.accountCode, cur);
  }
  const accountRows = await db.select().from(accounts);
  const labels = new Map(accountRows.map((a) => [a.code, a.labelFr]));
  const items = [...byAccount.values()].sort((a, b) => a.code.localeCompare(b.code)).map((b) => ({
    ...b, labelFr: labels.get(b.code) ?? "", soldeCentimes: b.debitCentimes - b.creditCentimes,
  }));
  const rollup = rollupStatements(items);
  return c.json({ items, totalDebitCentimes: items.reduce((s, i) => s + i.debitCentimes, 0), totalCreditCentimes: items.reduce((s, i) => s + i.creditCentimes, 0), rollup });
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
