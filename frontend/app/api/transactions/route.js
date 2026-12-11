import { route } from "@/lib/http";
import Transaction from "@/models/Transaction";

const GROUPS = {
  deposit: ["deposit"], withdraw: ["withdraw"], transfer: ["transfer_in", "transfer_out"], payment: ["payment"],
  savings: ["savings_deposit", "savings_withdraw"], loan: ["loan_disbursed", "loan_repayment"],
};
const INFLOW = ["deposit", "transfer_in", "savings_withdraw", "loan_disbursed"];

export const GET = route(async ({ user, query }) => {
  const limit = 10;
  const page = Math.max(1, parseInt(query.page) || 1);
  const filter = { user: user._id };
  if (GROUPS[query.type]) filter.type = { $in: GROUPS[query.type] };
  if (query.q) filter.counterparty = new RegExp(query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  const [items, total, sums] = await Promise.all([
    Transaction.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Transaction.countDocuments(filter),
    Transaction.aggregate([{ $match: { user: user._id } }, { $group: { _id: "$type", total: { $sum: "$amount" } } }]),
  ]);
  let moneyIn = 0, moneyOut = 0;
  sums.forEach((s) => (INFLOW.includes(s._id) ? (moneyIn += s.total) : (moneyOut += s.total)));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), summary: { in: moneyIn, out: moneyOut } };
});
