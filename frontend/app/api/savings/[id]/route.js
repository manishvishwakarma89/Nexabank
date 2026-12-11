import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import { debit, credit, record } from "@/lib/ledger";
import SavingsGoal from "@/models/SavingsGoal";

// Move money between the main balance and one goal.
export const POST = route(async ({ user, body, params }) => {
  const amount = parseAmount(body.amount);
  const goal = await SavingsGoal.findOne({ _id: params.id, user: user._id });
  if (!goal) throw new HttpError(404, "Goal not found");

  if (body.action === "deposit") {
    await debit(user._id, amount);
    await SavingsGoal.updateOne({ _id: goal._id }, { $inc: { saved: amount } });
    await record(user._id, "savings_deposit", amount, { counterparty: goal.name });
  } else if (body.action === "withdraw") {
    const g = await SavingsGoal.findOneAndUpdate({ _id: goal._id, saved: { $gte: amount } }, { $inc: { saved: -amount } });
    if (!g) throw new HttpError(400, "Not enough saved in this goal");
    await credit(user._id, amount);
    await record(user._id, "savings_withdraw", amount, { counterparty: goal.name });
  } else throw new HttpError(400, "Unknown action");
  return { ok: true };
});

// Delete a goal; anything saved goes back to the main balance.
export const DELETE = route(async ({ user, params }) => {
  const goal = await SavingsGoal.findOneAndDelete({ _id: params.id, user: user._id });
  if (!goal) throw new HttpError(404, "Goal not found");
  if (goal.saved > 0) {
    await credit(user._id, goal.saved);
    await record(user._id, "savings_withdraw", goal.saved, { counterparty: goal.name });
  }
  return { ok: true };
});
