import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import { credit, record } from "@/lib/ledger";
import { LOAN, emi } from "@/lib/constants";
import Loan from "@/models/Loan";

export const GET = route(async ({ user }) => {
  const loans = await Loan.find({ user: user._id }).sort({ createdAt: -1 }).lean();
  const outstanding = loans.filter((l) => l.status === "active").reduce((a, l) => a + l.remaining, 0);
  return { loans, outstanding };
});

export const POST = route(async ({ user, body }) => {
  const principal = parseAmount(body.amount);
  const term = Number(body.termMonths);
  if (principal < LOAN.min || principal > LOAN.max) throw new HttpError(400, `Loan amount must be between $${LOAN.min} and $${LOAN.max}`);
  if (!LOAN.terms.includes(term)) throw new HttpError(400, "Choose a valid loan term");
  if ((await Loan.countDocuments({ user: user._id, status: "active" })) >= LOAN.maxActive)
    throw new HttpError(400, `You can have up to ${LOAN.maxActive} active loans`);

  const monthly = emi(principal, term);
  const total = Math.round(monthly * term * 100) / 100;
  const loan = await Loan.create({ user: user._id, principal, termMonths: term, apr: LOAN.apr, emi: monthly, totalPayable: total, remaining: total });
  const updated = await credit(user._id, principal);
  await record(user._id, "loan_disbursed", principal, { counterparty: `${term}-month loan` });
  return { loan, balance: updated.balance };
});
