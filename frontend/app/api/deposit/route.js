import { route, parseAmount } from "@/lib/http";
import User from "@/models/User";
import Transaction from "@/models/Transaction";

export const POST = route(async ({ user, body }) => {
  const amount = parseAmount(body.amount);
  const updated = await User.findByIdAndUpdate(user._id, { $inc: { balance: amount } }, { new: true });
  await Transaction.create({ user: user._id, type: "deposit", amount });
  return { balance: updated.balance };
});
