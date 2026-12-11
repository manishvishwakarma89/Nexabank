import bcrypt from "bcryptjs";
import { route } from "@/lib/http";
import { HttpError, signToken } from "@/lib/auth";
import User from "@/models/User";

export const POST = route(async ({ body }) => {
  const user = await User.findOne({ username: String(body.username || "").trim().toLowerCase() });
  const ok = user && (await bcrypt.compare(String(body.password || ""), user.password));
  if (!ok) throw new HttpError(401, "Invalid username or password");
  return { access_token: signToken(user) };
}, { auth: false });
