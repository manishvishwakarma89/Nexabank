// NexaBank backend — Express API with MongoDB persistence and Redis cache-aside.
// Serves the /api/* contract consumed by the frontend (frontend/lib/api.js).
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
const LOAN = { apr: 12, terms: [6, 12, 24, 36], min: 100, max: 50000, maxActive: 3 };
const emi = (p, n, apr = LOAN.apr) => {
  const r = apr / 1200;
  return Math.round(((p * r) / (1 - Math.pow(1 + r, -n))) * 100) / 100;
};

const app = express();
app.use(cors());
app.use(express.json());

const TX_GROUPS = {
  deposit: ["deposit"], withdraw: ["withdraw"], transfer: ["transfer_in", "transfer_out"],
  payment: ["payment"], savings: ["savings_deposit", "savings_withdraw"],
  loan: ["loan_disbursed", "loan_repayment"],
};
const INFLOW = ["deposit", "transfer_in", "savings_withdraw", "loan_disbursed"];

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
app.post("/api/register", async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const username = String(req.body.username || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (fullName.length < 2) throw new HttpError(400, "Enter your full name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email address");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, "Username must be 3–20 letters, numbers or underscores");
    if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
    if (await User.exists({ username })) throw new HttpError(409, "Username already taken");
    if (await User.exists({ email })) throw new HttpError(409, "Email already registered");

    const counter = await Counter.findOneAndUpdate(
      { _id: "account" }, { $inc: { seq: 1 } }, { upsert: true, new: true }
    );
    await User.create({
      fullName, email, username,
      password: await bcrypt.hash(password, 10),
      accountId: counter.seq,
    });
    res.json({ message: "Registration successful" });
  } catch (e) {
    next(e);
  }
});

app.post("/api/login", async (req, res, next) => {
  try {
    const user = await User.findOne({
      username: String(req.body.username || "").trim().toLowerCase(),
    });
    const ok = user && (await bcrypt.compare(String(req.body.password || ""), user.password));
    if (!ok) throw new HttpError(401, "Invalid username or password");
    res.json({ access_token: signToken(user) });
  } catch (e) {
    next(e);
  }
});

// ---------- Account / balance ----------
app.get("/api/balance", authenticate, async (req, res, next) => {
  try {
    const key = `balance:${req.userId}`;
    const cached = await cacheGet(key);
    if (cached) return res.set("X-Cache", "HIT").json(cached);

    const user = await User.findById(req.userId);
    if (!user) throw new HttpError(404, "Account not found");

    const payload = {
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      account_id: user.accountId,
      balance: user.balance,
      account_type: "Savings account",
    };
    await cacheSet(key, payload, CACHE_TTL);
    res.set("X-Cache", "MISS").json(payload);
  } catch (e) {
    next(e);
  }
});

app.get("/api/accounts", authenticate, async (req, res, next) => {
  try {
    const key = `accounts:${req.userId}`;
    const cached = await cacheGet(key);
    if (cached) return res.set("X-Cache", "HIT").json(cached);

    const [user, goals, loans] = await Promise.all([
      User.findById(req.userId),
      SavingsGoal.find({ user: req.userId }).lean(),
      Loan.find({ user: req.userId, status: "active" }).lean(),
    ]);
    if (!user) throw new HttpError(404, "Account not found");

    const sum = (arr, k) => arr.reduce((a, x) => a + (x[k] || 0), 0);
    const savings = sum(goals, "saved");
    const debt = sum(loans, "remaining");
    const payload = {
      profile: {
        fullName: user.fullName, username: user.username, email: user.email,
        accountId: user.accountId, createdAt: user.createdAt,
      },
      main: user.balance, savings, debt,
      netWorth: user.balance + savings - debt,
      goals: goals.length, loans: loans.length,
    };
    await cacheSet(key, payload, CACHE_TTL);
    res.set("X-Cache", "MISS").json(payload);
  } catch (e) {
    next(e);
  }
});

