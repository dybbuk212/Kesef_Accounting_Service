import { useMemo } from "react";
import { formatCentimesToMad } from "@kessef/ledger-engine";
import { rollupStatements } from "@kessef/ma-cgnc";
import { accountBalances, ACCOUNTS, type DemoEntry } from "../lib/demo-data";
import { PageHeader } from "../components/layout/AppShell";

const labelOf = (code: string) => ACCOUNTS.find((a) => a.code === code)?.labelFr ?? code;

export function BalancePage({ entries }: { entries: DemoEntry[] }) {
  const balances = useMemo(() => accountBalances(entries), [entries]);
  const rollup = useMemo(() => rollupStatements(balances), [balances]);
  const td = balances.reduce((s, b) => s + b.debitCentimes, 0);
  const tc = balances.reduce((s, b) => s + b.creditCentimes, 0);

  return (
    <div>
      <PageHeader
        title="Balance"
        subtitle="Balance générale des comptes mouvementés (écritures validées uniquement). Le roulement Bilan / CPC est calculé par packages/ma-cgnc — en centimes entiers, puis vérifié : Total Actif = Total Passif + Résultat net."
      />

      <div className="card p-5">
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Compte</th>
                <th className="pb-2 pr-3 font-medium">Libellé CGNC</th>
                <th className="pb-2 pr-3 text-right font-medium">Débit</th>
                <th className="pb-2 pr-3 text-right font-medium">Crédit</th>
                <th className="pb-2 text-right font-medium">Solde (D−C)</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {balances.map((b) => (
                <tr key={b.code} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-semibold">{b.code}</td>
                  <td className="py-2 pr-3 font-sans text-slate-600">{labelOf(b.code)}</td>
                  <td className="py-2 pr-3 text-right">{b.debitCentimes ? formatCentimesToMad(b.debitCentimes) : "—"}</td>
                  <td className="py-2 pr-3 text-right">{b.creditCentimes ? formatCentimesToMad(b.creditCentimes) : "—"}</td>
                  <td className={`py-2 text-right font-semibold ${(b.debitCentimes - b.creditCentimes) < 0 ? "text-slate-500" : ""}`}>
                    {formatCentimesToMad(b.debitCentimes - b.creditCentimes)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 font-mono font-semibold">
                <td className="py-2.5" colSpan={2}>Totaux</td>
                <td className="py-2.5 pr-3 text-right">{formatCentimesToMad(td)}</td>
                <td className="py-2.5 pr-3 text-right">{formatCentimesToMad(tc)}</td>
                <td className="py-2.5 text-right">{formatCentimesToMad(td - tc)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-500">ACTIF (2 + 3 + 5 débiteurs)</h3>
          <div className="mt-2 font-mono text-2xl font-semibold">{formatCentimesToMad(rollup.totalActifCentimes)}</div>
          <div className="mt-1 text-xs text-slate-400">MAD — immobilisé, circulant, trésorerie</div>
        </div>
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-500">PASSIF + RÉSULTAT NET</h3>
          <div className="mt-2 font-mono text-2xl font-semibold">{formatCentimesToMad(rollup.totalPassifCentimes)}</div>
          <div className="mt-1 text-xs text-slate-400">MAD — capitaux propres, dettes, résultat de l'exercice inclus</div>
        </div>
        <div className="card bg-[#141414] p-5 text-white" style={{ background: "#141414" }}>
          <h3 className="text-sm font-semibold text-lime-300">RÉSULTAT NET (CPC)</h3>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#d9ff3f]">{formatCentimesToMad(rollup.resultatNetCentimes)}</div>
          <div className="mt-1 text-xs text-slate-400">
            Exploitation {formatCentimesToMad(rollup.cpc.RESULTAT_EXPLOITATION)} · Courant {formatCentimesToMad(rollup.cpc.RESULTAT_COURANT)}
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-400">
        Équilibre vérifié : Actif − (Passif + Résultat) = {formatCentimesToMad(rollup.totalActifCentimes - rollup.totalPassifCentimes)} MAD
        {rollup.totalActifCentimes - rollup.totalPassifCentimes === 0 ? " ✓" : " — écart dû aux comptes hors mapping (classes 8)"}
      </p>
    </div>
  );
}
