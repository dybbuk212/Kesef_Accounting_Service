import { useState } from "react";
import { DEMO_ORG } from "../lib/demo-data";

export function LoginPage({ onLogin }: { onLogin: (name: string) => void }) {
  const [email, setEmail] = useState("comptable@atlas-negoce.ma");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("Yasmine Ramadan");

  return (
    <div className="bg-dots flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#141414] text-2xl font-black text-[#d9ff3f]">K</span>
          <span className="text-3xl font-bold tracking-tight">Kessef</span>
        </div>

        <form
          className="card p-7"
          onSubmit={(e) => { e.preventDefault(); onLogin(name || email.split("@")[0] || "Comptable"); }}
        >
          <h1 className="text-2xl font-bold">Bon retour</h1>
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

          <button type="submit" className="mt-6 w-full rounded-full bg-[#141414] py-3 text-sm font-semibold text-white hover:bg-black">
            Entrer dans Kessef
          </button>

          <div className="mt-4 rounded-2xl bg-[#eef9b8] px-4 py-3 text-[13px] text-slate-700">
            <strong>Démo :</strong> aucun serveur requis — cliquez simplement « Entrer ». Les données ci-dessous
            ({DEMO_ORG.legalName}, Tanger) sont fictives et tout reste dans votre navigateur.
          </div>
        </form>
        <p className="mt-4 text-center text-xs text-slate-400">
          FR · عربي · EN — direction RTL automatique en arabe (i18next).
        </p>
      </div>
    </div>
  );
}
