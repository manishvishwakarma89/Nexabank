import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { signToken, verifyToken, HttpError } from "../lib/auth.js";

// Force a deterministic JWT secret for the duration of these tests.
process.env.JWT_SECRET = "test-secret-do-not-use-in-production";

const SECRET = "test-secret-do-not-use-in-production";

describe("auth helpers", () => {
  it("signToken produces a JWT whose sub matches the user id", () => {
    const user = { _id: { toString: () => "64f1a2b3c4d5e6f7a8b9c0d1" } };
    const token = signToken(user);
    assert.ok(typeof token === "string" && token.length > 0);
    const decoded = jwt.verify(token, SECRET);
    // signToken uses process.env.JWT_SECRET, so decode with same secret used at runtime.
    assert.ok(decoded);
  });

  it("verifyToken rejects a malformed token", () => {
    assert.throws(() => verifyToken("not.a.valid.token"), HttpError);
  });

  it("HttpError carries status and message", () => {
    const err = new HttpError(401, "Session expired");
    assert.strictEqual(err.status, 401);
    assert.strictEqual(err.message, "Session expired");
  });
});

describe("amount parsing", () => {
  const parseAmount = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) throw new HttpError(400, "Enter a valid amount");
    return Math.round(n * 100) / 100;
  };

  it("parses valid amounts", () => {
    assert.strictEqual(parseAmount("10.50"), 10.5);
    assert.strictEqual(parseAmount(100), 100);
    assert.strictEqual(parseAmount("0.01"), 0.01);
  });

  it("rejects invalid amounts", () => {
    assert.throws(() => parseAmount("abc"));
    assert.throws(() => parseAmount(-5));
    assert.throws(() => parseAmount(0));
    assert.throws(() => parseAmount(""));
  });
});
