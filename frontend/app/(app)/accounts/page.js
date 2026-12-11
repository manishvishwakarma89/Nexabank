"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Wallet, PiggyBank, Landmark, Copy } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppShell";
import { money, PageHead } from "@/components/ui";

export default function Accounts() {
  const { me, notify } = useApp();
  const [d, setD] = useState(null);
  useEffect(() => { api("/accounts").then(setD).catch(() => {}); }, [me.balance]);
  if (!d) return <div className="empty">Loading accounts…</div>;
  const p = d.profile;

  const copy = () => navigator.clipboard.writeText(String(p.accountId)).then(() => notify({ ok: true, text: "Account ID copied." }));

  return (
    <>
      <PageHead eyebrow="Accounts" title="Your accounts" desc="Everything you hold with Nexa, in one place." />
      <section className="balance">
        <small className="label">Net worth</small>
        <div className="amt"><sup>$</sup>{money(d.netWorth)}</div>
        <small>Main balance + savings − loans outstanding</small>
      </section>

      <div className="stats">
        <Link href="/transactions" className="stat link"><Wallet size={20} /><small className="muted">Main account</small><b>${money(d.main)}</b></Link>
        <Link href="/savings" className="stat link"><PiggyBank size={20} /><small className="muted">Savings · {d.goals} goal(s)</small><b>${money(d.savings)}</b></Link>
        <Link href="/loans" className="stat link"><Landmark size={20} /><small className="muted">Loans · {d.loans} active</small><b>${money(d.debt)}</b></Link>
      </div>

      <section className="card">
        <div className="row between"><h3>Account details</h3>
          <button className="btn outline" onClick={copy}><Copy size={14} /> Copy account ID</button></div>
        <dl className="dl">
          <div><dt>Account holder</dt><dd>{p.fullName || "—"}</dd></div>
          <div><dt>Username</dt><dd>{p.username}</dd></div>
          <div><dt>Email</dt><dd>{p.email || "—"}</dd></div>
          <div><dt>Account ID</dt><dd>#{p.accountId}</dd></div>
          <div><dt>Opened</dt><dd>{new Date(p.createdAt).toLocaleDateString("en-US", { dateStyle: "long" })}</dd></div>
        </dl>
      </section>
    </>
  );
}
