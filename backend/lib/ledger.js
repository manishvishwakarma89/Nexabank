import { HttpError } from "./auth.js";
import User from "../models/User.js";
import Transaction from "../models/Transaction.js";

// Takes money out of the main balance in ONE atomic step (never goes negative).
export async function debit(userId, amount, msg = "Insufficient funds") {
  const u = await User.findOneAndUpdate({ _id: userId, balance: { $gte: amount } }, { $inc: { balance: -amount } }, { new: true });
  if (!u) throw new HttpError(400, msg);
  return u;
}
export const credit = (userId, amount) => User.findByIdAndUpdate(userId, { $inc: { balance: amount } }, { new: true });
export const record = (user, type, amount, extra = {}) => Transaction.create({ user, type, amount, ...extra });
