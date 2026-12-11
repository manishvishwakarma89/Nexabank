import jwt from "jsonwebtoken";

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const signToken = (user) =>
  jwt.sign({ sub: user._id.toString() }, process.env.JWT_SECRET, { expiresIn: "7d" });

export function verifyToken(token) {
  try { return jwt.verify(token, process.env.JWT_SECRET); }
  catch { throw new HttpError(401, "Session expired. Please sign in again."); }
}
