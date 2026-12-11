"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Wallet, Plus, ArrowUpRight, ArrowLeftRight, Clock, ShieldCheck, Radio } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppShell";
import { money, TxList } from "@/components/ui";

function ActionCard({ icon: Icon, tag, title, desc, fields, endpoint, onDone }) {
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(endpoint, { method: "POST", body: { ...vals, amount: parseFloat(vals.amount) } });
      setVals({});
      onDone({ ok: true, text: `${title} completed.` });
    } catch (err) { onDone({ ok: false, text: err.message }); }
    finally { setBusy(false); }
  };
  return (
    <form className="card action" onSubmit={submit}>
      <div className="row between"><span className="chip-ico"><Icon size={18} /></span><span className="tag">{tag}</span></div>
      <h3>{title}</h3>
      <p className="muted">{desc}</p>
      {fields.map((f) => (
        <label key={f.name}>{f.label}
          <div className="field">
            {f.prefix && <span>{f.prefix}</span>}
            <input required type={f.type || "text"} step={f.type === "number" ? "0.01" : undefined} min={f.type === "number" ? "0.01" : undefined}
              placeholder={f.placeholder} value={vals[f.name] || ""} onChange={(e) => setVals({ ...vals, [f.name]: e.target.value })} />
          </div>
        </label>
      ))}
      <button className="btn primary" disabled={busy}>{busy ? "Processing…" : title}</button>
    </form>
  );
}

export default function Overview() {
  const { me, refresh, notify } = useApp();
  const [recent, setRecent] = useState([]);
  const loadRecent = useCallback(() => api("/transactions").then((d) => setRecent(d.items.slice(0, 5))).catch(() => {}), []);
  useEffect(() => { loadRecent(); }, [loadRecent]);

  const done = (t) => { notify(t); if (t.ok) { refresh(); loadRecent(); } };
  const amount = { name: "amount", label: "Amount", type: "number", prefix: "$", placeholder: "0.00" };
  const first = me.fullName?.split(" ")[0] || me.username;
  const initial = me.username.charAt(0).toUpperCase();

  return (
    <>
      <div className="row between wrap">
        <div>
          <span className="eyebrow"><i className="dot" /> Personal banking</span>
          <h1 className="greet">Good to see you, {first}.</h1>
          <p className="muted">Here’s what’s happening with your money today.</p>
        </div>
        <Link href="/transactions" className="btn outline"><Clock size={16} /> View activity</Link>
      </div>

      <div className="grid-top">
        <section className="balance">
          <div className="row between">
            <small className="label">Total account balance</small>
            <span className="pill"><Wallet size={14} /> {me.account_type}</span>
          </div>
          <div className="amt"><sup>$</sup>{money(me.balance)}</div>
          <div className="meta">
            <div className="avatar sm">{initial}</div>
            <div><small className="label">Account holder</small><b>{me.fullName || me.username}</b></div>
            <div><small className="label">Account ID</small><b>#{me.account_id}</b></div>
            <span className="nexa"><Radio size={16} /> NEXA</span>
          </div>
        </section>
        <section className="card">
          <div className="row between"><h3>Recent activity</h3><Link href="/transactions" className="muted"><small>See all</small></Link></div>
          <TxList items={recent} empty="Deposit money to get started." />
        </section>
      </div>

      <small className="label">Move your money</small>
      <h2 className="sect">Quick actions</h2>
      <div className="grid-actions">
        <ActionCard icon={Plus} tag="Add funds" title="Deposit money" desc="Add funds to your NexaBank account." fields={[amount]} endpoint="/deposit" onDone={done} />
        <ActionCard icon={ArrowUpRight} tag="Take out" title="Withdraw money" desc="Move money out of your account." fields={[amount]} endpoint="/withdraw" onDone={done} />
        <ActionCard icon={ArrowLeftRight} tag="Send money" title="Transfer money" desc="Send funds to another NexaBank user."
          fields={[{ name: "recipient", label: "Recipient username", placeholder: "Enter username" }, amount]} endpoint="/transfer" onDone={done} />
      </div>
    </>
  );
}
