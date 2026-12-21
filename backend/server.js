// NexaBank backend — Express API with MongoDB persistence and Redis cache-aside.
// Entry point referenced by backend/Dockerfile: CMD ["node", "server.js"]

import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

import { connectDB } from "./lib/mongodb.js";
import { connectRedis, cacheGet, cacheSet, cacheDel } from "./lib/cache.js";
import { HttpError, signToken, verifyToken } from "./lib/auth.js";
import { debit, credit, record } from "./lib/ledger.js";

import User from "./models/User.js";
import Transaction from "./models/Transaction.js";
import Loan from "./models/Loan.js";
import SavingsGoal from "./models/SavingsGoal.js";
import Counter from "./models/Counter.js";

dotenv.config();

const PORT = process.env.PORT || 5000;
const CACHE_TTL = parseInt(process.env.CACHE_TTL || "60", 10);

const app = express();
app.use(cors());
app.use(express.json());

// ---------- Auth middleware ----------
function authenticate(req, res, next) {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    if (!token) throw new HttpError(401, "Missing token");
    const payload = verifyToken(token);
    req.userId = payload.sub;
    next();
  } catch (e) {
    next(e);
  }
}

// ---------- Error handler ----------
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ detail: err.message });
  }
  if (err.name === "CastError") return res.status(404).json({ detail: "Not found" });
  if (err.code === 11000) {
    return res.status(409).json({
      detail: err.keyPattern?.email ? "Email already registered" : "Username already taken",
    });
  }
  console.error(err);
  return res.status(500).json({
    detail: process.env.NODE_ENV === "production" ? "Server error" : `Server error: ${err.message}`,
  });
});

// ---------- Health ----------
app.get("/health", async (_req, res) => {
  const mongoOk = mongoose.connection.readyState === 1;
  res.status(mongoOk ? 200 : 503).json({
    status: mongoOk ? "ok" : "degraded",
    mongo: mongoOk,
  });
});

// ---------- Auth ----------
app.post("/auth/register", async (req, res, next) => {
  try {
    const { username, email, password, fullName } = req.body || {};
    if (!username || !password) throw new HttpError(400, "Username and password are required");
    if (password.length < 6) throw new HttpError(400, "Password must be at least 6 characters");

    const existing = await User.findOne({ $or: [{ username }, { email }] });
    if (existing) throw new HttpError(409, "Username or email already taken");

    const passwordHash = await bcrypt.hash(password, 10);

    let accountId;
    const counter = await Counter.findByIdAndUpdate(
      { _id: "accountId" },
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    accountId = counter.seq;

    const user = await User.create({
      username: username.toLowerCase().trim(),
      email: email ? email.toLowerCase().trim() : undefined,
      password: passwordHash,
      fullName: fullName ? fullName.trim() : undefined,
      accountId,
      balance: 0,
    });

    const token = signToken(user);
    res.status(201).json({
      token,
      user: { id: user._id, username: user.username, accountId: user.accountId, balance: user.balance },
    });
  } catch (e) {
    next(e);
  }
});

app.post("/auth/login", async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) throw new HttpError(400, "Username and password are required");

    const user = await User.findOne({ username: username.toLowerCase().trim() });
    if (!user) throw new HttpError(401, "Invalid credentials");

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) throw new HttpError(401, "Invalid credentials");

    const token = signToken(user);
    res.json({
      token,
      user: { id: user._id, username: user.username, accountId: user.accountId, balance: user.balance },
    });
  } catch (e) {
    next(e);
  }
});

// ---------- Accounts / balance ----------
app.get("/account", authenticate, async (req, res, next) => {
  try {
    const key = `account:${req.userId}`;
    const cached = await cacheGet(key);
    if (cached) return res.set("X-Cache", "HIT").json(cached);

    const user = await User.findById(req.userId).select("-password");
    if (!user) throw new HttpError(404, "Account not found");

    const payload = {
      id: user._id,
      username: user.username,
      accountId: user.accountId,
      balance: user.balance,
    };
    await cacheSet(key, payload, CACHE_TTL);
    res.set("X-Cache", "MISS").json(payload);
  } catch (e) {
    next(e);
  }
});

app.post("/account/deposit", authenticate, async (req, res, next) => {
  try {
    const { amount } = req.body || {};
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, "Enter a valid amount");

    const user = await credit(req.userId, n);
    await record(user._id, "deposit", n);
    await cacheDel(`account:${req.userId}`);
    res.json({ balance: user.balance });
  } catch (e) {
    next(e);
  }
});

app.post("/account/withdraw", authenticate, async (req, res, next) => {
  try {
    const { amount } = req.body || {};
    const user = await debit(req.userId, Number(amount), "Insufficient funds");
    await record(user._id, "withdraw", Number(amount));
    await cacheDel(`account:${req.userId}`);
    res.json({ balance: user.balance });
  } catch (e) {
    next(e);
  }
});

