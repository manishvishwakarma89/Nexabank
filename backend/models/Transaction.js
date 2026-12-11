import mongoose from "mongoose";

export const TX_TYPES = [
  "deposit", "withdraw", "transfer_in", "transfer_out", "payment",
  "savings_deposit", "savings_withdraw", "loan_disbursed", "loan_repayment",
];

const TransactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, required: true },
    type: { type: String, enum: TX_TYPES, required: true },
    amount: { type: Number, required: true },
    counterparty: String,
    note: String,
  },
  { timestamps: true }
);

export default mongoose.models.Transaction || mongoose.model("Transaction", TransactionSchema);
