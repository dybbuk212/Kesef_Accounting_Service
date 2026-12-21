import { useMemo, useState } from "react";
import { formatCentimesToMad } from "@kessef/ledger-engine";
import {
  AMORT_NATURES, buildAmortizationSchedule, computeBilan, computeLiasse, computeLiasse20, rollupStatements,
  tauxLineaireBp, type AccountMovement, type AmortisableAsset, type BilanRow, type Liasse20, type LiasseRow,
} from "@kessef/ma-cgnc";
import { accountBalances, ACCOUNTS, DEMO_ORG, type DemoEntry } from "../lib/demo-data";
import { PageHeader } from "../components/layout/AppShell";

const labelOf = (code: string) => ACCOUNTS.find((a) => a.code === code)?.labelFr ?? code;
const fmt = (n: number) => formatCentimesToMad(n);

function ActifTable({ rows }: { rows: BilanRow[] }) {
  const visible = rows.filter((r) => r.isTotal || (r.brutCentimes ?? 0) !== 0 || (r.amortProvCentimes ?? 0) !== 0);
  return (
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr className="text-[11px] uppercase tracking-wide text-slate-400">
          <th className="pb-2 pr-2 font-medium">Actif</th>
          <th className="pb-2 pr-2 text-right font-medium">Brut</th>
          <th className="pb-2 pr-2 text-right font-medium">Amort. & prov.</th>
          <th className="pb-2 text-right font-medium">Net</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {visible.map((r) => (
          <tr key={r.code} className={r.isTotal ? "border-t-2 border-slate-200 font-bold" : "border-t border-slate-100"}>
            <td className="py-1.5 pr-2 font-sans text-slate-600">{r.label}</td>
            <td className="py-1.5 pr-2 text-right">{r.isTotal || (r.brutCentimes ?? 0) ? fmt(r.brutCentimes ?? 0) : "—"}</td>
            <td className="py-1.5 pr-2 text-right">{r.isTotal || (r.amortProvCentimes ?? 0) ? fmt(r.amortProvCentimes ?? 0) : "—"}</td>
            <td className="py-1.5 text-right font-semibold">{fmt(r.netCentimes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PassifTable({ rows }: { rows: BilanRow[] }) {
  const visible = rows.filter((r) => r.isTotal || r.netCentimes !== 0);
  return (
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr className="text-[11px] uppercase tracking-wide text-slate-400">
          <th className="pb-2 pr-2 font-medium">Passif</th>
          <th className="pb-2 text-right font-medium">Montant</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {visible.map((r) => (
          <tr key={r.code} className={r.isTotal ? "border-t-2 border-slate-200 font-bold" : "border-t border-slate-100"}>
            <td className="py-1.5 pr-2 font-sans text-slate-600">{r.label}</td>
            <td className="py-1.5 text-right font-semibold">{fmt(r.netCentimes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LiasseLinesTable({ rows }: { rows: LiasseRow[] }) {
  const visible = rows.filter((r) => r.isTotal || r.amountCentimes !== 0);
  return (
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr className="text-[11px] uppercase tracking-wide text-slate-400">
          <th className="pb-2 pr-2 font-medium">Poste</th>
          <th className="pb-2 pr-2 text-right font-medium">Exercice</th>
          <th className="pb-2 text-right font-medium">Précédent</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {visible.map((r) => (
          <tr key={r.code} className={r.isTotal ? "border-t-2 border-slate-200 font-bold" : "border-t border-slate-100"}>
            <td className="py-1.5 pr-2 font-sans text-slate-600">{r.label}</td>
            <td className="py-1.5 pr-2 text-right">{fmt(r.amountCentimes)}</td>
            <td className="py-1.5 text-right text-slate-500">{r.previousAmountCentimes === null ? "—" : fmt(r.previousAmountCentimes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const madFr = (centimes: number) => (centimes / 100).toFixed(2).replace(".", ",");

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function downloadLiasseCsv(liasse20: Liasse20) {
  const csvCell = (v: string | number | null): string => {
    if (v === null) return "";
    const s = typeof v === "number" ? madFr(v) : v;
    return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const out: string[] = [];
  for (const s of liasse20.sheets) {
    out.push(s.title);
    out.push(s.headers.map(csvCell).join(";"));
    for (const row of s.rows) out.push(row.map(csvCell).join(";"));
    out.push("");
  }
  downloadBlob(new Blob(["\ufeff" + out.join("\n")], { type: "text/csv;charset=utf-8" }), `liasse-kessef-${liasse20.exercice}.csv`);
}

async function downloadLiasseExcel(liasse20: Liasse20) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Kessef";
  for (const s of liasse20.sheets) {
    const ws = wb.addWorksheet(s.name);
    ws.addRow([s.title]);
    ws.addRow(s.headers);
    for (const row of s.rows) ws.addRow(row.map((c) => (typeof c === "number" ? c / 100 : c)));
    ws.getColumn(1).width = 68;
    for (let i = 2; i <= s.headers.length; i++) ws.getColumn(i).width = 20;
    ws.getRow(1).font = { bold: true, size: 13 };
    ws.getRow(2).font = { bold: true };
  }
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `liasse-kessef-${liasse20.exercice}.xlsx`);
}

function AmortissementCalculator() {
  const [natureKey, setNatureKey] = useState("CORP_MOBILIER");
  const [prixMad, setPrixMad] = useState("120000");
  const [dateEntree, setDateEntree] = useState("2024-04-15");
  const [duree, setDuree] = useState(5);
  const [methode, setMethode] = useState<"lineaire" | "progressif">("lineaire");

  const nature = AMORT_NATURES.find((n) => n.key === natureKey) ?? AMORT_NATURES[0]!;
  const asset: AmortisableAsset = useMemo(() => ({
    code: `${nature.immoPrefix}5`,
    prixAcquisitionCentimes: Math.max(Math.round((Number(prixMad) || 0) * 100), 0),
    dateEntree, dureeAnnees: Math.max(Math.trunc(duree) || 1, 1), methode,
  }), [nature, prixMad, dateEntree, duree, methode]);
  const schedule = useMemo(() => buildAmortizationSchedule(asset), [asset]);

  const inputCls = "rounded-xl border border-slate-300 px-3 py-2 text-sm";
  return (
    <div className="card p-5">
      <h3 className="text-lg font-bold">Amortissements — calculateur (TAB 8 &amp; TAB 16)</h3>
      <p className="mt-1 text-sm text-slate-500">
        Linéaire = valeur à amortir ÷ durée, prorata du mois d'entrée la 1<sup>re</sup> année.
        Progressif = annuités croissantes 1·2·3…n. Dotation comptable : débit {nature.dotationAccountCode} / crédit {nature.amortAccountCode}.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">Nature (TAB 8)
          <select className={inputCls} value={natureKey} onChange={(e) => setNatureKey(e.target.value)}>
            {AMORT_NATURES.map((n) => <option key={n.key} value={n.key}>{n.label} ({n.dotationAccountCode}/{n.amortAccountCode})</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">Prix d'acquisition HT (MAD)
          <input className={inputCls} type="number" min="0" step="0.01" value={prixMad} onChange={(e) => setPrixMad(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">Date d'entrée
          <input className={inputCls} type="date" value={dateEntree} onChange={(e) => setDateEntree(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">Durée (années)
          <input className={inputCls} type="number" min="1" max="50" value={duree} onChange={(e) => setDuree(Number(e.target.value))} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">Méthode
          <select className={inputCls} value={methode} onChange={(e) => setMethode(e.target.value as "lineaire" | "progressif")}>
            <option value="lineaire">Linéaire</option>
            <option value="progressif">Progressif</option>
          </select>
        </label>
      </div>
      {methode === "lineaire" && (
        <p className="mt-2 text-xs text-slate-400">
          Taux linéaire : {(tauxLineaireBp(asset.dureeAnnees) / 100).toFixed(2).replace(".", ",")} % {nature.amortissable ? "" : "— nature non amortissable (dotation 0)"}
        </p>
      )}
      {schedule.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-[#eef9b8] px-4 py-3 text-sm text-slate-700">
          Aucun amortissement : cette nature n'est pas amortissable (terrains, immobilisations en cours) ou la valeur est nulle.
        </p>
      ) : (
        <div className="scroll-thin mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Exercice</th>
                <th className="pb-2 pr-3 text-right font-medium">Dotation (TAB 16 col.7)</th>
                <th className="pb-2 pr-3 text-right font-medium">Cumul amortissements</th>
                <th className="pb-2 text-right font-medium">Valeur nette comptable</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {schedule.map((r) => (
                <tr key={r.annee} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-semibold">{r.annee}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.dotationCentimes)}</td>
                  <td className="py-2 pr-3 text-right">{fmt(r.cumulCentimes)}</td>
                  <td className="py-2 text-right">{fmt(r.vncCentimes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function BalancePage({ entries }: { entries: DemoEntry[] }) {
  const balances = useMemo(() => accountBalances(entries), [entries]);
  const rollup = useMemo(() => rollupStatements(balances), [balances]);
  const bilan = useMemo(() => computeBilan(balances), [balances]);
  const liasse = useMemo(() => computeLiasse(balances), [balances]);
  const liasse20 = useMemo(() => {
    const movementsForYear = (y: number): AccountMovement[] => {
      const map = new Map<string, AccountMovement>();
      for (const e of entries.filter((x) => x.status === "posted" && x.entryDate.startsWith(String(y)))) {
        for (const l of e.lines) {
          const cur = map.get(l.accountCode) ?? { code: l.accountCode, debitCentimes: 0, creditCentimes: 0 };
          cur.debitCentimes += l.debitCentimes; cur.creditCentimes += l.creditCentimes;
          map.set(l.accountCode, cur);
        }
      }
      return [...map.values()];
    };
    return computeLiasse20({
      balances,
      previousBalances: accountBalances(entries.filter((e) => e.entryDate < "2026-01-01")),
      movements: movementsForYear(2026),
      previousMovements: movementsForYear(2025),
      exercice: 2026,
      options: { societe: DEMO_ORG.legalName, ice: DEMO_ORG.ice, identifiantFiscal: DEMO_ORG.identifiantFiscal },
    });
  }, [balances, entries]);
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
                <th className="pb-2 text-right font-medium">Débit</th>
                <th className="pb-2 text-right font-medium">Crédit</th>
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

      <div className="mt-6">
        <h2 className="text-2xl font-bold tracking-tight">Bilan — Liasse fiscale (Tableau n°1)</h2>
        <p className="mt-1 text-sm text-slate-500">
          Présentation officielle : Actif en <strong>Brut / Amortissements &amp; provisions / Net</strong> par nature
          (I immobilisé + II circulant + III trésorerie), Passif par masses. Calculé depuis la balance ci-dessus.
        </p>
        <div className="no-print mt-3 flex flex-wrap gap-2">
          <button onClick={() => void downloadLiasseExcel(liasse20)} className="rounded-full bg-[#141414] px-4 py-2 text-sm font-semibold text-white hover:bg-black">
            ⬇ Extraction liasse Excel — 20 tableaux (.xlsx)
          </button>
          <button onClick={() => downloadLiasseCsv(liasse20)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
            ⬇ Extraction CSV
          </button>
          <button onClick={() => window.print()} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
            🖨 Imprimer / PDF
          </button>
          <span className="self-center text-xs text-slate-400">Bilan complet + CPC + ESG/CAF — même calcul que l'API <span className="font-mono">GET /reports/liasse</span></span>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <ActifTable rows={bilan.actifRows} />
          </div>
          <div className="card p-5">
            <PassifTable rows={bilan.passifRows} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <span className="rounded-full bg-white px-3.5 py-1.5 font-mono shadow-sm">Total Actif net : <strong>{fmt(bilan.totalActifNetCentimes)}</strong></span>
          <span className="rounded-full bg-white px-3.5 py-1.5 font-mono shadow-sm">Total Passif : <strong>{fmt(bilan.totalPassifCentimes)}</strong></span>
          <span className={`rounded-full px-3.5 py-1.5 font-mono shadow-sm ${bilan.ecartEquilibreCentimes === 0 ? "bg-[#d9ff3f] font-semibold text-[#141414]" : "bg-white text-red-600"}`}>
            Écart d'équilibre : {fmt(bilan.ecartEquilibreCentimes)} {bilan.ecartEquilibreCentimes === 0 ? "✓" : ""}
          </span>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-3 text-base font-bold">CPC — Compte de produits et charges (Tableau n°2)</h3>
          <LiasseLinesTable rows={liasse.cpc.lines} />
        </div>
        <div className="card p-5">
          <h3 className="mb-3 text-base font-bold">E.S.G / Capacité d'autofinancement (Tableau n°5)</h3>
          <LiasseLinesTable rows={liasse.esg.lines} />
          <p className="mt-3 text-xs text-slate-400">
            Marge brute {fmt(liasse.esg.margeBruteCentimes)} · Valeur ajoutée {fmt(liasse.esg.valeurAjouteeCentimes)} · EBE {fmt(liasse.esg.ebeCentimes)} · CAF {fmt(liasse.esg.cafCentimes)}
          </p>
        </div>
      </div>

      <div className="mt-6">
        <AmortissementCalculator />
      </div>
    </div>
  );
}
