import { formatCentimesToMad } from "@kessef/ledger-engine";
import { ATTENTION_ITEMS, entryTotals, type DemoEntry } from "../lib/demo-data";
import { OrgPills, PageHeader, type PageKey } from "../components/layout/AppShell";

type Props = { entries: DemoEntry[]; onNavigate: (p: PageKey) => void };

function Kpi({ value, label, icon }: { value: string; label: string; icon: string }) {
  return (
    <div className="card flex items-start justify-between gap-3 p-6">
      <div>
        <div className="text-[34px] font-semibold leading-none tracking-tight text-[#141414]">{value}</div>
        <div className="mt-2.5 text-[13px] text-slate-500">{label}</div>
      </div>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#141414] text-lg text-white">{icon}</span>
    </div>
  );
}

export function DashboardPage({ entries, onNavigate }: Props) {
  const posted = entries.filter((e) => e.status === "posted");
  const drafts = entries.filter((e) => e.status === "draft");
  const lineCount = entries.reduce((s, e) => s + e.lines.length, 0);
  const totalDebit = posted.reduce((s, e) => s + entryTotals(e).debit, 0);
  const pct = entries.length ? Math.round((posted.length / entries.length) * 100) : 0;

  return (
    <div>
      <PageHeader
        title="Tableau de bord"
        subtitle="Au Maroc, une écriture ne peut être validée que si Débit = Crédit au centime près. Kessef bloque les déséquilibres avant même l'enregistrement — comme le trigger SQLite en base."
      />
      <OrgPills />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Kpi value={String(lineCount)} label="Lignes d'écritures dans les livres" icon="▤" />
        <Kpi value={`${posted.length} (${pct}%)`} label="Écritures validées (postées)" icon="✓" />
        <Kpi value={String(drafts.length)} label="Brouillons en attente de validation" icon="⚠" />
        <Kpi value={formatCentimesToMad(totalDebit)} label="Total Débit validé (MAD)" icon="◉" />
        <Kpi value={formatCentimesToMad(ATTENTION_ITEMS.reduce((s, a) => s + a.amountCentimes, 0))} label="Montant des points à traiter (MAD)" icon="◎" />
        <Kpi value="11 sec" label="Saisie d'une écriture équilibrée au clavier" icon="◷" />
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-full bg-[#e9ff9a] px-5 py-3 text-sm font-medium text-slate-800">
        <span>✦</span>
        <span>Faite à la main, cette clôture mensuelle prendrait environ 6 heures. Avec les raccourcis JJMM + Espace + « = », elle prend quelques minutes.</span>
        <button onClick={() => onNavigate("journal")} className="ml-auto shrink-0 rounded-full bg-[#141414] px-4 py-1.5 text-[13px] font-semibold text-white">
          Saisir une écriture
        </button>
      </div>

      <section className="card mt-5 p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">Points à traiter</h2>
          <span className="text-xs text-slate-400">3 éléments</span>
          <span className="rounded-full bg-[#d9ff3f] px-2.5 py-0.5 text-[11px] font-semibold">Trouvés par Kessef</span>
          <span className="ml-auto text-xs text-slate-500">✓ Approuver · ✎ Corriger · ◉ Assigner</span>
        </div>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Élément</th>
                <th className="pb-2 pr-3 font-medium">Montant MAD</th>
                <th className="pb-2 pr-3 font-medium">Ce que Kessef a trouvé</th>
                <th className="pb-2 pr-3 font-medium">Correction suggérée</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {ATTENTION_ITEMS.map((a) => (
                <tr key={a.id} className={a.severity === "high" ? "border-t border-[#eef9b8] bg-[#f7ffd9]" : "border-t border-slate-100"}>
                  <td className="py-2.5 pr-3 font-medium">{a.severity === "high" ? "● " : "○ "}{a.title}</td>
                  <td className="py-2.5 pr-3 font-mono">{formatCentimesToMad(a.amountCentimes)}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{a.detail}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{a.suggestedFix}</td>
                  <td className="py-2.5 text-right text-slate-400">✓ ✎ ◉</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Détectés par : lettrage des comptes 3421/4411, brouillons non validés, et préparation SIMPL-TVA (4455 − 34551/34552).
        </p>
      </section>
    </div>
  );
}
