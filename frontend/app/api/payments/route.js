import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import { debit, record } from "@/lib/ledger";
import { BILLERS } from "@/lib/constants";

export const POST = route(async ({ user, body }) => {
  const amount = parseAmount(body.amount);
  const reference = String(body.reference || "").trim();
  if (!BILLERS.includes(body.biller)) throw new HttpError(400, "Choose a biller");
  if (reference.length < 3 || reference.length > 30) throw new HttpError(400, "Enter the account or reference number (3–30 characters)");
  const updated = await debit(user._id, amount);
  await record(user._id, "payment", amount, { counterparty: body.biller, note: reference });
  return { balance: updated.balance };
});
