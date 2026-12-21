import { useMemo, useState } from "react";
import {
  autoMatch,
  formatCentimesToMad,
  suggestBankMatches,
  summarizeReconciliation,
  type LedgerBankLineInput,
} from "@kessef/ledger-engine";
import { DEMO_BANK_ACCOUNT, type DemoBankLine, type DemoEntry } from "../lib/demo-data";
import { OrgPills, PageHeader } from "../components/layout/AppShell";

type Props = {
  entries: DemoEntry[];
  bankLines: DemoBankLine[];
  onConfirmMatch: (bankLineId: string, ledgerLineId: string) => string; // returns lettrage code
  onUnmatch: (bankLineId: string) => void;
  onAddBankLines: (lines: DemoBankLine[]) => void;
};

function Kpi({ value, label, icon }: { value: string; label: string; icon: string }) {
  return (
    <div className="card flex items-start justify-between gap-3 p-6">
      <div>
        <div className="text-[30px] font-semibold leading-none tracking-tight text-[#141414]">{value}</div>
        <div className="mt-2.5 text-[13px] text-slate-500">{label}</div>
      </div>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#141414] text-lg text-white">{icon}</span>
    </div>
  );
}

export function ledgerBankLines(entries: DemoEntry[], glAccountCode = "5141"): LedgerBankLineInput[] {
  return entries
    .filter((e) => e.status === "posted")
    .flatMap((e) =>
      e.lines
        .filter((l) => l.accountCode === glAccountCode)
        .map((l) => ({
          id: l.id, entryId: e.id, pieceNumber: e.pieceNumber, entryDate: e.entryDate,
          label: l.label, debitCentimes: l.debitCentimes, creditCentimes: l.creditCentimes,
          tiersName: l.tiersName ?? null, lettrageCode: l.lettrageCode ?? null,
        })),
    );
}