app.post("/api/deposit", authenticate, async (req, res, next) => {
  try {
    const amount = parseAmount(req.body.amount);
    const user = await credit(req.userId, amount);
    await record(user._id, "deposit", amount);
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`);
    res.json({ balance: user.balance });
  } catch (e) {
    next(e);
  }
});

app.post("/api/withdraw", authenticate, async (req, res, next) => {
  try {
    const amount = parseAmount(req.body.amount);
    const user = await debit(req.userId, amount, "Insufficient funds");
    await record(user._id, "withdraw", amount);
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`);
    res.json({ balance: user.balance });
  } catch (e) {
    next(e);
  }
});

app.post("/api/transfer", authenticate, async (req, res, next) => {
  try {
    const amount = parseAmount(req.body.amount);
    const to = String(req.body.recipient || "").trim().toLowerCase();
    if (!to) throw new HttpError(400, "Enter a recipient username");
    if (to === (await User.findById(req.userId)).username) throw new HttpError(400, "You can't transfer to yourself");

    const recipient = await User.findOne({ username: to });
    if (!recipient) throw new HttpError(404, "Recipient not found");

    const sender = await User.findOneAndUpdate(
      { _id: req.userId, balance: { $gte: amount } },
      { $inc: { balance: -amount } }, { new: true }
    );
    if (!sender) throw new HttpError(400, "Insufficient funds");

    try {
      await User.updateOne({ _id: recipient._id }, { $inc: { balance: amount } });
    } catch (e) {
      await User.updateOne({ _id: req.userId }, { $inc: { balance: amount } });
      throw e;
    }
    await Transaction.insertMany([
      { user: req.userId, type: "transfer_out", amount, counterparty: recipient.username },
      { user: recipient._id, type: "transfer_in", amount, counterparty: sender.username },
    ]);
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`);
    res.json({ balance: sender.balance });
  } catch (e) {
    next(e);
  }
});

app.post("/api/payments", authenticate, async (req, res, next) => {
  try {
    const BILLERS = ["Electricity", "Water", "Gas", "Internet", "Mobile", "Rent", "Insurance"];
    const amount = parseAmount(req.body.amount);
    const reference = String(req.body.reference || "").trim();
    if (!BILLERS.includes(req.body.biller)) throw new HttpError(400, "Choose a biller");
    if (reference.length < 3 || reference.length > 30) throw new HttpError(400, "Enter the account or reference number (3–30 characters)");
    const user = await debit(req.userId, amount, "Insufficient funds");
    await record(req.userId, "payment", amount, { counterparty: req.body.biller, note: reference });
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`);
    res.json({ balance: user.balance });
  } catch (e) {
    next(e);
  }
});

// ---------- Transactions ----------
app.get("/api/transactions", authenticate, async (req, res, next) => {
  try {
    const { type, q, page: pageQuery } = req.query;
    const limit = 10;
    const page = Math.max(1, parseInt(String(pageQuery || "1")) || 1);
    const filter = { user: req.userId };
    if (TX_GROUPS[type]) filter.type = { $in: TX_GROUPS[type] };
    if (q) {
      const safe = String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.counterparty = new RegExp(safe, "i");
    }

    const [items, total, sums] = await Promise.all([
      Transaction.find(filter).sort({ createdAt: -1 })
        .skip((page - 1) * limit).limit(limit).lean(),
      Transaction.countDocuments(filter),
      Transaction.aggregate([
        { $match: { user: req.userId } },
        { $group: { _id: "$type", total: { $sum: "$amount" } } },
      ]),
    ]);
    let moneyIn = 0, moneyOut = 0;
    sums.forEach((s) => (INFLOW.includes(s._id) ? (moneyIn += s.total) : (moneyOut += s.total)));

    const payload = {
      items, total, page, pages: Math.max(1, Math.ceil(total / limit)),
      summary: { in: moneyIn, out: moneyOut },
    };
    res.json(payload);
  } catch (e) {
    next(e);
  }
});

