import { route } from "@/lib/http";

export const GET = route(async ({ user }) => ({
  username: user.username,
  fullName: user.fullName,
  email: user.email,
  account_id: user.accountId,
  balance: user.balance,
  account_type: "Savings account",
}));
