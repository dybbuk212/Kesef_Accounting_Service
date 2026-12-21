import { useMemo, useState } from "react";
import { formatCentimesToMad } from "@kessef/ledger-engine";
import { allPostedLines, accountBalances, ACCOUNTS, type DemoEntry } from "../lib/demo-data";
import { Printer } from "lucide-react";
import { DEMO_ORG } from "../lib/demo-data";
import { PageHeader } from "../components/layout/AppShell";

export function GrandLivrePage({ entries }: { entries: DemoEntry[] }) {
  const balances = accountBalances(entries);
  const [accountCode, setAccountCode] = useState(balances[0]?.code ?? "3421");

  const rows = useMemo(() => {
    let running = 0;
    return entries
      .filter((e) => e.status === "posted")
      .flatMap((e) => e.lines.filter((l) => l.accountCode === accountCode).map((l) => ({ entry: e, line: l })))
      .sort((a, b) => a.entry.entryDate.localeCompare(b.entry.entryDate))
      .map((r) => {
        running += r.line.debitCentimes - r.line.creditCentimes;
        return { ...r, running };
      });
  }, [entries, accountCode]);

  const label = ACCOUNTS.find((a) => a.code === accountCode)?.labelFr ?? accountCode;
  void allPostedLines;

  return (
    <div>
      <PageHeader
        title="Grand Livre"
        subtitle="Mouvements d'un compte avec solde cumulé. En production : GET /api/ledger/reports/grand-livre?accountCode=3421."
        right={<>
          <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-full bg-navy px-4 py-2.5 text-sm font-bold text-white shadow transition hover:brightness-150">
            <Printer className="h-4 w-4" /> Exporter PDF
          </button>
          <select value={accountCode} onChange={(e) => setAccountCode(e.target.value)}
            className="rounded-full border border-slate-300 bg-white px-4 py-2 font-mono text-sm shadow-sm">
            {balances.map((b) => (
              <option key={b.code} value={b.code}>{b.code} — {ACCOUNTS.find((a) => a.code === b.code)?.labelFr}</option>
            ))}
          </select>
        </>}
      />
      <div className="card p-5">
        <div className="mb-3 hidden print:block">
          <p className="text-base font-bold">{DEMO_ORG.legalName} — Grand Livre</p>
          <p className="text-xs text-slate-500">Compte {accountCode} · Extrait généré le {new Date().toLocaleDateString("fr-FR")} · Montants en MAD</p>
        </div>
        <h2 className="mb-3 font-mono text-lg font-semibold">{accountCode} <span className="font-sans text-base font-normal text-slate-500">· {label}</span></h2>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Date</th>
                <th className="pb-2 pr-3 font-medium">Pièce</th>
                <th className="pb-2 pr-3 font-medium">Libellé</th>
                <th className="pb-2 pr-3 text-right font-medium">Débit</th>
                <th className="pb-2 pr-3 text-right font-medium">Crédit</th>
                <th className="pb-2 text-right font-medium">Solde cumulé</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {rows.length === 0 && (
                <tr><td colSpan={6} className="py-6 text-center font-sans text-slate-400">Aucun mouvement validé sur ce compte.</td></tr>
              )}
              {rows.map(({ entry, line, running }) => (
                <tr key={line.id} className="border-t border-slate-100">
                  <td className="py-2 pr-3">{entry.entryDate}</td>
                  <td className="py-2 pr-3">{entry.pieceNumber}</td>
                  <td className="py-2 pr-3 font-sans text-slate-600">{line.label}{line.tiersName ? ` — ${line.tiersName}` : ""}</td>
                  <td className="py-2 pr-3 text-right">{line.debitCentimes ? formatCentimesToMad(line.debitCentimes) : "—"}</td>
                  <td className="py-2 pr-3 text-right">{line.creditCentimes ? formatCentimesToMad(line.creditCentimes) : "—"}</td>
                  <td className="py-2 text-right font-semibold">{formatCentimesToMad(running)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
