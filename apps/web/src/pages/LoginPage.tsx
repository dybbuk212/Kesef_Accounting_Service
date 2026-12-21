import { useState } from "react";
import { BadgeCheck, Moon, Sun } from "lucide-react";
import { DEMO_ORG } from "../lib/demo-data";
import { useTheme } from "../lib/theme";

const FEATURES = [
  "Plan comptable CGNC (116 comptes) + liasse 20 tableaux",
  "Écritures au clavier façon Libremen (JJMM, espace, « = »)",
  "Exports SIMPL-IS / SIMPL-TVA et rapprochement bancaire",
];

export function LoginPage({ onLogin }: { onLogin: (name: string) => void }) {
  const [email, setEmail] = useState("comptable@atlas-negoce.ma");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("Yasmine Ramadan");
  const { theme, toggle } = useTheme();

  return (
    <div className="bg-dots relative flex min-h-screen items-center justify-center px-4 py-8">
      <button
        onClick={toggle}
        className="absolute right-5 top-5 rounded-full border border-slate-100 bg-white p-2.5 text-slate-600 shadow-sm transition hover:text-slate-900"
        title={theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre"}
        aria-label="Basculer le thème clair/sombre"
      >
        {theme === "dark" ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
      </button>

      <div className="w-full max-w-3xl">
        <div className="mb-6 flex items-center justify-center gap-2.5">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy shadow-md">
            <img src="/logo.png" alt="Kessef" className="h-9 w-9 rounded-full object-cover" />
          </span>
          <span className="text-3xl font-extrabold tracking-tight text-slate-900">Kessef</span>
        </div>

        <div className="card grid overflow-hidden md:grid-cols-[1fr_1.15fr]">
          {/* Left navy panel */}
          <div className="relative hidden flex-col overflow-hidden bg-navy p-7 text-white md:flex">
            <span className="pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full bg-lime-brand/15" aria-hidden="true" />
            <span className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-fuchsia-500/20" aria-hidden="true" />
            <p className="relative text-[11px] font-bold uppercase tracking-[0.18em] text-lime-brand">Comptabilité marocaine</p>
            <h2 className="relative mt-3 text-[26px] font-extrabold leading-snug">
              La liasse complète, rapide comme le clavier.
            </h2>
            <ul className="relative mt-5 space-y-3">
              {FEATURES.map((f) => (
                <li key={f} className="flex items-start gap-2 text-[13px] font-medium text-white/85">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-lime-brand" /> {f}
                </li>
              ))}
            </ul>
            <p className="relative mt-auto pt-8 text-xs font-medium text-white/60">
              {DEMO_ORG.legalName} · {DEMO_ORG.city} · ICE {DEMO_ORG.ice}
            </p>
          </div>

          {/* Form panel */}
          <form
            className="p-7"
            onSubmit={(e) => { e.preventDefault(); onLogin(name || email.split("@")[0] || "Comptable"); }}
          >
            <h1 className="text-2xl font-extrabold text-slate-900">Bon retour</h1>
            <p className="mt-1 text-sm text-slate-500">
              Comptabilité marocaine — CGNC, TVA, SIMPL-IS/TVA. Session cookie HttpOnly en production.
            </p>

            <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium text-slate-600">
              Nom complet
              <input value={name} onChange={(e) => setName(e.target.value)}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" placeholder="Yasmine Ramadan" />
            </label>
            <label className="mt-4 flex flex-col gap-1.5 text-sm font-medium text-slate-600">
              Email professionnel
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" placeholder="vous@cabinet.ma" />
            </label>
            <label className="mt-4 flex flex-col gap-1.5 text-sm font-medium text-slate-600">
              Mot de passe
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" placeholder="••••••••••" />
            </label>

            <button type="submit" className="mt-6 w-full rounded-full bg-navy py-3 text-sm font-bold text-white shadow transition hover:brightness-150">
              Entrer dans Kessef
            </button>

            <div className="mt-4 rounded-2xl bg-lime-soft px-4 py-3 text-[13px] text-slate-700">
              <strong>Démo :</strong> aucun serveur requis — cliquez simplement « Entrer ». Les données ci-dessous
              ({DEMO_ORG.legalName}, Tanger) sont fictives et tout reste dans votre navigateur.
            </div>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">
          FR · عربي · EN — direction RTL automatique en arabe (i18next).
        </p>
      </div>
    </div>
  );
}
