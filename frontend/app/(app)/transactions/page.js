"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "@/components/AppShell";
import { money, PageHead, TxList } from "@/components/ui";

const FILTERS = [["all", "All"], ["deposit", "Deposits"], ["withdraw", "Withdrawals"], ["transfer", "Transfers"], ["payment", "Payments"], ["savings", "Savings"], ["loan", "Loans"]];

export default function Transactions() {
  const { me } = useApp();
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      api(`/transactions?type=${type}&q=${encodeURIComponent(q)}&page=${page}`).then(setData).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [type, q, page, me.balance]);

  return (
    <>
      <PageHead eyebrow="Activity" title="Transactions" desc="Every deposit, payment and transfer on your account." />
      <div className="stats">
        <div className="stat"><small className="muted">Money in</small><b className="pos">+${money(data?.summary.in)}</b></div>
        <div className="stat"><small className="muted">Money out</small><b>−${money(data?.summary.out)}</b></div>
        <div className="stat"><small className="muted">Matching results</small><b>{data?.total ?? "…"}</b></div>
      </div>

      <section className="card">
        <div className="toolbar">
          <div className="chips">
            {FILTERS.map(([k, label]) => (
              <button key={k} className={`chip ${type === k ? "on" : ""}`} onClick={() => { setType(k); setPage(1); }}>{label}</button>
            ))}
          </div>
          <div className="search"><Search size={16} />
            <input placeholder="Search by name or biller" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
        </div>
        <TxList items={data?.items} empty="No transactions match your filters." />
        {data && data.pages > 1 && (
          <div className="pager">
            <button className="btn outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <small className="muted">Page {data.page} of {data.pages}</small>
            <button className="btn outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>
    </>
  );
}