// ---------- Transactions ----------
app.get("/transactions", authenticate, async (req, res, next) => {
  try {
    const key = `transactions:${req.userId}`;
    const cached = await cacheGet(key);
    if (cached) return res.set("X-Cache", "HIT").json(cached);

    const txs = await Transaction.find({ user: req.userId }).sort({ createdAt: -1 }).limit(50).lean();
    await cacheSet(key, txs, CACHE_TTL);
    res.set("X-Cache", "MISS").json(txs);
  } catch (e) {
    next(e);
  }
});

// ---------- Loans ----------
app.get("/loans", authenticate, async (_req, res) => {
  const loans = await Loan.find({ user: _req.userId }).sort({ createdAt: -1 }).lean();
  res.json(loans);
});

app.post("/loans", authenticate, async (req, res, next) => {
  try {
    const { principal, termMonths, apr } = req.body || {};
    const p = Number(principal);
    const n = Number(termMonths);
    const rate = Number(apr) || 12;
    if (!Number.isFinite(p) || p <= 0) throw new HttpError(400, "Enter a valid principal");
    if (![6, 12, 24, 36].includes(n)) throw new HttpError(400, "Invalid loan term");

    const r = rate / 1200;
    const emi = Math.round(((p * r) / (1 - Math.pow(1 + r, -n))) * 100) / 100;
    const totalPayable = Math.round(emi * n * 100) / 100;

    const loan = await Loan.create({
      user: req.userId,
      principal: p,
      termMonths: n,
      apr: rate,
      emi,
      totalPayable,
      remaining: totalPayable,
      status: "active",
    });
    await record(req.userId, "loan_disbursed", p);
    res.status(201).json(loan);
  } catch (e) {
    next(e);
  }
});

app.post("/loans/:id/repay", authenticate, async (req, res, next) => {
  try {
    const { amount } = req.body || {};
    const loan = await Loan.findById(req.params.id);
    if (!loan) throw new HttpError(404, "Loan not found");
    if (loan.user.toString() !== req.userId) throw new HttpError(403, "Not your loan");
    if (loan.status !== "active") throw new HttpError(400, "Loan already repaid");

    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, "Enter a valid amount");

    const user = await debit(req.userId, n, "Insufficient funds");
    loan.remaining = Math.max(0, loan.remaining - n);
    if (loan.remaining === 0) loan.status = "paid";
    await loan.save();
    await record(req.userId, "loan_repayment", n);
    await cacheDel(`account:${req.userId}`);
    res.json({ remaining: loan.remaining, status: loan.status, balance: user.balance });
  } catch (e) {
    next(e);
  }
});

// ---------- Savings goals ----------
app.get("/savings", authenticate, async (_req, res) => {
  const goals = await SavingsGoal.find({ user: _req.userId }).sort({ createdAt: -1 }).lean();
  res.json(goals);
});

app.post("/savings", authenticate, async (req, res, next) => {
  try {
    const { name, target } = req.body || {};
    if (!name || !target) throw new HttpError(400, "Name and target are required");
    const t = Number(target);
    if (!Number.isFinite(t) || t < 1) throw new HttpError(400, "Enter a valid target");

    const goal = await SavingsGoal.create({ user: req.userId, name: name.trim(), target: t });
    res.status(201).json(goal);
  } catch (e) {
    next(e);
  }
});

app.post("/savings/:id/deposit", authenticate, async (req, res, next) => {
  try {
    const { amount } = req.body || {};
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, "Enter a valid amount");

    const goal = await SavingsGoal.findById(req.params.id);
    if (!goal) throw new HttpError(404, "Savings goal not found");
    if (goal.user.toString() !== req.userId) throw new HttpError(403, "Not your goal");

    const user = await debit(req.userId, n, "Insufficient funds");
    goal.saved = Math.min(goal.target, goal.saved + n);
    await goal.save();
    await record(req.userId, "savings_deposit", n, { goal: goal._id });
    await cacheDel(`account:${req.userId}`);
    res.json({ saved: goal.saved, target: goal.target, balance: user.balance });
  } catch (e) {
    next(e);
  }
});

// ---------- Startup / shutdown ----------
let server;

async function start() {
  await connectDB();
  console.log("MongoDB connected");

  try {
    await connectRedis();
  } catch (err) {
    console.error("Redis unavailable at startup:", err.message);
  }

  server = app.listen(PORT, () => console.log(`API listening on :${PORT}`));
}

async function shutdown() {
  console.log("Shutting down...");
  server?.close();
  await Promise.allSettled([mongoose.disconnect()]);
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

start().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
