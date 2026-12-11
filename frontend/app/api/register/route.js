import bcrypt from "bcryptjs";
import { route } from "@/lib/http";
import { HttpError } from "@/lib/auth";
import User from "@/models/User";
import Counter from "@/models/Counter";

export const POST = route(async ({ body }) => {
  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");

  if (fullName.length < 2) throw new HttpError(400, "Enter your full name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address");
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, "Username must be 3–20 letters, numbers or underscores");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
  if (await User.exists({ username })) throw new HttpError(409, "Username already taken");
  if (await User.exists({ email })) throw new HttpError(409, "Email already registered");

  const counter = await Counter.findOneAndUpdate({ _id: "account" }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  await User.create({ fullName, email, username, password: await bcrypt.hash(password, 10), accountId: counter.seq });
  return { message: "Registration successful" };
}, { auth: false });
