"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { User, Mail, AtSign, Lock, Eye, EyeOff, ArrowRight, AlertCircle } from "lucide-react";
import { api } from "@/lib/api";
import AuthShell from "./AuthShell";

const LEVELS = ["Too short", "Weak", "Fair", "Good", "Strong"];
const score = (p) =>
  p.length < 8 ? 0 : 1 + [/[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;

export default function SignupForm() {
  const router = useRouter();
  const [f, setF] = useState({ fullName: "", email: "", username: "", password: "", confirm: "", terms: false });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const s = score(f.password);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (f.password !== f.confirm) return setError("Passwords don't match.");
    if (!f.terms) return setError("Accept the terms to create your account.");
    setLoading(true);
    try {
      const { fullName, email, username, password } = f;
      await api("/register", { method: "POST", auth: false, body: { fullName, email, username, password } });
      router.push("/?registered=1");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell variant="signup">
      <span className="eyebrow">Get started</span>
      <h2>Create account</h2>
      <p className="muted">Open your Nexa account in under a minute.</p>
      {error && <div className="alert err" role="alert"><AlertCircle size={16} /> {error}</div>}
      <form onSubmit={submit}>
        <label>Full name
          <div className="field"><User size={16} />
            <input required minLength={2} autoComplete="name" placeholder="Your full name" value={f.fullName} onChange={set("fullName")} />
          </div>
        </label>
        <label>Email
          <div className="field"><Mail size={16} />
            <input required type="email" autoComplete="email" placeholder="you@example.com" value={f.email} onChange={set("email")} />
          </div>
        </label>
        <label>Username
          <div className="field"><AtSign size={16} />
            <input required pattern="[A-Za-z0-9_]{3,20}" title="3–20 letters, numbers or underscores" autoComplete="username"
              placeholder="Choose a username" value={f.username} onChange={set("username")} />
          </div>
        </label>
        <div className="two-col">
          <label>Password
            <div className="field"><Lock size={16} />
              <input required minLength={8} type={show ? "text" : "password"} autoComplete="new-password"
                placeholder="8+ characters" value={f.password} onChange={set("password")} />
              <button type="button" className="ghost" onClick={() => setShow(!show)} aria-label="Show passwords">
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          <label>Confirm password
            <div className="field"><Lock size={16} />
              <input required type={show ? "text" : "password"} autoComplete="new-password"
                placeholder="Repeat password" value={f.confirm} onChange={set("confirm")} />
            </div>
          </label>
        </div>
        {f.password && (
          <>
            <div className="strength" data-l={s}>{[0, 1, 2, 3].map((i) => <i key={i} className={i < s ? "on" : ""} />)}</div>
            <small className="hint">Password strength: {LEVELS[s]}. Mix upper and lower case, numbers and symbols.</small>
          </>
        )}
        <label className="terms">
          <input type="checkbox" checked={f.terms} onChange={set("terms")} />
          <span>I agree to the Terms of Service and Privacy Policy.</span>
        </label>
        <button className="btn primary" disabled={loading}>{loading ? "Creating account…" : "Create account"} <ArrowRight size={16} /></button>
      </form>
      <p className="center muted">Already registered? <Link href="/">Sign in</Link></p>
    </AuthShell>
  );
}
