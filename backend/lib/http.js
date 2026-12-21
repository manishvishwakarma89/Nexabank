import { NextResponse } from "next/server";
import { connectDB } from "./mongodb";
import { HttpError, verifyToken } from "./auth";
import User from "./models/User.js";

const json = (data, status = 200) => NextResponse.json(data, { status });

// Wraps a handler: connects to DB, checks the JWT, and passes { user, body, params, query }.
export function route(handler, { auth = true } = {}) {
  return async (req, ctx) => {
    try {
      await connectDB();
      let user = null;
      if (auth) {
        const token = (req.headers.get("authorization") || "").replace("Bearer ", "");
        user = await User.findById(verifyToken(token).sub);
        if (!user) throw new HttpError(401, "Account not found");
      }
      const body = ["GET", "DELETE"].includes(req.method) ? {} : await req.json().catch(() => ({}));
      const params = ctx?.params ? await ctx.params : {};
      const query = Object.fromEntries(new URL(req.url).searchParams);
      return json(await handler({ user, body, params, query }));
    } catch (e) {
      if (e instanceof HttpError) return json({ detail: e.message }, e.status);
      if (e.name === "CastError") return json({ detail: "Not found" }, 404);
      if (e.code === 11000) return json({ detail: e.keyPattern?.email ? "Email already registered" : "Username already taken" }, 409);
      console.error(e);
      return json({ detail: process.env.NODE_ENV === "production" ? "Server error" : `Server error: ${e.message}` }, 500);
    }
  };
}

export function parseAmount(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, "Enter a valid amount");
  return Math.round(n * 100) / 100;
}
