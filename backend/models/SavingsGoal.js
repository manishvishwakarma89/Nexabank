import mongoose from "mongoose";

const SavingsGoalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    target: { type: Number, required: true, min: 1 },
    saved: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.models.SavingsGoal || mongoose.model("SavingsGoal", SavingsGoalSchema);
