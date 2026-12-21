import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Printer, Search, Trash2 } from "lucide-react";
import {
  PRIMES_CATALOG, buildPayrollJournalLines, computePayroll,
  type PayrollPrimeCatalogEntry, type PayrollPrimeInput,
} from "@kessef/ma-payroll";
import { DEMO_ORG, type DemoEntry } from "../lib/demo-data";
import { PageHeader, type PageKey } from "../components/layout/AppShell";

const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mad = (centimes: number) => `${nf2.format(centimes / 100)} MAD`;
const toCentimes = (v: string) => Math.round((Number(v.replace(",", ".")) || 0) * 100);

const STEPS = ["Société", "Employé", "Primes", "Déductions", "Bulletin"] as const;
const MONTHS_FR = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

const inputCls = "w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[13px] font-medium text-slate-600">
      {label}
      {children}
    </label>
  );
}

type AddedPrime = PayrollPrimeInput & { key: number };

type Props = {
  onPosted: (e: DemoEntry) => void;
  onNavigate: (p: PageKey) => void;
};

export function PayrollPage({ onPosted, onNavigate }: Props) {
  const [step, setStep] = useState(0);

  // Étape 1 — Société (pré-remplie avec l'organisation démo)
  const [company, setCompany] = useState({
    raisonSociale: DEMO_ORG.legalName,
    ice: DEMO_ORG.ice,
    if_: DEMO_ORG.identifiantFiscal,
    rc: `${DEMO_ORG.rcNumber} ${DEMO_ORG.rcCity}`,
    cnssEmployeur: "—",
    adresse: DEMO_ORG.city,
    moisPaiement: "2026-12",
  });

  // Étape 2 — Employé (valeurs par défaut du programme source)
  const [employee, setEmployee] = useState({
    nom: "EL AOUINA",
    prenom: "Haytam",
    matricule: "003",
    dateEmbauche: "2021-03-01",
    cnssSalarie: "",
    mutuelle: "",
    situationFamiliale: "Marié(e)",
    nbEnfants: "2",
    cadre: "Employé",
    typeSalaire: "Mensuel",
    salaireBase: "8000",
    tauxHoraire: "",
    heuresMensuelles: "",
  });

  // Étape 3 — Primes
  const [primeQuery, setPrimeQuery] = useState("");
  const [selectedPrime, setSelectedPrime] = useState<PayrollPrimeCatalogEntry | null>(null);
  const [primeAmount, setPrimeAmount] = useState("");
  const [addedPrimes, setAddedPrimes] = useState<AddedPrime[]>([]);

  // Étape 4 — Déductions
  const [creditLogementMensuel, setCreditLogementMensuel] = useState("");
  const [retraiteComplementaire, setRetraiteComplementaire] = useState("");

  const [postedConfirmation, setPostedConfirmation] = useState<string | null>(null);

  const salaireBaseCentimes = toCentimes(employee.salaireBase);
  const result = useMemo(
    () => computePayroll({
      salaireBaseCentimes,
      primes: addedPrimes,
      nbEnfants: Number(employee.nbEnfants) || 0,
      dateEmbauche: employee.dateEmbauche || undefined,
      creditLogementMensuelCentimes: toCentimes(creditLogementMensuel),
      retraiteComplementaireCentimes: toCentimes(retraiteComplementaire),
    }),
    [salaireBaseCentimes, addedPrimes, employee.nbEnfants, employee.dateEmbauche, creditLogementMensuel, retraiteComplementaire],
  );

  const primeSuggestions = useMemo(() => {
    const q = primeQuery.trim().toLowerCase();
    const pool = q ? PRIMES_CATALOG.filter((p) => p.name.toLowerCase().includes(q)) : PRIMES_CATALOG.slice(0, 8);
    return pool.slice(0, 8);
  }, [primeQuery]);

  const addPrime = () => {
    if (!selectedPrime) return;
    const amount = toCentimes(primeAmount);
    if (amount <= 0) return;
    setAddedPrimes((prev) => [...prev, {
      key: Date.now() + prev.length,
      name: selectedPrime.name,
      amountCentimes: amount,
      exonereeCNSS: selectedPrime.exonereeCNSS,
      exonereeIR: selectedPrime.exonereeIR,
    }]);
    setPrimeAmount("");
    setSelectedPrime(null);
    setPrimeQuery("");
  };

  const [yearStr, monthStr] = company.moisPaiement.split("-");
  const moisLabel = `${MONTHS_FR[(Number(monthStr) || 1) - 1]} ${yearStr}`;
  const employeeFullName = `${employee.prenom} ${employee.nom}`.trim();

  const postToJournal = () => {
    const entryId = crypto.randomUUID();
    const lines = buildPayrollJournalLines(result, employeeFullName);
    const entry: DemoEntry = {
      id: entryId,
      journalCode: "OD",
      pieceNumber: `PAIE-${company.moisPaiement}`,
      entryDate: `${company.moisPaiement}-${String(new Date(Number(yearStr), Number(monthStr), 0).getDate()).padStart(2, "0")}`,
      reference: `Paie ${moisLabel}`,
      status: "posted",
      lines: lines.map((l, i) => ({ id: `${entryId}-l${i}`, ...l })),
    };
    onPosted(entry);
    setPostedConfirmation(entry.pieceNumber);
  };

  const canContinue = step !== 1 || salaireBaseCentimes > 0;

  return (
    <div>
      <PageHeader
        title="Gestion de la paie"
        subtitle="Assistant de paie marocaine 2026 (CNSS 4,48 % plafonnée, AMO 2,26 %, frais professionnels 20 %, barème IR) — le bulletin généré se comptabilise en un clic dans le journal (6171 / 4211 / 4441 / 44525)."
      />

      {/* Step progress */}
      <div className="no-print mb-5 flex flex-wrap items-center gap-1.5">
        {STEPS.map((label, i) => {
          const state = i < step ? "done" : i === step ? "active" : "todo";
          return (
            <div key={label} className="flex items-center gap-1.5">
              <button
                onClick={() => i < step && setStep(i)}
                className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                  state === "active" ? "bg-navy text-white" : state === "done" ? "bg-lime-brand text-ink hover:brightness-95" : "bg-white text-slate-500 shadow-sm"
                }`}
              >
                <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${state === "active" ? "bg-lime-brand text-ink" : state === "done" ? "bg-ink text-lime-brand" : "bg-slate-100 text-slate-500"}`}>
                  {state === "done" ? <Check className="h-3 w-3" strokeWidth={3.5} /> : i + 1}
                </span>
                {label}
              </button>
              {i < STEPS.length - 1 && <span className="h-px w-4 bg-slate-300" aria-hidden="true" />}
            </div>
          );
        })}
      </div>

      <div className="card p-6 sm:p-7">
        {step === 0 && (
          <div className="no-print">
            <h2 className="text-lg font-bold text-slate-900">1 · Informations de la société</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Raison sociale"><input className={inputCls} value={company.raisonSociale} onChange={(e) => setCompany({ ...company, raisonSociale: e.target.value })} placeholder="Ex: SOCIÉTÉ ATLAS SARL" /></Field>
              <Field label="ICE (15 chiffres)"><input className={inputCls} value={company.ice} onChange={(e) => setCompany({ ...company, ice: e.target.value })} placeholder="002949681000075" /></Field>
              <Field label="Identifiant fiscal"><input className={inputCls} value={company.if_} onChange={(e) => setCompany({ ...company, if_: e.target.value })} placeholder="123901" /></Field>
              <Field label="Registre de commerce"><input className={inputCls} value={company.rc} onChange={(e) => setCompany({ ...company, rc: e.target.value })} placeholder="51609669" /></Field>
              <Field label="N° CNSS employeur"><input className={inputCls} value={company.cnssEmployeur} onChange={(e) => setCompany({ ...company, cnssEmployeur: e.target.value })} placeholder="2934290" /></Field>
              <Field label="Adresse"><input className={inputCls} value={company.adresse} onChange={(e) => setCompany({ ...company, adresse: e.target.value })} placeholder="15 Rue Senhaja, Tanger" /></Field>
              <Field label="Mois de paiement">
                <select className={inputCls} value={company.moisPaiement} onChange={(e) => setCompany({ ...company, moisPaiement: e.target.value })}>
                  {MONTHS_FR.map((m, i) => (
                    <option key={m} value={`2026-${String(i + 1).padStart(2, "0")}`}>{m} 2026</option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="no-print">
            <h2 className="text-lg font-bold text-slate-900">2 · Informations de l'employé</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Nom"><input className={inputCls} value={employee.nom} onChange={(e) => setEmployee({ ...employee, nom: e.target.value })} placeholder="EL AOUINA" /></Field>
              <Field label="Prénom"><input className={inputCls} value={employee.prenom} onChange={(e) => setEmployee({ ...employee, prenom: e.target.value })} placeholder="Haytam" /></Field>
              <Field label="Matricule"><input className={inputCls} value={employee.matricule} onChange={(e) => setEmployee({ ...employee, matricule: e.target.value })} placeholder="003" /></Field>
              <Field label="Date d'embauche"><input type="date" className={inputCls} value={employee.dateEmbauche} onChange={(e) => setEmployee({ ...employee, dateEmbauche: e.target.value })} /></Field>
              <Field label="N° CNSS salarié"><input className={inputCls} value={employee.cnssSalarie} onChange={(e) => setEmployee({ ...employee, cnssSalarie: e.target.value })} placeholder="172314911" /></Field>
              <Field label="Mutuelle"><input className={inputCls} value={employee.mutuelle} onChange={(e) => setEmployee({ ...employee, mutuelle: e.target.value })} placeholder="189748530" /></Field>
              <Field label="Situation familiale">
                <select className={inputCls} value={employee.situationFamiliale} onChange={(e) => setEmployee({ ...employee, situationFamiliale: e.target.value })}>
                  <option>Célibataire</option>
                  <option>Marié(e)</option>
                  <option>Divorcé(e)</option>
                  <option>Veuf/Veuve</option>
                </select>
              </Field>
              <Field label="Nombre d'enfants à charge"><input type="number" min="0" className={inputCls} value={employee.nbEnfants} onChange={(e) => setEmployee({ ...employee, nbEnfants: e.target.value })} /></Field>
              <Field label="Catégorie / cadre"><input className={inputCls} value={employee.cadre} onChange={(e) => setEmployee({ ...employee, cadre: e.target.value })} placeholder="Manager Senior" /></Field>
              <Field label="Type de salaire">
                <select className={inputCls} value={employee.typeSalaire} onChange={(e) => setEmployee({ ...employee, typeSalaire: e.target.value })}>
                  <option>Mensuel</option>
                  <option>Horaire</option>
                </select>
              </Field>
              <Field label="Salaire de base (MAD)"><input inputMode="decimal" className={inputCls} value={employee.salaireBase} onChange={(e) => setEmployee({ ...employee, salaireBase: e.target.value })} placeholder="5600" /></Field>
              {employee.typeSalaire === "Horaire" && (
                <>
                  <Field label="Taux horaire (MAD)"><input inputMode="decimal" className={inputCls} value={employee.tauxHoraire} onChange={(e) => setEmployee({ ...employee, tauxHoraire: e.target.value })} placeholder="1.5" /></Field>
                  <Field label="Heures mensuelles"><input inputMode="decimal" className={inputCls} value={employee.heuresMensuelles} onChange={(e) => setEmployee({ ...employee, heuresMensuelles: e.target.value })} /></Field>
                </>
              )}
            </div>
            <p className="mt-4 rounded-2xl bg-lime-soft px-4 py-3 text-[13px] text-slate-700">
              Ancienneté calculée automatiquement : <strong>{result.ancienneteAns} an(s)</strong> → prime d'ancienneté{" "}
              <strong>{mad(result.primeAncienneteCentimes)}</strong> ({(result.ancienneteBp / 100).toLocaleString("fr-FR")}% du salaire de base), ajoutée au brut à l'étape Primes.
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="no-print">
            <h2 className="text-lg font-bold text-slate-900">3 · Primes et indemnités</h2>
            <p className="mt-1 text-sm text-slate-500">Catalogue de 95 primes marocaines 2026 — les exonérations CNSS/IR sont appliquées automatiquement au calcul.</p>
            <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_220px_auto]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className={`${inputCls} pl-10`} value={primeQuery} onChange={(e) => { setPrimeQuery(e.target.value); setSelectedPrime(null); }} placeholder="Rechercher une prime..." />
                {primeQuery && primeSuggestions.length > 0 && (
                  <div className="absolute z-20 mt-1.5 max-h-64 w-full overflow-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    {primeSuggestions.map((p) => (
                      <button key={p.name} type="button" onClick={() => { setSelectedPrime(p); setPrimeQuery(p.name); }}
                        className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-50">
                        <span className="font-medium text-slate-800">{p.name}</span>
                        <span className="block text-[11px] text-slate-400">
                          Plafond : {String(p.plafond)}{p.par ? ` / ${p.par}` : ""} · {p.exonereeCNSS ? "Exo CNSS" : "Soumis CNSS"} · {p.exonereeIR ? "Exo IR" : "Soumis IR"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input inputMode="decimal" className={inputCls} value={primeAmount} onChange={(e) => setPrimeAmount(e.target.value)} placeholder="Montant (MAD)" />
              <button type="button" onClick={addPrime} disabled={!selectedPrime || toCentimes(primeAmount) <= 0}
                className="rounded-full bg-navy px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-150 disabled:opacity-40">
                + Ajouter
              </button>
            </div>

            <ul className="mt-4 divide-y divide-slate-100">
              {result.primeAncienneteCentimes > 0 && (
                <li className="flex items-center gap-3 py-3">
                  <span className="flex-1">
                    <span className="text-sm font-semibold text-slate-800">Prime d'ancienneté ({result.ancienneteAns} ans)</span>
                    <span className="block text-[11px] text-slate-400">Automatique · Soumis CNSS · Soumis IR</span>
                  </span>
                  <span className="font-mono text-sm font-semibold">{mad(result.primeAncienneteCentimes)}</span>
                </li>
              )}
              {addedPrimes.map((p) => (
                <li key={p.key} className="flex items-center gap-3 py-3">
                  <span className="flex-1">
                    <span className="text-sm font-semibold text-slate-800">{p.name}</span>
                    <span className="block text-[11px] text-slate-400">
                      {p.exonereeCNSS ? "Exonérée CNSS" : "Soumise CNSS"} · {p.exonereeIR ? "Exonérée IR" : "Soumise IR"}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-semibold">{mad(p.amountCentimes)}</span>
                  <button type="button" onClick={() => setAddedPrimes((prev) => prev.filter((x) => x.key !== p.key))}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600" title="Retirer la prime" aria-label="Retirer la prime">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
              {addedPrimes.length === 0 && result.primeAncienneteCentimes === 0 && (
                <li className="py-3 text-sm text-slate-400">Aucune prime ajoutée — le brut sera égal au salaire de base.</li>
              )}
            </ul>
          </div>
        )}

        {step === 3 && (
          <div className="no-print">
            <h2 className="text-lg font-bold text-slate-900">4 · Déductions et retenues</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Intérêts crédit logement — part mensuelle déductible (MAD)">
                <input inputMode="decimal" className={inputCls} value={creditLogementMensuel} onChange={(e) => setCreditLogementMensuel(e.target.value)} placeholder="0,00" />
              </Field>
              <Field label="Retraite complémentaire mensuelle (MAD)">
                <input inputMode="decimal" className={inputCls} value={retraiteComplementaire} onChange={(e) => setRetraiteComplementaire(e.target.value)} placeholder="0,00" />
              </Field>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                { label: "CNSS Salarié (4,48 %)", value: result.cnssSalarieCentimes },
                { label: "AMO Salarié (2,26 %)", value: result.amoSalarieCentimes },
                { label: "Total Retenues Sociales", value: result.totalCotisationsSalarieCentimes },
              ].map((r) => (
                <div key={r.label} className="rounded-2xl bg-slate-50 px-4 py-3">
                  <p className="text-[12px] font-medium text-slate-500">{r.label}</p>
                  <p className="mt-0.5 font-mono text-base font-bold text-slate-900">{mad(r.value)}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-400">
              Frais professionnels déduits : {mad(result.fraisProCentimes)} (20 % plafonné à 2 916,67 MAD) · Charges de famille : {mad(result.deductionFamilialeCentimes)} · RNI mensuel : {mad(result.rniMensuelCentimes)}.
            </p>
          </div>
        )}

        {step === 4 && (
          <div>
            <div className="no-print mb-4 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">5 · Bulletin de paie — {moisLabel}</h2>
              <span className="ml-auto flex gap-2">
                <button type="button" onClick={() => window.print()}
                  className="flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                  <Printer className="h-4 w-4" /> Imprimer / PDF
                </button>
                <button type="button" onClick={postToJournal} disabled={postedConfirmation !== null}
                  className="flex items-center gap-1.5 rounded-full bg-lime-brand px-4 py-2 text-sm font-bold text-ink transition hover:brightness-95 disabled:opacity-60">
                  <Check className="h-4 w-4" strokeWidth={3} /> {postedConfirmation ? "Comptabilisée ✓" : "Comptabiliser dans le journal"}
                </button>
              </span>
            </div>
            {postedConfirmation && (
              <div className="no-print mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-lime-soft px-4 py-3 text-sm font-medium text-slate-800">
                <span>Écriture <strong className="font-mono">{postedConfirmation}</strong> comptabilisée (6171 / 4211 / 4441 / 44525, équilibrée).</span>
                <button type="button" onClick={() => onNavigate("journal")} className="ml-auto flex items-center gap-1 font-bold hover:gap-2">
                  Voir dans le Journal <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Bulletin (zone imprimable) */}
            <div className="rounded-2xl border border-slate-200 p-6">
              <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-base font-extrabold text-slate-900">{company.raisonSociale}</p>
                  <p className="text-xs text-slate-500">
                    ICE {company.ice} · IF {company.if_} · RC {company.rc} · CNSS {company.cnssEmployeur}<br />
                    {company.adresse}
                  </p>
                </div>
                <div className="ml-auto text-right">
                  <p className="text-sm font-bold uppercase tracking-wide text-slate-700">Bulletin de paie</p>
                  <p className="text-xs text-slate-500">{moisLabel}</p>
                </div>
              </div>
              <div className="grid gap-2 border-b border-slate-200 py-3 text-[13px] sm:grid-cols-3">
                <p><span className="text-slate-400">Salarié : </span><strong>{employeeFullName}</strong></p>
                <p><span className="text-slate-400">Matricule : </span>{employee.matricule}</p>
                <p><span className="text-slate-400">Embauche : </span>{employee.dateEmbauche}</p>
                <p><span className="text-slate-400">Catégorie : </span>{employee.cadre}</p>
                <p><span className="text-slate-400">Situation : </span>{employee.situationFamiliale}</p>
                <p><span className="text-slate-400">Enfants à charge : </span>{employee.nbEnfants}</p>
              </div>
              <table className="mt-3 w-full text-sm">
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">Salaire de base</td>
                    <td className="py-2 text-right font-mono">{mad(salaireBaseCentimes)}</td>
                  </tr>
                  {addedPrimes.map((p) => (
                    <tr key={p.key} className="border-b border-slate-100">
                      <td className="py-2">{p.name}</td>
                      <td className="py-2 text-right font-mono">{mad(p.amountCentimes)}</td>
                    </tr>
                  ))}
                  {result.primeAncienneteCentimes > 0 && (
                    <tr className="border-b border-slate-100">
                      <td className="py-2">Prime d'ancienneté ({result.ancienneteAns} ans — {(result.ancienneteBp / 100).toLocaleString("fr-FR")}%)</td>
                      <td className="py-2 text-right font-mono">{mad(result.primeAncienneteCentimes)}</td>
                    </tr>
                  )}
                  <tr className="border-b border-slate-200 font-bold">
                    <td className="py-2.5">Total brut global</td>
                    <td className="py-2.5 text-right font-mono">{mad(result.brutGlobalCentimes)}</td>
                  </tr>
                  <tr>
                    <td className="py-2">CNSS salarié (4,48 % — base plafonnée {mad(result.baseCnssCentimes)})</td>
                    <td className="py-2 text-right font-mono text-red-700">− {mad(result.cnssSalarieCentimes)}</td>
                  </tr>
                  <tr>
                    <td className="py-2">AMO salarié (2,26 %)</td>
                    <td className="py-2 text-right font-mono text-red-700">− {mad(result.amoSalarieCentimes)}</td>
                  </tr>
                  <tr className="border-b border-slate-100">
                    <td className="py-2">IR retenu à la source (barème 2026)</td>
                    <td className="py-2 text-right font-mono text-red-700">− {mad(result.irMensuelCentimes)}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 text-base font-extrabold text-slate-900">NET À PAYER</td>
                    <td className="py-2.5 text-right font-mono text-base font-extrabold text-slate-900">{mad(result.netPayerCentimes)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-3 rounded-xl bg-slate-50 px-4 py-2.5 text-[12px] text-slate-600">
                Charges patronales (CNSS 8,98 % + AMO 4,52 % + formation 1,60 %) : <strong>{mad(result.cotisationsPatronalesCentimes)}</strong> · Coût total pour l'employeur : <strong>{mad(result.coutTotalCentimes)}</strong>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Navigation wizard */}
      <div className="no-print mt-5 flex items-center gap-2">
        <button type="button" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}
          className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-40">
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
        <span className="text-sm font-medium text-slate-400">Étape {step + 1} / {STEPS.length} — {STEPS[step]}</span>
        {step < STEPS.length - 1 && (
          <button type="button" onClick={() => canContinue && setStep((s) => Math.min(STEPS.length - 1, s + 1))} disabled={!canContinue}
            className="ml-auto flex items-center gap-1.5 rounded-full bg-navy px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-150 disabled:opacity-40">
            Suivant <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
