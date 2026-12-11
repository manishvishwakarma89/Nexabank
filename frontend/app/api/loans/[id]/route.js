import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import { debit, credit, record } from "@/lib/ledger";
import Loan from "@/models/Loan";

// Repay a loan. No amount = one instalment.
export const POST = route(async ({ user, body, params }) => {
  const loan = await Loan.findOne({ _id: params.id, user: user._id, status: "active" });
  if (!loan) throw new HttpError(404, "Active loan not found");
  const amount = Math.min(body.amount ? parseAmount(body.amount) : loan.emi, loan.remaining);

  await debit(user._id, amount);
  const updated = await Loan.findOneAndUpdate({ _id: loan._id, remaining: { $gte: amount } }, { $inc: { remaining: -amount } }, { new: true });
  if (!updated) { await credit(user._id, amount); throw new HttpError(409, "Loan changed, please try again"); }
  if (updated.remaining < 0.005) { updated.remaining = 0; updated.status = "paid"; await updated.save(); }
  await record(user._id, "loan_repayment", amount, { counterparty: `$${loan.principal} loan` });
  return { remaining: updated.remaining, status: updated.status };
});
