import { useMemo, useState } from "react";
import {
  ArrowRight, BadgeCheck, ChevronDown, ListChecks, PenLine, Plus, Wallet,
} from "lucide-react";
import { ATTENTION_ITEMS, DEMO_ORG, entryTotals, type DemoEntry } from "../lib/demo-data";
import type { PageKey } from "../components/layout/AppShell";

const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mad = (centimes: number) => `${nf2.format(centimes / 100)} MAD`;

const AVATAR_GRADIENTS = [
  "from-amber-300 to-rose-400",
  "from-sky-400 to-indigo-500",
  "from-emerald-300 to-teal-500",
  "from-violet-400 to-fuchsia-500",
];

function initialsOf(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "•";
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "•";
}

/** Tiny inline sparkline (SVG polyline), like the reference KPI cards. */
function Sparkline({ data, stroke = "#65a30d" }: { data: number[]; stroke?: string }) {
  const w = 84, h = 30, pad = 3;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const pts = data.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / Math.max(data.length - 1, 1);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-20" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Smooth SVG path through points (midpoint quadratics). */
function smoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 2) return "";
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i]!.x + pts[i + 1]!.x) / 2;
    const my = (pts[i]!.y + pts[i + 1]!.y) / 2;
    d += ` Q ${pts[i]!.x} ${pts[i]!.y} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  d += ` L ${pts[pts.length - 1]!.x} ${pts[pts.length - 1]!.y}`;
  return d;
}

type Props = {
  entries: DemoEntry[];
  onNavigate: (p: PageKey) => void;
};

export function DashboardPage({ entries, onNavigate }: Props) {
  const [month, setMonth] = useState("2026-12");

  const stats = useMemo(() => {
    const posted = entries.filter((e) => e.status === "posted");
    const drafts = entries.filter((e) => e.status === "draft");
    const totalDebitValidated = posted.reduce((s, e) => s + entryTotals(e).debit, 0);
    const draftTotal = drafts.reduce((s, e) => s + entryTotals(e).debit, 0);
    const draftLines = drafts.reduce((s, e) => s + e.lines.length, 0);
    const pctValidated = entries.length ? Math.round((posted.length / entries.length) * 100) : 100;

    // TVA du mois (SIMPL-TVA): 4455 facturée − 34552 récupérable (mouvements validés).
    let tvaFacturee = 0, tvaRecuperable = 0;
    for (const e of posted) {
      for (const l of e.lines) {
        if (l.accountCode.startsWith("4455")) tvaFacturee += l.creditCentimes - l.debitCentimes;
        if (l.accountCode.startsWith("34552")) tvaRecuperable += l.debitCentimes - l.creditCentimes;
      }
    }

    // Daily series 1→21 for sparklines / main chart.
    const dayOf = (e: DemoEntry) => Number(e.entryDate.slice(8, 10)) || 1;
    const cumDebit: number[] = [];
    const cumPct: number[] = [];
    let running = 0;
    for (let day = 1; day <= 21; day++) {
      running += posted.filter((e) => dayOf(e) === day).reduce((s, e) => s + entryTotals(e).debit, 0);
      cumDebit.push(running);
      const validated = posted.filter((e) => dayOf(e) <= day).length;
      cumPct.push(entries.length ? (validated / entries.length) * 100 : 100);
    }

    const recent = [...entries].sort((a, b) => b.entryDate.localeCompare(a.entryDate)).slice(0, 3);
    return { posted, drafts, totalDebitValidated, draftTotal, draftLines, pctValidated, tva: tvaFacturee - tvaRecuperable, cumDebit, cumPct, recent };
  }, [entries]);

  const todayLabel = new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .toUpperCase();

  // Main wave chart geometry (% validated cumulative by day).
  const chartPts = stats.cumPct.map((v, i) => ({
    x: 24 + (i * 512) / 20,
    y: 168 - (v / 100) * 132,
  }));

  const kpis = [
    {
      icon: Wallet, badge: "dark" as const, label: "Total Débit validé",
      value: mad(stats.totalDebitValidated),
      sub: `${stats.posted.length} écritures validées`,
      spark: stats.cumDebit, stroke: "#65a30d",
    },
    {
      icon: ListChecks, badge: "lime" as const, label: "Points à traiter",
      value: mad(stats.draftTotal),
      sub: `${stats.drafts.length} élément${stats.drafts.length > 1 ? "s" : ""} à valider`,
      spark: stats.cumPct.map((v) => 100 - v), stroke: "#db2777",
    },
    {
      icon: BadgeCheck, badge: "dark" as const, label: "Écritures validées",
      value: `${stats.pctValidated}%`,
      sub: `${stats.posted.length}/${entries.length} écritures`,
      spark: stats.cumPct, stroke: "#65a30d",
    },
    {
      icon: PenLine, badge: "lime" as const, label: "Brouillons",
      value: `${stats.drafts.length} — ${stats.draftLines} lignes`,
      sub: stats.drafts.length ? "en attente de validation" : "aucun brouillon",
      spark: stats.cumPct.map((v, i) => (i === 20 ? stats.draftLines : 0)), stroke: "#7c3aed",
    },
  ];

  return (
    <div>
      {/* Header: title + period · company · currency / month pill + CTA */}
      <div className="mb-6 flex flex-wrap items-start gap-3">
        <div>
          <h1 className="text-[34px] font-extrabold leading-tight tracking-tight text-slate-900">Tableau de bord</h1>
          <p className="mt-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {todayLabel} · {DEMO_ORG.legalName} · MAD
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2.5">
          <div className="relative">
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="appearance-none rounded-full border border-slate-100 bg-white py-2.5 pl-5 pr-10 text-sm font-semibold text-slate-800 shadow-[0_2px_14px_rgba(16,24,60,0.06)]"
              aria-label="Période"
            >
              <option value="2026-10">Octobre 2026</option>
              <option value="2026-11">Novembre 2026</option>
              <option value="2026-12">Décembre 2026</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          </div>
          <button
            onClick={() => onNavigate("journal")}
            className="flex items-center gap-1.5 rounded-full bg-lime-brand px-5 py-2.5 text-sm font-bold text-ink shadow-[0_4px_16px_rgba(140,190,20,0.35)] transition hover:brightness-95"
          >
            <Plus className="h-4 w-4" strokeWidth={3} /> Saisir une écriture
          </button>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="card flex items-start gap-3.5 p-5">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${kpi.badge === "dark" ? "bg-navy text-lime-brand" : "bg-lime-brand text-ink"}`}>
                <Icon className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold uppercase tracking-wide text-slate-400">{kpi.label}</p>
                <p className="mt-0.5 truncate text-[19px] font-extrabold text-slate-900">{kpi.value}</p>
                <p className="text-xs font-medium text-slate-500">{kpi.sub}</p>
              </div>
              <div className="hidden shrink-0 self-end sm:block">
                <Sparkline data={kpi.spark} stroke={kpi.stroke} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        {/* Gradient hero card — points à traiter + progression */}
        <section className="relative overflow-hidden rounded-[2rem] bg-[linear-gradient(115deg,#5b21b6_0%,#9333ea_45%,#ec4899_100%)] p-6 text-white shadow-[0_16px_40px_rgba(147,51,234,0.30)] sm:p-7 xl:col-span-2">
          <span className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/10" aria-hidden="true" />
          <span className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-black/10" aria-hidden="true" />

          <div className="relative flex flex-wrap items-start gap-4">
            <div>
              <p className="text-sm font-semibold text-white/80">Points à traiter</p>
              <p className="mt-1 text-[34px] font-extrabold leading-none">{mad(stats.draftTotal)}</p>
              <p className="mt-1.5 text-xs font-medium text-white/70">Total · {stats.drafts.length} brouillon{stats.drafts.length > 1 ? "s" : ""} non validé{stats.drafts.length > 1 ? "s" : ""}</p>
            </div>
            <div className="ml-auto text-right">
              <p className="text-sm font-semibold text-white/80">Progression</p>
              <p className="text-[28px] font-extrabold leading-none">{stats.pctValidated}%</p>
              <div className="ml-auto mt-2.5 h-1.5 w-44 overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-lime-brand transition-all" style={{ width: `${stats.pctValidated}%` }} />
              </div>
            </div>
          </div>

          <div className="relative mt-2">
            <svg viewBox="0 0 560 190" className="h-44 w-full" role="img" aria-label={`Progression des écritures validées : ${stats.pctValidated}%`}>
              <path d={smoothPath(chartPts)} fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.95" />
              {chartPts.map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={i % 5 === 0 ? 4.5 : 3} fill={i % 5 === 0 ? "#c6f135" : "#101736"} stroke="#ffffff" strokeWidth="1.2" />
              ))}
              <text x="520" y="52" textAnchor="end" fill="#ffffff" fontSize="34" fontWeight="800">{stats.pctValidated}%</text>
            </svg>
            <div className="flex justify-between px-1 text-[11px] font-semibold text-white/70">
              <span>01/12</span><span>05/12</span><span>09/12</span><span>13/12</span><span>17/12</span><span>21/12</span>
            </div>
          </div>

          <div className="relative mt-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-rose-400 text-xs font-bold text-white ring-2 ring-white/70">S</span>
              <span className="-ml-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 text-xs font-bold text-white ring-2 ring-white/70">M</span>
              <span className="mx-1.5 text-lg font-bold text-white/80">»</span>
              <button
                onClick={() => onNavigate("journal")}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-lime-brand text-ink shadow transition hover:brightness-95"
                title="Saisir une écriture"
                aria-label="Saisir une écriture"
              >
                <Plus className="h-4.5 w-4.5" strokeWidth={3} />
              </button>
            </div>
            <button onClick={() => onNavigate("journal")} className="ml-auto flex items-center gap-1.5 text-sm font-bold text-white transition hover:gap-2.5">
              Voir les détails <ArrowRight className="h-4 w-4" strokeWidth={2.6} />
            </button>
          </div>
        </section>

        {/* Right column: TVA forecast + activity */}
        <div className="flex flex-col gap-4">
          <section className="card p-6">
            <div className="flex items-start gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">Prévision TVA</h2>
                <p className="text-[13px] font-medium text-slate-500">TVA décembre · SIMPL-TVA</p>
                <p className="text-[13px] font-medium text-slate-400">À déclarer avant le 31/12</p>
              </div>
              <p className="ml-auto text-right text-xl font-extrabold text-slate-900">{mad(stats.tva)}</p>
            </div>
            <svg viewBox="0 0 320 118" className="mt-2 w-full" role="img" aria-label="Échéancier TVA de juillet à décembre">
              {[128, 100, 72, 44].map((r, i) => (
                <path
                  key={r}
                  d={`M ${160 - r} 92 A ${r} ${r} 0 0 1 ${160 + r} 92`}
                  fill="none"
                  stroke={i % 2 ? "#cbd5e1" : "#94a3b8"}
                  strokeWidth="2"
                  strokeDasharray={i === 1 ? "5 5" : undefined}
                />
              ))}
              {["Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."].map((m, i) => {
                const x = 52 + i * 43;
                const active = m === "Oct.";
                return (
                  <g key={m}>
                    <circle cx={x} cy={92} r={active ? 6 : 4} fill={active ? "#c6f135" : "#94a3b8"} stroke={active ? "#101736" : "none"} strokeWidth="1.5" />
                    <text x={x} y={112} textAnchor="middle" fontSize="10" fontWeight="600" fill={active ? "#101736" : "#94a3b8"}>{m}</text>
                  </g>
                );
              })}
            </svg>
            <button onClick={() => onNavigate("edi")} className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-800 transition hover:gap-2.5">
              Générer le fichier SIMPL-TVA <ArrowRight className="h-4 w-4" strokeWidth={2.6} />
            </button>
          </section>

          <section className="card flex-1 p-6">
            <h2 className="text-lg font-extrabold text-slate-900">Activité</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {stats.recent.map((e, i) => {
                const label = e.lines[0]?.label ?? e.reference ?? "Écriture";
                return (
                  <li key={e.id}>
                    <button onClick={() => onNavigate("journal")} className="flex w-full items-center gap-3 py-3 text-left">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}`}>
                        {initialsOf(label)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-800">{e.pieceNumber} — {label}</span>
                        <span className="block text-xs font-medium text-slate-500">
                          {e.status === "draft" ? "Écriture en brouillon" : "Écriture validée"} · {e.entryDate}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-slate-900">{mad(entryTotals(e).debit)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        {/* Attention detail list (under the gradient card) */}
        <section className="card p-6 xl:col-span-2">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">Points à traiter — détail</h2>
            <span className="rounded-full bg-lime-brand px-2.5 py-0.5 text-xs font-bold text-ink">{ATTENTION_ITEMS.length} éléments</span>
            <button onClick={() => onNavigate("balance")} className="ml-auto flex items-center gap-1.5 text-sm font-bold text-slate-700 transition hover:gap-2.5">
              Ouvrir la balance <ArrowRight className="h-4 w-4" strokeWidth={2.6} />
            </button>
          </div>
          <ul className="mt-2 divide-y divide-slate-100">
            {ATTENTION_ITEMS.map((item, i) => (
              <li key={item.id} className="flex items-center gap-3 py-3.5">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length]}`}>
                  {initialsOf(item.title)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-800">{item.title}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${item.severity === "high" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                      {item.severity === "high" ? "Haute priorité" : "À suivre"} · {item.foundBy}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[13px] text-slate-500">{item.detail}</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-slate-900">{mad(item.amountCentimes)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