// ---------- Loans ----------
app.get("/api/loans", authenticate, async (req, res, next) => {
  try {
    const key = `loans:${req.userId}`;
    const cached = await cacheGet(key);
    if (cached) return res.set("X-Cache", "HIT").json(cached);

    const loans = await Loan.find({ user: req.userId }).sort({ createdAt: -1 }).lean();
    const outstanding = loans.filter((l) => l.status === "active")
      .reduce((a, l) => a + l.remaining, 0);
    const payload = { loans, outstanding };
    await cacheSet(key, payload, CACHE_TTL);
    res.set("X-Cache", "MISS").json(payload);
  } catch (e) {
    next(e);
  }
});

app.post("/api/loans", authenticate, async (req, res, next) => {
  try {
    const principal = parseAmount(req.body.amount);
    const term = Number(req.body.termMonths);
    if (principal < LOAN.min || principal > LOAN.max)
      throw new HttpError(400, `Loan amount must be between $${LOAN.min} and $${LOAN.max}`);
    if (!LOAN.terms.includes(term)) throw new HttpError(400, "Choose a valid loan term");
    if ((await Loan.countDocuments({ user: req.userId, status: "active" })) >= LOAN.maxActive)
      throw new HttpError(400, `You can have up to ${LOAN.maxActive} active loans`);

    const monthly = emi(principal, term);
    const total = Math.round(monthly * term * 100) / 100;
    const loan = await Loan.create({
      user: req.userId, principal, termMonths: term, apr: LOAN.apr,
      emi: monthly, totalPayable: total, remaining: total,
    });
    const updated = await credit(req.userId, principal);
    await record(req.userId, "loan_disbursed", principal, { counterparty: `${term}-month loan` });
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`, `loans:${req.userId}`);
    res.json({ loan, balance: updated.balance });
  } catch (e) {
    next(e);
  }
});

app.post("/api/loans/:id", authenticate, async (req, res, next) => {
  try {
    const loan = await Loan.findOne({ _id: req.params.id, user: req.userId, status: "active" });
    if (!loan) throw new HttpError(404, "Active loan not found");
    const amount = Math.min(
      req.body.amount ? parseAmount(req.body.amount) : loan.emi,
      loan.remaining,
    );

    await debit(req.userId, amount);
    const updated = await Loan.findOneAndUpdate(
      { _id: loan._id, remaining: { $gte: amount } },
      { $inc: { remaining: -amount } }, { new: true }
    );
    if (!updated) {
      await credit(req.userId, amount);
      throw new HttpError(409, "Loan changed, please try again");
    }
    if (updated.remaining < 0.005) {
      updated.remaining = 0;
      updated.status = "paid";
      await updated.save();
    }
    await record(req.userId, "loan_repayment", amount, { counterparty: `$${loan.principal} loan` });
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`, `loans:${req.userId}`);
    res.json({ remaining: updated.remaining, status: updated.status });
  } catch (e) {
    next(e);
  }
});

// ---------- Savings goals ----------
app.get("/api/savings", authenticate, async (req, res, next) => {
  try {
    const key = `savings:${req.userId}`;
    const cached = await cacheGet(key);
    if (cached) return res.set("X-Cache", "HIT").json(cached);

    const goals = await SavingsGoal.find({ user: req.userId }).sort({ createdAt: 1 }).lean();
    const payload = {
      goals,
      total: goals.reduce((a, g) => a + g.saved, 0),
    };
    await cacheSet(key, payload, CACHE_TTL);
    res.set("X-Cache", "MISS").json(payload);
  } catch (e) {
    next(e);
  }
});

