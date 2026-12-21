import { useMemo, useState } from "react";
import { ACCOUNTS } from "../lib/demo-data";
import { bilanLineFor } from "@kessef/ma-cgnc";
import { PageHeader } from "../components/layout/AppShell";

const CLASS_LABELS: Record<number, string> = {
  1: "Financement permanent", 2: "Actif immobilisé", 3: "Actif circulant (hors trésorerie)",
  4: "Passif circulant (hors trésorerie)", 5: "Trésorerie", 6: "Charges", 7: "Produits", 8: "Résultats (résumé)",
};

export function ChartOfAccountsPage() {
  const [query, setQuery] = useState("");
  const [cls, setCls] = useState<number | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ACCOUNTS.filter((a) =>
      (cls === null || a.cgncClass === cls) &&
      (!q || a.code.includes(q) || a.labelFr.toLowerCase().includes(q)),
    );
  }, [query, cls]);

  return (
    <div>
      <PageHeader
        title="Plan comptable CGNC"
        subtitle="Le référentiel marocain extrait de winner-compta-maroc et nettoyé en TypeScript (packages/ma-cgnc). Les comptes de classe 8 sont des comptes de résumé : saisie directe bloquée."
        right={
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher (3421, TVA, clients…)"
            className="w-64 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm shadow-sm" />
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <button onClick={() => setCls(null)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${cls === null ? "bg-[#141414] text-white" : "bg-white text-slate-600 shadow-sm"}`}>
          Toutes les classes ({ACCOUNTS.length})
        </button>
        {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => (
          <button key={c} onClick={() => setCls(c)} className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${cls === c ? "bg-[#d9ff3f] text-[#141414]" : "bg-white text-slate-600 shadow-sm"}`}>
            {c} · {CLASS_LABELS[c]}
          </button>
        ))}
      </div>

      <div className="card p-5">
        <div className="scroll-thin max-h-[560px] overflow-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="sticky top-0 bg-white">
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Code</th>
                <th className="pb-2 pr-3 font-medium">Libellé</th>
                <th className="pb-2 pr-3 font-medium">Classe</th>
                <th className="pb-2 pr-3 font-medium">Sens normal</th>
                <th className="pb-2 pr-3 font-medium">TVA</th>
                <th className="pb-2 pr-3 font-medium">Lettrable</th>
                <th className="pb-2 font-medium">États financiers</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.code} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-mono font-semibold">{a.code}</td>
                  <td className="py-2 pr-3">{a.labelFr}{a.labelAr ? <span className="text-slate-400"> · {a.labelAr}</span> : null}</td>
                  <td className="py-2 pr-3"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium">{a.cgncClass}</span></td>
                  <td className="py-2 pr-3 text-slate-500">{a.normalSide === "debit" ? "Débit" : "Crédit"}</td>
                  <td className="py-2 pr-3 font-mono text-slate-500">{a.vatRateBp != null ? `${a.vatRateBp / 100}%` : "—"}</td>
                  <td className="py-2 pr-3">{a.isReconcilable ? <span className="font-medium text-emerald-700">Oui</span> : <span className="text-slate-300">—</span>}</td>
                  <td className="py-2">
                    {a.allowDirectPosting
                      ? <span className="font-mono text-[11px] text-slate-500">{bilanLineFor(a.code) ?? "CPC"}</span>
                      : <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">Saisie bloquée</span>}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-slate-400">Aucun compte ne correspond à la recherche.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
