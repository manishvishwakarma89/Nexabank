import mongoose from "mongoose";
// Hands out sequential account IDs (#1, #2, ...).
const CounterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
export default mongoose.models.Counter || mongoose.model("Counter", CounterSchema);
