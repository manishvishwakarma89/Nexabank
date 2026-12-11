import { route } from "@/lib/http";
import SavingsGoal from "@/models/SavingsGoal";
import Loan from "@/models/Loan";

const sum = (arr, k) => arr.reduce((a, x) => a + x[k], 0);

export const GET = route(async ({ user }) => {
  const [goals, loans] = await Promise.all([
    SavingsGoal.find({ user: user._id }).lean(),
    Loan.find({ user: user._id, status: "active" }).lean(),
  ]);
  const savings = sum(goals, "saved");
  const debt = sum(loans, "remaining");
  return {
    profile: { fullName: user.fullName, username: user.username, email: user.email, accountId: user.accountId, createdAt: user.createdAt },
    main: user.balance, savings, debt, netWorth: user.balance + savings - debt,
    goals: goals.length, loans: loans.length,
  };
});