export function BankReconciliationPage({ entries, bankLines, onConfirmMatch, onUnmatch, onAddBankLines }: Props) {
  const [notice, setNotice] = useState<string | null>(null);
  const [csvText, setCsvText] = useState("");
  const [manual, setManual] = useState({ date: "2026-12-21", label: "", amount: "" });

  const ledgerLines = useMemo(() => ledgerBankLines(entries, DEMO_BANK_ACCOUNT.glAccountCode), [entries]);
  const summary = useMemo(() => summarizeReconciliation(bankLines), [bankLines]);
  const suggestions = useMemo(() => suggestBankMatches(bankLines, ledgerLines), [bankLines, ledgerLines]);
  const openLedgerCount = ledgerLines.filter((l) => !l.lettrageCode).length;
  const bestByBank = useMemo(() => {
    const map = new Map<string, (typeof suggestions)[number]>();
    for (const s of suggestions) if (!map.has(s.bankLineId)) map.set(s.bankLineId, s);
    return map;
  }, [suggestions]);

  const bankById = new Map(bankLines.map((b) => [b.id, b]));
  const ledgerById = new Map(ledgerLines.map((l) => [l.id, l]));

  function runAutoMatch() {
    const chosen = autoMatch(bankLines, ledgerLines);
    if (chosen.length === 0) { setNotice("Aucun rapprochement automatique proposé — montants/dates à vérifier manuellement."); return; }
    const codes: string[] = [];
    for (const m of chosen) codes.push(onConfirmMatch(m.bankLineId, m.ledgerLineId));
    setNotice(`✓ ${chosen.length} ligne(s) rapprochée(s) automatiquement — lettrage : ${codes.join(", ")}.`);
  }

  function confirmSuggestion(bankLineId: string, ledgerLineId: string) {
    const code = onConfirmMatch(bankLineId, ledgerLineId);
    setNotice(`✓ Ligne rapprochée et lettrée (${code}).`);
  }

  function importCsv() {
    const parsed: DemoBankLine[] = [];
    const errors: string[] = [];
    csvText.split(/\r?\n/).forEach((raw, i) => {
      const line = raw.trim();
      if (!line || /^date[;\t,]/i.test(line)) return;
      const parts = line.split(/[;\t]/).map((s) => s.trim());
      if (parts.length < 3) { errors.push(`Ligne ${i + 1} : format attendu date;libellé;montant.`); return; }
      const [date, label, amountRaw, reference] = parts as [string, string, string, string?];
      const amount = Number(amountRaw.replace(/\s/g, "").replace(",", "."));
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !label || !Number.isFinite(amount) || amount === 0) {
        errors.push(`Ligne ${i + 1} : date AAAA-MM-JJ, libellé et montant non nul requis.`); return;
      }
      parsed.push({ id: crypto.randomUUID(), valueDate: date, label, amountCentimes: Math.round(amount * 100), reference: reference || undefined });
    });
    if (parsed.length) onAddBankLines(parsed);
    setNotice(errors.length ? `⚠ ${errors.join(" ")}` : parsed.length ? `✓ ${parsed.length} ligne(s) de relevé importée(s) — lancez le rapprochement automatique.` : "Aucune ligne valide dans le texte collé.");
    if (parsed.length) setCsvText("");
  }

  function addManual() {
    const amount = Number(manual.amount.replace(/\s/g, "").replace(",", "."));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(manual.date) || !manual.label.trim() || !Number.isFinite(amount) || amount === 0) {
      setNotice("⚠ Date, libellé et montant non nul requis pour l'ajout manuel."); return;
    }
    onAddBankLines([{ id: crypto.randomUUID(), valueDate: manual.date, label: manual.label.trim(), amountCentimes: Math.round(amount * 100) }]);
    setManual({ date: "2026-12-21", label: "", amount: "" });
    setNotice("✓ Ligne de relevé ajoutée.");
  }

  return (
    <div>
      <PageHeader
        title="Rapprochement bancaire"
        subtitle="Le relevé de la banque face aux écritures des livres (compte 5141). Kessef propose les correspondances par montant exact, date et libellé — vous validez, les deux lignes sont lettrées ensemble."
        right={<span className="rounded-full bg-white px-3.5 py-1.5 font-mono text-[13px] font-medium shadow-sm">{DEMO_BANK_ACCOUNT.code} · 5141</span>}
      />
      <OrgPills />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Kpi value={String(summary.bankLineCount)} label="Lignes de relevé importées" icon="▤" />
        <Kpi value={`${summary.matchedCount} (${summary.matchedPercent}%)`} label="Rapprochées avec les livres" icon="✓" />
        <Kpi value={String(summary.unmatchedCount)} label="Non rapprochées" icon="⚠" />
        <Kpi value={formatCentimesToMad(summary.unmatchedAmountCentimes)} label="Montant net non rapproché (MAD)" icon="◉" />
        <Kpi value={String(openLedgerCount)} label="Écritures 5141 non lettrées" icon="◎" />
        <Kpi value="11 sec" label="Rapprochement automatique (vs ~2 h à la main)" icon="◷" />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-full bg-[#e9ff9a] px-5 py-3 text-sm font-medium text-slate-800">
        <span>✦</span>
        <span>{suggestions.length ? `${new Set(suggestions.map((s) => s.bankLineId)).size} ligne(s) de relevé ont un candidat dans les livres — vérifiez puis approuvez.` : "Aucun candidat pour le moment : importez un relevé ou saisissez l'écriture manquante au journal."}</span>
        <button onClick={runAutoMatch} className="ml-auto shrink-0 rounded-full bg-[#141414] px-4 py-1.5 text-[13px] font-semibold text-white">
          Rapprochement automatique
        </button>
      </div>
      {notice && <div className="mt-3 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-sm">{notice}</div>}

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="font-semibold">Importer un relevé (CSV collé)</h2>
          <p className="mt-1 text-[13px] text-slate-500">Format : <span className="font-mono">date;libellé;montant</span> — montant signé (+ encaissement / − paiement), virgule décimale acceptée.</p>
          <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)} rows={4}
            placeholder={"2026-12-22;Virement client Omar;2 450,00\n2026-12-22;Frais bancaires;-15,00"}
            className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[13px]" />
          <button onClick={importCsv} className="mt-2 rounded-full bg-[#141414] px-5 py-2 text-sm font-semibold text-white">Importer les lignes</button>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Ajouter une ligne manuellement</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <input type="date" value={manual.date} onChange={(e) => setManual({ ...manual, date: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm" />
            <input value={manual.label} onChange={(e) => setManual({ ...manual, label: e.target.value })} placeholder="Libellé"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <input value={manual.amount} onChange={(e) => setManual({ ...manual, amount: e.target.value })} placeholder="-5100,00"
              className="rounded-xl border border-slate-300 px-3 py-2 text-right font-mono text-sm" />
          </div>
          <button onClick={addManual} className="mt-3 rounded-full border border-slate-300 px-5 py-2 text-sm font-medium hover:bg-slate-50">Ajouter au relevé</button>
          <p className="mt-3 text-xs text-slate-400">En production : POST /api/ledger/bank/accounts/:id/lines (batch D1, dédup par external_id), puis POST .../reconciliation/auto-match.</p>
        </section>
      </div>

      <section className="card mt-5 p-5">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">Correspondances proposées</h2>
          <span className="rounded-full bg-[#d9ff3f] px-2.5 py-0.5 text-[11px] font-semibold">Trouvées par Kessef</span>
          <span className="ml-auto text-xs text-slate-500">✓ Approuver · la ligne est lettrée des deux côtés</span>
        </div>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Relevé banque</th>
                <th className="pb-2 pr-3 font-medium">Montant MAD</th>
                <th className="pb-2 pr-3 font-medium">Candidat dans les livres</th>
                <th className="pb-2 pr-3 font-medium">Score</th>
                <th className="pb-2 pr-3 font-medium">Pourquoi</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {bankLines.filter((b) => !b.matchedLedgerLineId).map((bank) => {
                const best = bestByBank.get(bank.id);
                const ledger = best ? ledgerById.get(best.ledgerLineId) : undefined;
                return (
                  <tr key={bank.id} className={best ? "border-t border-[#eef9b8] bg-[#f7ffd9]" : "border-t border-slate-100"}>
                    <td className="py-2.5 pr-3">
                      <span className={best ? "font-semibold" : "text-slate-400"}>{best ? "● " : "○ "}</span>
                      <span className="font-medium">{bank.label}</span>
                      <span className="block text-xs text-slate-400">{bank.valueDate}{bank.reference ? ` · réf. ${bank.reference}` : ""}</span>
                    </td>
                    <td className={`py-2.5 pr-3 font-mono font-medium ${bank.amountCentimes < 0 ? "text-slate-600" : "text-emerald-700"}`}>
                      {formatCentimesToMad(bank.amountCentimes)}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      {ledger ? (<><span className="font-mono font-medium text-slate-900">{ledger.pieceNumber}</span> · {ledger.entryDate}<span className="block text-xs">{ledger.label}</span></>) : <span className="text-slate-400">Aucun candidat — écriture à saisir (journal BQ)</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      {best && (
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-16 overflow-hidden rounded-full bg-slate-200"><span className="block h-full bg-[#141414]" style={{ width: `${best.score}%` }} /></span>
                          <span className="font-mono text-xs font-semibold">{best.score}%</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500">{best ? best.reasons.join(" · ") : "—"}</td>
                    <td className="py-2.5">
                      {best && (
                        <button onClick={() => confirmSuggestion(bank.id, best.ledgerLineId)}
                          className="rounded-full bg-[#141414] px-3.5 py-1.5 text-xs font-semibold text-white">✓ Approuver</button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {summary.unmatchedCount === 0 && (
                <tr><td colSpan={6} className="py-6 text-center text-slate-400">🎉 Relevé entièrement rapproché.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card mt-5 p-5">
        <h2 className="mb-3 text-lg font-semibold">Relevé complet</h2>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                <th className="pb-2 pr-3 font-medium">Date</th><th className="pb-2 pr-3 font-medium">Libellé</th>
                <th className="pb-2 pr-3 text-right font-medium">Montant</th><th className="pb-2 pr-3 font-medium">Statut</th><th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {bankLines.map((b) => {
                const ledger = b.matchedLedgerLineId ? ledgerById.get(b.matchedLedgerLineId) : undefined;
                void bankById;
                return (
                  <tr key={b.id} className="border-t border-slate-100">
                    <td className="py-2 pr-3 font-mono">{b.valueDate}</td>
                    <td className="py-2 pr-3">{b.label}{b.reference ? <span className="text-slate-400"> · {b.reference}</span> : null}</td>
                    <td className={`py-2 pr-3 text-right font-mono font-medium ${b.amountCentimes < 0 ? "text-slate-600" : "text-emerald-700"}`}>{formatCentimesToMad(b.amountCentimes)}</td>
                    <td className="py-2 pr-3">
                      {b.matchedLedgerLineId
                        ? <span className="rounded-full bg-[#d9ff3f] px-2.5 py-0.5 text-[11px] font-semibold">{ledger?.pieceNumber ?? "Lettrée"}{b.lettrageCode ? ` · ${b.lettrageCode}` : ""}</span>
                        : <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">Non rapprochée</span>}
                    </td>
                    <td className="py-2">{b.matchedLedgerLineId && <button onClick={() => onUnmatch(b.id)} className="text-xs text-slate-500 underline-offset-2 hover:underline">Détacher</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
