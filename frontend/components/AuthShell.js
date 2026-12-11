"use client";
import { Layers, ShieldCheck, CheckCircle2 } from "lucide-react";
import ThemeToggle from "./ThemeToggle";

const COPY = {
  login: {
    eyebrow: "Banking, reimagined",
    title: <>Make every<br />move <em>matter.</em></>,
    lead: "A clearer view of your money starts here. Simple tools, thoughtful design, and banking that moves with you.",
    points: ["Your account at a glance", "Easy transfers and payments", "Activity when you need it"],
  },
  signup: {
    eyebrow: "Join Nexa Bank",
    title: <>Open your<br />account in <em>minutes.</em></>,
    lead: "Create your free account, add money, and start sending it to anyone on Nexa.",
    points: ["Set up in under a minute", "Send money to other Nexa users", "Ask Nexa AI about your account"],
  },
};

export default function AuthShell({ variant = "login", children }) {
  const c = COPY[variant];
  return (
    <div className="auth-page">
      <header className="auth-top">
        <div className="brand"><span className="logo"><Layers size={20} /></span>Nexa Bank</div>
        <div className="row gap">
          <span className="muted hide-sm"><ShieldCheck size={14} /> Secure digital banking</span>
          <ThemeToggle />
        </div>
      </header>
      <main className="auth-main">
        <section className="hero">
          <span className="eyebrow"><i className="dot" /> {c.eyebrow}</span>
          <h1>{c.title}</h1>
          <p className="lead">{c.lead}</p>
          <ul className="checks">{c.points.map((t) => <li key={t}><CheckCircle2 size={18} /> {t}</li>)}</ul>
          <div className="float-card"><small>NEXA / EVERYDAY</small><b>Move with confidence.</b><small>YOUR MONEY, IN MOTION</small></div>
        </section>
        <section className="auth-card">{children}</section>
      </main>
    </div>
  );
}
