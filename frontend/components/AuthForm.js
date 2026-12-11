"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { User, Lock, Eye, EyeOff, ArrowRight, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import AuthShell from "./AuthShell";

export default function AuthForm() {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", password: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("registered"))
      setNotice("Registration successful. Please sign in.");
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api("/login", { method: "POST", body: form, auth: false });
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("username", form.username);
      router.push("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell variant="login">
      <span className="eyebrow">Your account</span>
      <h2>Welcome back</h2>
      <p className="muted">Sign in to pick up right where you left off.</p>
      {notice && <div className="alert ok"><CheckCircle2 size={16} /> {notice}</div>}
      {error && <div className="alert err"><AlertCircle size={16} /> {error}</div>}
      <form onSubmit={submit}>
        <label>Username
          <div className="field"><User size={16} />
            <input required autoComplete="username" value={form.username} placeholder="Enter username"
              onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </div>
        </label>
        <label>Password
          <div className="field"><Lock size={16} />
            <input required type={show ? "text" : "password"} autoComplete="current-password" value={form.password}
              placeholder="Enter password" onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button type="button" className="ghost" onClick={() => setShow(!show)} aria-label="Show password">
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>
        <button className="btn primary" disabled={loading}>{loading ? "Signing in…" : "Sign in"} <ArrowRight size={16} /></button>
      </form>
      <p className="center muted">New to NexaBank? <Link href="/register">Create an account</Link></p>
      <div className="note"><ShieldCheck size={20} /><div><b>Your security matters</b><small>Your sign-in is protected by encrypted authentication.</small></div></div>
    </AuthShell>
  );
}
