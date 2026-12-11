import mongoose from "mongoose";

const LoanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, required: true },
    principal: Number,
    termMonths: Number,
    apr: Number,
    emi: Number,
    totalPayable: Number,
    remaining: Number,
    status: { type: String, enum: ["active", "paid"], default: "active" },
  },
  { timestamps: true }
);

export default mongoose.models.Loan || mongoose.model("Loan", LoanSchema);
