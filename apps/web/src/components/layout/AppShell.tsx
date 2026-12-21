import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Bell, BookOpen, FileSpreadsheet, Landmark, LayoutGrid, ListTree, LogOut, Moon,
  NotebookTabs, Plus, Scale, Search, Send, Settings, Sun,
} from "lucide-react";
import { DEMO_ORG } from "../../lib/demo-data";
import { useTheme } from "../../lib/theme";

export type PageKey = "dashboard" | "journal" | "banque" | "import" | "balance" | "grand-livre" | "comptes" | "edi";

const NAV: Array<{ key: PageKey; label: string; icon: typeof LayoutGrid }> = [
  { key: "dashboard", label: "Tableau de bord", icon: LayoutGrid },
  { key: "journal", label: "Journal", icon: NotebookTabs },
  { key: "banque", label: "Banque", icon: Landmark },
  { key: "import", label: "Import Excel", icon: FileSpreadsheet },
  { key: "balance", label: "Balance", icon: Scale },
  { key: "grand-livre", label: "Grand Livre", icon: BookOpen },
  { key: "comptes", label: "Plan comptable", icon: ListTree },
  { key: "edi", label: "Exports EDI", icon: Send },
];

/** Small lime swoosh curve drawn under the active nav item (reference design). */
function LimeSwoosh() {
  return (
    <svg className="absolute -bottom-0.5 left-1/2 h-2.5 w-9 -translate-x-1/2" viewBox="0 0 36 10" fill="none" aria-hidden="true">
      <path d="M2 3 C 10 9, 26 9, 34 3" stroke="#c6f135" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

type Props = {
  page: PageKey;
  onNavigate: (p: PageKey) => void;
  onSignOut?: () => void;
  children: ReactNode;
};

export function AppShell({ page, onNavigate, onSignOut, children }: Props) {
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // Ctrl+Shift+F focuses the search pill (like the reference).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchRef.current?.focus();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const matches = useMemo(
    () => NAV.filter((n) => n.label.toLowerCase().includes(query.trim().toLowerCase())),
    [query],
  );

  const go = (key: PageKey) => {
    onNavigate(key);
    setPaletteOpen(false);
    setQuery("");
  };

  return (
    <div className="bg-dots min-h-screen">
      <div className="mx-auto max-w-7xl px-4 pb-20 pt-5 sm:px-6">
        {/* Top bar — logo, white pill nav with lime swoosh, search + actions */}
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex items-center gap-2.5 pr-1">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-navy shadow-md">
              <img src="/logo.png" alt="Kessef" className="h-8 w-8 rounded-full object-cover" />
            </span>
            <span className="text-[22px] font-extrabold tracking-tight text-slate-900">Kessef</span>
          </div>

          <nav
            className="order-3 flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-slate-100 bg-white p-1.5 shadow-[0_2px_18px_rgba(16,24,60,0.08)] lg:order-none lg:mx-auto"
            aria-label="Principal"
          >
            {NAV.map((item) => {
              const Icon = item.icon;
              const active = page === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => go(item.key)}
                  className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] transition sm:px-3.5 ${
                    active ? "font-bold text-slate-900" : "font-medium text-slate-500 hover:text-slate-900"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className={`h-4 w-4 ${active ? "text-[#7ba800]" : ""}`} strokeWidth={active ? 2.4 : 2} />
                  {item.label}
                  {active && <LimeSwoosh />}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2.5 lg:ml-0">
            {/* Search pill with page palette */}
            <div className="relative hidden md:block">
              <div className="flex w-60 items-center gap-2 rounded-full border border-slate-100 bg-white px-4 py-2 shadow-[0_2px_14px_rgba(16,24,60,0.06)] xl:w-72">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setPaletteOpen(true); }}
                  onFocus={() => setPaletteOpen(true)}
                  onBlur={() => window.setTimeout(() => setPaletteOpen(false), 120)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && matches[0]) go(matches[0].key);
                    if (e.key === "Escape") setPaletteOpen(false);
                  }}
                  placeholder="Rechercher"
                  className="w-full border-none bg-transparent text-sm outline-none"
                  style={{ background: "transparent", outline: "none" }}
                  aria-label="Rechercher une page"
                />
                <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold text-slate-400">
                  <kbd className="rounded-md border border-slate-200 px-1.5 py-0.5">Ctrl</kbd>
                  <kbd className="rounded-md border border-slate-200 px-1.5 py-0.5">Shift</kbd>
                  <kbd className="rounded-md border border-slate-200 px-1.5 py-0.5">F</kbd>
                </span>
              </div>
              {paletteOpen && (
                <div className="absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl">
                  {matches.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">Aucune page trouvée</p>}
                  {matches.map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.key}
                        onMouseDown={() => go(m.key)}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Icon className="h-4 w-4 text-slate-400" /> {m.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              onClick={toggle}
              className="rounded-full border border-slate-100 bg-white p-2.5 text-slate-600 shadow-sm transition hover:text-slate-900"
              title={theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre"}
              aria-label="Basculer le thème clair/sombre"
            >
              {theme === "dark" ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
            </button>
            <button
              onClick={() => go("balance")}
              className="relative rounded-full border border-slate-100 bg-white p-2.5 text-slate-600 shadow-sm transition hover:text-slate-900"
              title="Points à traiter"
              aria-label="Notifications — points à traiter"
            >
              <Bell className="h-4.5 w-4.5" />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
            </button>
            <button
              onClick={() => go("comptes")}
              className="hidden rounded-full border border-slate-100 bg-white p-2.5 text-slate-600 shadow-sm transition hover:text-slate-900 sm:block"
              title="Paramètres du plan comptable"
              aria-label="Paramètres"
            >
              <Settings className="h-4.5 w-4.5" />
            </button>

            {/* Avatar stack */}
            <div className="hidden items-center sm:flex" title="Yasmine Ramadan — Comptable">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-rose-400 text-xs font-bold text-white ring-2 ring-white">S</span>
              <span className="-ml-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 text-xs font-bold text-white ring-2 ring-white">M</span>
              <span className="-ml-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-lime-brand text-ink ring-2 ring-white">
                <Plus className="h-4 w-4" strokeWidth={3} />
              </span>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-navy text-xs font-bold text-white ring-2 ring-lime-brand/70" title="Yasmine Ramadan — Comptable">
              YR
            </div>
          </div>
        </header>

        <main className="mt-8">{children}</main>

        <footer className="mt-14 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>Kessef — comptabilité marocaine (CGNC) · montants en centimes, jamais en flottants</span>
          <span>{DEMO_ORG.legalName} · ICE {DEMO_ORG.ice} · {DEMO_ORG.city}</span>
        </footer>
      </div>

      {/* Floating user chip (bottom-left, like the reference) */}
      <div className="card fixed bottom-4 left-4 z-40 hidden items-center gap-3 rounded-full py-2 pl-2 pr-3 lg:flex">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-fuchsia-500 text-xs font-bold text-white">YR</span>
        <span className="leading-tight">
          <span className="block text-[13px] font-bold text-slate-900">Yasmine Ramadan</span>
          <span className="block text-[11px] font-medium text-slate-500">Comptable</span>
        </span>
        <button onClick={() => go("comptes")} className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900" title="Paramètres" aria-label="Paramètres">
          <Settings className="h-4 w-4" />
        </button>
        {onSignOut && (
          <button onClick={onSignOut} className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900" title="Se déconnecter" aria-label="Se déconnecter">
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start gap-3">
      <div>
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-500">{subtitle}</p>}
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
      <span className="rounded-full bg-lime-brand px-3.5 py-1.5 text-[13px] font-semibold text-ink">Maroc · MAD</span>
      <span className="rounded-full bg-white px-3.5 py-1.5 text-[13px] font-medium text-slate-700 shadow-sm">Décembre 2026 ▾</span>
      <span className="ml-auto hidden text-right text-[13px] leading-tight text-slate-500 sm:block">
        <span className="font-semibold text-slate-800">21 déc. 2026</span>
        <br />Tanger · Afrique/Casablanca
      </span>
    </div>
  );
}
