import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import User from "@/models/User";
import Transaction from "@/models/Transaction";

export const POST = route(async ({ user, body }) => {
  const amount = parseAmount(body.amount);
  // The balance check and the subtraction happen in ONE atomic operation, so it can never go negative.
  const updated = await User.findOneAndUpdate(
    { _id: user._id, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { new: true }
  );
  if (!updated) throw new HttpError(400, "Insufficient funds");
  await Transaction.create({ user: user._id, type: "withdraw", amount });
  return { balance: updated.balance };
});
