import { route, parseAmount } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import SavingsGoal from "@/models/SavingsGoal";

export const GET = route(async ({ user }) => {
  const goals = await SavingsGoal.find({ user: user._id }).sort({ createdAt: 1 }).lean();
  return { goals, total: goals.reduce((a, g) => a + g.saved, 0) };
});

export const POST = route(async ({ user, body }) => {
  const name = String(body.name || "").trim();
  if (!name || name.length > 40) throw new HttpError(400, "Give your goal a name (up to 40 characters)");
  if (await SavingsGoal.countDocuments({ user: user._id }) >= 20) throw new HttpError(400, "You can have up to 20 goals");
  return { goal: await SavingsGoal.create({ user: user._id, name, target: parseAmount(body.target) }) };
});
