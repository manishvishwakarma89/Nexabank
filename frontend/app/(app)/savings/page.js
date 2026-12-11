"use client";
import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppShell";
import { money, PageHead } from "@/components/ui";

function Goal({ g, onMove, onDelete }) {
  const [amt, setAmt] = useState("");
  const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
  const move = (action) => onMove(g, action, amt, () => setAmt(""));
  return (
    <div className="card goal">
      <div className="row between"><h3>{g.name}</h3>
        <button className="ghost" onClick={() => onDelete(g)} aria-label={`Delete ${g.name}`}><Trash2 size={16} /></button></div>
      <div className="big">${money(g.saved)} <small className="muted">of ${money(g.target)}</small></div>
      <div className="progress"><i style={{ width: `${pct}%` }} /></div>
      <small className="muted">{pct}% of your goal</small>
      <div className="field"><span>$</span>
        <input type="number" min="0.01" step="0.01" placeholder="0.00" value={amt} onChange={(e) => setAmt(e.target.value)} aria-label="Amount" /></div>
      <div className="pair">
        <button className="btn primary" onClick={() => move("deposit")}>Add</button>
        <button className="btn outline" onClick={() => move("withdraw")}>Withdraw</button>
      </div>
    </div>
  );
}

export default function Savings() {
  const { me, refresh, notify } = useApp();
  const [data, setData] = useState({ goals: [], total: 0 });
  const [form, setForm] = useState({ name: "", target: "" });
  const load = useCallback(() => api("/savings").then(setData).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, okText) => {
    try { await fn(); notify({ ok: true, text: okText }); await Promise.all([load(), refresh()]); return true; }
    catch (e) { notify({ ok: false, text: e.message }); return false; }
  };
  const create = async (e) => {
    e.preventDefault();
    if (await run(() => api("/savings", { method: "POST", body: { name: form.name, target: parseFloat(form.target) } }), "Goal created.")) setForm({ name: "", target: "" });
  };
  const move = async (g, action, amount, reset) => {
    if (await run(() => api(`/savings/${g._id}`, { method: "POST", body: { action, amount: parseFloat(amount) } }),
      action === "deposit" ? `Added to ${g.name}.` : `Withdrawn from ${g.name}.`)) reset();
  };
  const remove = (g) => {
    if (confirm(`Delete "${g.name}"? Anything saved ($${money(g.saved)}) returns to your main balance.`))
      run(() => api(`/savings/${g._id}`, { method: "DELETE" }), "Goal deleted.");
  };

  return (
    <>
      <PageHead eyebrow="Savings" title="Savings goals" desc="Set money aside for what matters. You can move it back any time." />
      <div className="stats">
        <div className="stat"><small className="muted">Total saved</small><b>${money(data.total)}</b></div>
        <div className="stat"><small className="muted">Goals</small><b>{data.goals.length}</b></div>
        <div className="stat"><small className="muted">Available in main account</small><b>${money(me.balance)}</b></div>
      </div>

      <form className="card" onSubmit={create}>
        <h3>New goal</h3>
        <div className="two-col" style={{ marginTop: ".8rem" }}>
          <label>Goal name
            <div className="field"><input required maxLength={40} placeholder="e.g. Holiday fund" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div></label>
          <label>Target amount
            <div className="field"><span>$</span><input required type="number" min="1" step="0.01" placeholder="0.00" value={form.target}
              onChange={(e) => setForm({ ...form, target: e.target.value })} /></div></label>
        </div>
        <button className="btn primary" style={{ maxWidth: 220 }}>Create goal</button>
      </form>

      {data.goals.length ? (
        <div className="grid-actions">{data.goals.map((g) => <Goal key={g._id} g={g} onMove={move} onDelete={remove} />)}</div>
      ) : <div className="empty">No goals yet. Create your first one above.</div>}
    </>
  );
}
