import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import User from "@/models/User";
import Transaction from "@/models/Transaction";

export const POST = route(async ({ user, body }) => {
  const amount = parseAmount(body.amount);
  const to = String(body.recipient || "").trim().toLowerCase();
  if (!to) throw new HttpError(400, "Enter a recipient username");
  if (to === user.username) throw new HttpError(400, "You can't transfer to yourself");
  const recipient = await User.findOne({ username: to });
  if (!recipient) throw new HttpError(404, "Recipient not found");

  const sender = await User.findOneAndUpdate(
    { _id: user._id, balance: { $gte: amount } },
    { $inc: { balance: -amount } },
    { new: true }
  );
  if (!sender) throw new HttpError(400, "Insufficient funds");

  try {
    await User.updateOne({ _id: recipient._id }, { $inc: { balance: amount } });
  } catch (e) {
    await User.updateOne({ _id: user._id }, { $inc: { balance: amount } }); // refund if the credit fails
    throw e;
  }
  await Transaction.insertMany([
    { user: user._id, type: "transfer_out", amount, counterparty: recipient.username },
    { user: recipient._id, type: "transfer_in", amount, counterparty: user.username },
  ]);
  return { balance: sender.balance };
});