app.post("/api/savings", authenticate, async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    if (!name || name.length > 40) throw new HttpError(400, "Give your goal a name (up to 40 characters)");
    if ((await SavingsGoal.countDocuments({ user: req.userId })) >= 20)
      throw new HttpError(400, "You can have up to 20 goals");
    const goal = await SavingsGoal.create({
      user: req.userId, name, target: parseAmount(req.body.target),
    });
    res.json({ goal });
  } catch (e) {
    next(e);
  }
});

app.post("/api/savings/:id", authenticate, async (req, res, next) => {
  try {
    const amount = parseAmount(req.body.amount);
    const goal = await SavingsGoal.findOne({ _id: req.params.id, user: req.userId });
    if (!goal) throw new HttpError(404, "Goal not found");

    if (req.body.action === "deposit") {
      await debit(req.userId, amount);
      await SavingsGoal.updateOne({ _id: goal._id }, { $inc: { saved: amount } });
      await record(req.userId, "savings_deposit", amount, { counterparty: goal.name });
    } else if (req.body.action === "withdraw") {
      const g = await SavingsGoal.findOneAndUpdate(
        { _id: goal._id, saved: { $gte: amount } }, { $inc: { saved: -amount } }
      );
      if (!g) throw new HttpError(400, "Not enough saved in this goal");
      await credit(req.userId, amount);
      await record(req.userId, "savings_withdraw", amount, { counterparty: goal.name });
    } else {
      throw new HttpError(400, "Unknown action");
    }
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`, `savings:${req.userId}`);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

app.delete("/api/savings/:id", authenticate, async (req, res, next) => {
  try {
    const goal = await SavingsGoal.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!goal) throw new HttpError(404, "Goal not found");
    if (goal.saved > 0) {
      await credit(req.userId, goal.saved);
      await record(req.userId, "savings_withdraw", goal.saved, { counterparty: goal.name });
    }
    await cacheDel(`balance:${req.userId}`, `accounts:${req.userId}`, `savings:${req.userId}`);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

// ---------- Chat ----------
app.post("/api/chat", authenticate, async (req, res, next) => {
  try {
    const usd = (n) => `$${n.toFixed(2)}`;
    const msg = String(req.body.message || "").toLowerCase();
    const user = await User.findById(req.userId);
    let reply;

    if (/saving|goal/.test(msg)) {
      const goals = await SavingsGoal.find({ user: req.userId });
      reply = goals.length
        ? `You've saved ${usd(goals.reduce((a, g) => a + g.saved, 0))} across ${goals.length} goal(s):\n` +
          goals.map((g) => `• ${g.name}: ${usd(g.saved)} of ${usd(g.target)}`).join("\n")
        : "You don't have any savings goals yet. Create one on the Savings page.";
    } else if (/loan|owe|debt/.test(msg)) {
      const loans = await Loan.find({ user: req.userId, status: "active" });
      reply = loans.length
        ? `You owe ${usd(loans.reduce((a, l) => a + l.remaining, 0))} across ${loans.length} active loan(s). Next instalments: ${loans.map((l) => usd(l.emi)).join(", ")}.`
        : "You have no active loans.";
    } else if (/balance|how much/.test(msg)) {
      reply = `Your current balance is ${usd(user.balance)}.`;
    } else if (/transaction|activity|history|recent/.test(msg)) {
      const tx = await Transaction.find({ user: req.userId }).sort({ createdAt: -1 }).limit(5);
      reply = tx.length
        ? "Your latest transactions:\n" + tx.map((t) =>
            `• ${t.type.replace("_", " ")} ${usd(t.amount)}${t.counterparty ? ` (${t.counterparty})` : ""}`
          ).join("\n")
        : "You have no transactions yet.";
    } else if (/account (id|number)/.test(msg)) {
      reply = `Your account ID is #${user.accountId}.`;
    } else {
      reply = "I can help with your balance, transactions, savings, loans and account ID. Try “show my savings”.";
    }
    res.json({ reply });
  } catch (e) {
    next(e);
  }
});

function parseAmount(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, "Enter a valid amount");
  return Math.round(n * 100) / 100;
}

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
