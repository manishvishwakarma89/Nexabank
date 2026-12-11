import { route } from "@/lib/http";
import Transaction from "@/models/Transaction";
import SavingsGoal from "@/models/SavingsGoal";
import Loan from "@/models/Loan";

const usd = (n) => `$${n.toFixed(2)}`;

// Simple keyword assistant. Swap this block for an LLM call if you want free-form answers.
export const POST = route(async ({ user, body }) => {
  const msg = String(body.message || "").toLowerCase();
  let reply;

  if (/saving|goal/.test(msg)) {
    const goals = await SavingsGoal.find({ user: user._id });
    reply = goals.length
      ? `You've saved ${usd(goals.reduce((a, g) => a + g.saved, 0))} across ${goals.length} goal(s):\n` + goals.map((g) => `• ${g.name}: ${usd(g.saved)} of ${usd(g.target)}`).join("\n")
      : "You don't have any savings goals yet. Create one on the Savings page.";
  } else if (/loan|owe|debt/.test(msg)) {
    const loans = await Loan.find({ user: user._id, status: "active" });
    reply = loans.length
      ? `You owe ${usd(loans.reduce((a, l) => a + l.remaining, 0))} across ${loans.length} active loan(s). Next instalments: ${loans.map((l) => usd(l.emi)).join(", ")}.`
      : "You have no active loans.";
  } else if (/balance|how much/.test(msg)) {
    reply = `Your current balance is ${usd(user.balance)}.`;
  } else if (/transaction|activity|history|recent/.test(msg)) {
    const tx = await Transaction.find({ user: user._id }).sort({ createdAt: -1 }).limit(5);
    reply = tx.length
      ? "Your latest transactions:\n" + tx.map((t) => `• ${t.type.replace("_", " ")} ${usd(t.amount)}${t.counterparty ? ` (${t.counterparty})` : ""}`).join("\n")
      : "You have no transactions yet.";
  } else if (/account (id|number)/.test(msg)) {
    reply = `Your account ID is #${user.accountId}.`;
  } else {
    reply = "I can help with your balance, transactions, savings, loans and account ID. Try “show my savings”.";
  }
  return { reply };
});
