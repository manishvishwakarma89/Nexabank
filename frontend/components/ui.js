import { Plus, ArrowUpRight, ArrowDownLeft, Receipt, PiggyBank, Landmark } from "lucide-react";

export const money = (n) => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDate = (d) =>
  new Date(d).toLocaleString("en-US", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export const TYPES = {
  deposit: { label: "Deposit", sign: 1, icon: Plus },
  withdraw: { label: "Withdrawal", sign: -1, icon: ArrowUpRight },
  transfer_in: { label: "Received from", sign: 1, icon: ArrowDownLeft },
  transfer_out: { label: "Sent to", sign: -1, icon: ArrowUpRight },
  payment: { label: "Bill payment", sign: -1, icon: Receipt },
  savings_deposit: { label: "Moved to savings", sign: -1, icon: PiggyBank },
  savings_withdraw: { label: "Taken from savings", sign: 1, icon: PiggyBank },
  loan_disbursed: { label: "Loan paid out", sign: 1, icon: Landmark },
  loan_repayment: { label: "Loan repayment", sign: -1, icon: Landmark },
};

export function PageHead({ eyebrow, title, desc, children }) {
  return (
    <div className="row between wrap page-head">
      <div>
        <span className="eyebrow"><i className="dot" /> {eyebrow}</span>
        <h1>{title}</h1>
        <p className="muted">{desc}</p>
      </div>
      {children}
    </div>
  );
}

export function TxList({ items, empty = "No transactions yet." }) {
  if (!items?.length) return <div className="empty">{empty}</div>;
  return (
    <ul className="txs">
      {items.map((t) => {
        const m = TYPES[t.type];
        const Icon = m.icon;
        return (
          <li key={t._id}>
            <span className="chip-ico"><Icon size={18} /></span>
            <div>
              <b>{m.label}{t.counterparty ? ` ${t.type.startsWith("transfer") ? "" : "· "}${t.counterparty}` : ""}</b>
              <small className="muted">{fmtDate(t.createdAt)}{t.note ? ` · Ref ${t.note}` : ""}</small>
            </div>
            <b className={m.sign > 0 ? "pos" : ""}>{m.sign > 0 ? "+" : "−"}${money(t.amount)}</b>
          </li>
        );
      })}
    </ul>
  );
}
