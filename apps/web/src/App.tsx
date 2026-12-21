import { useCallback, useRef, useState } from "react";
import { AppShell, type PageKey } from "./components/layout/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { JournalEntryPage } from "./pages/JournalEntryPage";
import { BalancePage } from "./pages/BalancePage";
import { GrandLivrePage } from "./pages/GrandLivrePage";
import { ChartOfAccountsPage } from "./pages/ChartOfAccountsPage";
import { EdiExportsPage } from "./pages/EdiExportsPage";
import { PayrollPage } from "./pages/PayrollPage";
import { BankReconciliationPage } from "./pages/BankReconciliationPage";
import { BulkImportPage } from "./pages/BulkImportPage";
import { DEMO_BANK_LINES, DEMO_ENTRIES, type DemoBankLine, type DemoEntry } from "./lib/demo-data";
import { formatLettrageCode, formatPieceNumber, parsePieceNumber } from "@kessef/ledger-engine";

/**
 * Kessef web (demo/preview mode).
 * State lives in-memory: journal posting applies the exact same validation as
 * packages/ledger-engine + the API + the D1 trigger, and EDI XML is generated
 * by packages/ma-edi. In production (apps/api deployed), JournalGrid posts to
 * POST /api/ledger/entries (same-origin; Vite proxies /api -> Worker locally).
 */
export default function App() {
  const [user, setUser] = useState<string | null>(null);
  const [page, setPage] = useState<PageKey>("dashboard");
  const [entries, setEntries] = useState<DemoEntry[]>(DEMO_ENTRIES);
  const [bankLines, setBankLines] = useState<DemoBankLine[]>(DEMO_BANK_LINES);
  const lettrageSeqRef = useRef(1);

  /** Confirm a bank match: stamp the same lettrage code on bank line + ledger line. */
  const confirmBankMatch = useCallback((bankLineId: string, ledgerLineId: string): string => {
    const code = formatLettrageCode(2026, lettrageSeqRef.current++);
    setEntries((prev) =>
      prev.map((e) => ({ ...e, lines: e.lines.map((l) => (l.id === ledgerLineId ? { ...l, lettrageCode: code } : l)) })),
    );
    setBankLines((prev) =>
      prev.map((b) => (b.id === bankLineId ? { ...b, matchedLedgerLineId: ledgerLineId, lettrageCode: code } : b)),
    );
    return code;
  }, []);

  const unmatchBankLine = useCallback((bankLineId: string) => {
    const target = bankLines.find((b) => b.id === bankLineId);
    const code = target?.lettrageCode;
    setBankLines((prev) => prev.map((b) => (b.id === bankLineId ? { ...b, matchedLedgerLineId: null, lettrageCode: null } : b)));
    if (code) {
      setEntries((prev) =>
        prev.map((e) => ({ ...e, lines: e.lines.map((l) => (l.lettrageCode === code ? { ...l, lettrageCode: null } : l)) })),
      );
    }
  }, [bankLines]);

  const addBankLines = useCallback((lines: DemoBankLine[]) => {
    setBankLines((prev) => [...prev, ...lines]);
  }, []);

  const importEntries = useCallback((imported: DemoEntry[]) => {
    setEntries((prev) => [...prev, ...imported]);
  }, []);

  const addEntry = useCallback((entry: DemoEntry) => {
    setEntries((prev) => [...prev, entry]);
  }, []);

  /** Contrepassation: posted entries are immutable — create the mirror entry. */
  const reverseEntry = useCallback((id: string) => {
    setEntries((prev) => {
      const original = prev.find((e) => e.id === id);
      if (!original || original.status !== "posted") return prev;
      const parsed = parsePieceNumber(original.pieceNumber);
      const journalCode = parsed?.journalCode ?? original.journalCode;
      const year = parsed?.yearCode ?? "2026";
      let max = 0;
      for (const e of prev) {
        if (e.journalCode !== journalCode) continue;
        const p = parsePieceNumber(e.pieceNumber);
        if (p) max = Math.max(max, p.seq);
      }
      const reversal: DemoEntry = {
        id: crypto.randomUUID(),
        journalCode,
        pieceNumber: formatPieceNumber(journalCode, year, max + 1),
        entryDate: original.entryDate,
        reference: `REV:${original.pieceNumber}`,
        status: "posted",
        lines: original.lines.map((l) => ({
          ...l,
          id: crypto.randomUUID(),
          label: `Contrepassation ${original.pieceNumber} - ${l.label}`.slice(0, 240),
          debitCentimes: l.creditCentimes,
          creditCentimes: l.debitCentimes,
          lettrageCode: null,
        })),
      };
      return [...prev, reversal];
    });
  }, []);

  if (!user) return <LoginPage onLogin={setUser} />;

  return (
    <AppShell page={page} onNavigate={setPage} onSignOut={() => setUser(null)}>
      {page === "dashboard" && <DashboardPage entries={entries} onNavigate={setPage} />}
      {page === "journal" && <JournalEntryPage entries={entries} onPosted={addEntry} onReverse={reverseEntry} />}
      {page === "banque" && (
        <BankReconciliationPage entries={entries} bankLines={bankLines}
          onConfirmMatch={confirmBankMatch} onUnmatch={unmatchBankLine} onAddBankLines={addBankLines} />
      )}
      {page === "import" && <BulkImportPage existingEntries={entries} onImportEntries={importEntries} />}
      {page === "balance" && <BalancePage entries={entries} />}
      {page === "grand-livre" && <GrandLivrePage entries={entries} />}
      {page === "comptes" && <ChartOfAccountsPage />}
      {page === "edi" && <EdiExportsPage entries={entries} />}
      {page === "paie" && <PayrollPage onPosted={addEntry} onNavigate={setPage} />}
    </AppShell>
  );
}
