"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppShell";
import { BILLERS } from "@/lib/constants";
import { money, PageHead, TxList } from "@/components/ui";

export default function Payments() {
  const { me, refresh, notify } = useApp();
  const [f, setF] = useState({ biller: BILLERS[0], reference: "", amount: "" });
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(null);
  const load = useCallback(() => api("/transactions?type=payment").then((d) => setList(d.items)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const pay = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/payments", { method: "POST", body: { ...f, amount: parseFloat(f.amount) } });
      notify({ ok: true, text: `${f.biller} bill paid.` });
      setF({ ...f, reference: "", amount: "" });
      await Promise.all([refresh(), load()]);
    } catch (err) { notify({ ok: false, text: err.message }); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageHead eyebrow="Payments" title="Pay a bill" desc={`Available to spend: $${money(me.balance)}`} />
      <div className="split">
        <form className="card" onSubmit={pay}>
          <small className="label">Biller</small>
          <div className="chips">
            {BILLERS.map((b) => (
              <button type="button" key={b} className={`chip ${f.biller === b ? "on" : ""}`} onClick={() => setF({ ...f, biller: b })}>{b}</button>
            ))}
          </div>
          <label>Account or reference number
            <div className="field"><input required minLength={3} maxLength={30} placeholder="e.g. 4821 7730" value={f.reference}
              onChange={(e) => setF({ ...f, reference: e.target.value })} /></div>
          </label>
          <label>Amount
            <div className="field"><span>$</span><input required type="number" min="0.01" step="0.01" placeholder="0.00" value={f.amount}
              onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          </label>
          <button className="btn primary" disabled={busy}>{busy ? "Paying…" : `Pay ${f.biller} bill`}</button>
        </form>
        <section className="card">
          <h3>Recent bill payments</h3>
          <TxList items={list} empty="Bills you pay will show up here." />
        </section>
      </div>
    </>
  );
}
