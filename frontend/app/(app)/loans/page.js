"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppShell";
import { LOAN, emi } from "@/lib/constants";
import { money, PageHead } from "@/components/ui";

export default function Loans() {
  const { refresh, notify } = useApp();
  const [amount, setAmount] = useState(5000);
  const [term, setTerm] = useState(12);
  const [data, setData] = useState({ loans: [], outstanding: 0 });
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api("/loans").then(setData).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const valid = amount >= LOAN.min && amount <= LOAN.max;
  const monthly = valid ? emi(amount, term) : 0;
  const total = Math.round(monthly * term * 100) / 100;

  const run = async (fn, okText) => {
    setBusy(true);
    try { await fn(); notify({ ok: true, text: okText }); await Promise.all([load(), refresh()]); }
    catch (e) { notify({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  };
  const apply = (e) => { e.preventDefault(); run(() => api("/loans", { method: "POST", body: { amount, termMonths: term } }), `$${money(amount)} added to your account.`); };
  const repay = (l, full) => run(() => api(`/loans/${l._id}`, { method: "POST", body: full ? { amount: l.remaining } : {} }), full ? "Loan paid off." : "Instalment paid.");
  const active = data.loans.filter((l) => l.status === "active").length;

  return (
    <>
      <PageHead eyebrow="Loans" title="Borrow and repay" desc={`Fixed ${LOAN.apr}% APR. Funds reach your main account instantly.`} />
      <div className="stats">
        <div className="stat"><small className="muted">Outstanding</small><b>${money(data.outstanding)}</b></div>
        <div className="stat"><small className="muted">Active loans</small><b>{active} of {LOAN.maxActive}</b></div>
      </div>

      <div className="split">
        <form className="card" onSubmit={apply}>
          <h3>Loan calculator</h3>
          <label style={{ marginTop: ".8rem" }}>Amount
            <div className="field"><span>$</span>
              <input type="number" min={LOAN.min} max={LOAN.max} step="100" value={amount} onChange={(e) => setAmount(Number(e.target.value))} /></div>
            <input type="range" className="range" min={LOAN.min} max={LOAN.max} step="100" value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Loan amount" />
          </label>
          <small className="label">Term</small>
          <div className="chips">
            {LOAN.terms.map((t) => <button type="button" key={t} className={`chip ${term === t ? "on" : ""}`} onClick={() => setTerm(t)}>{t} months</button>)}
          </div>
          <dl className="dl">
            <div><dt>Monthly instalment</dt><dd><b>${money(monthly)}</b></dd></div>
            <div><dt>Total interest</dt><dd>${money(valid ? total - amount : 0)}</dd></div>
            <div><dt>Total to repay</dt><dd>${money(total)}</dd></div>
          </dl>
          {!valid && <small className="muted">Choose between ${money(LOAN.min)} and ${money(LOAN.max)}.</small>}
          <button className="btn primary" disabled={busy || !valid || active >= LOAN.maxActive} style={{ marginTop: "1rem" }}>
            {active >= LOAN.maxActive ? "Loan limit reached" : "Apply for this loan"}</button>
        </form>

        <section className="card">
          <h3>Your loans</h3>
          {data.loans.length ? data.loans.map((l) => {
            const pct = Math.round(((l.totalPayable - l.remaining) / l.totalPayable) * 100);
            return (
              <div className="loan" key={l._id}>
                <div className="row between"><b>${money(l.principal)} · {l.termMonths} months</b>
                  <span className={`badge ${l.status}`}>{l.status === "active" ? "Active" : "Paid off"}</span></div>
                <div className="progress"><i style={{ width: `${pct}%` }} /></div>
                <div className="row between"><small className="muted">{pct}% repaid</small><small className="muted">Remaining ${money(l.remaining)}</small></div>
                {l.status === "active" && (
                  <div className="pair">
                    <button className="btn outline" disabled={busy} onClick={() => repay(l, false)}>Pay ${money(Math.min(l.emi, l.remaining))}</button>
                    <button className="btn outline" disabled={busy} onClick={() => repay(l, true)}>Pay in full</button>
                  </div>
                )}
              </div>
            );
          }) : <div className="empty">You have no loans.</div>}
        </section>
      </div>
    </>
  );
}
