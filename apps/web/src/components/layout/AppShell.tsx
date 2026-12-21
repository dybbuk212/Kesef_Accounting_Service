import type { ReactNode } from "react";
import { DEMO_ORG } from "../../lib/demo-data";

export type PageKey = "dashboard" | "journal" | "banque" | "import" | "balance" | "grand-livre" | "comptes" | "edi";

const NAV: Array<{ key: PageKey; label: string }> = [
  { key: "dashboard", label: "Tableau de bord" },
  { key: "journal", label: "Journal" },
  { key: "banque", label: "Banque" },
  { key: "import", label: "Import Excel" },
  { key: "balance", label: "Balance" },
  { key: "grand-livre", label: "Grand Livre" },
  { key: "comptes", label: "Plan comptable" },
  { key: "edi", label: "Exports EDI" },
];

type Props = {
  page: PageKey;
  onNavigate: (p: PageKey) => void;
  children: ReactNode;
};

export function AppShell({ page, onNavigate, children }: Props) {
  return (
    <div className="bg-dots min-h-screen">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-5 sm:px-6">
        {/* Top bar — black pill nav, lime active item (reference design) */}
        <header className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 pr-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#141414] text-lg font-black text-[#d9ff3f]">K</span>
            <span className="text-[22px] font-bold tracking-tight">Kessef</span>
          </div>

          <nav className="mx-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-[28px] bg-[#141414] p-1.5 shadow-lg sm:rounded-full" aria-label="Principal">
            {NAV.map((item) => (
              <button
                key={item.key}
                onClick={() => onNavigate(item.key)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition sm:px-4 ${
                  page === item.key ? "bg-[#d9ff3f] text-[#141414]" : "text-slate-300 hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <button className="relative rounded-full p-2 text-slate-600 hover:bg-white" title="Notifications" aria-label="Notifications">
              🔔
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500" />
            </button>
            <button className="rounded-full p-2 text-slate-600 hover:bg-white" title="Paramètres" aria-label="Paramètres">⚙️</button>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d9ff3f] text-xs font-bold text-[#141414]" title="Y. Ramadan — Comptable">YR</div>
          </div>
        </header>

        <main className="mt-8">{children}</main>

        <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>Kessef — comptabilité marocaine (CGNC) · montants en centimes, jamais en flottants</span>
          <span>{DEMO_ORG.legalName} · ICE {DEMO_ORG.ice} · {DEMO_ORG.city}</span>
        </footer>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start gap-3">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-[#141414]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{subtitle}</p>}
      </div>
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </div>
  );
}

export function OrgPills() {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm">
        {DEMO_ORG.legalName} ▾
      </span>
      <span className="rounded-full bg-[#d9ff3f] px-3.5 py-1.5 text-[13px] font-semibold text-[#141414]">Maroc · MAD</span>
      <span className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm">Décembre 2026 ▾</span>
      <span className="ml-auto hidden text-right text-[13px] leading-tight text-slate-600 sm:block">
        <span className="font-semibold text-slate-800">21 déc. 2026</span>
        <br />Tanger · Afrique/Casablanca
      </span>
    </div>
  );
}
