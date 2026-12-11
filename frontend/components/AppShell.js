"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home, Wallet, ArrowLeftRight, Receipt, CreditCard, PiggyBank, Landmark, TrendingUp,
  LifeBuoy, Settings, Search, Bell, LogOut, Menu, Sparkles, Layers,
} from "lucide-react";
import { api, getToken } from "@/lib/api";
import ThemeToggle from "./ThemeToggle";
import ChatWidget from "./ChatWidget";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx); // { me, refresh, notify }

// href null = not built yet
const NAV = [
  ["Overview", "/dashboard", Home], ["Accounts", "/accounts", Wallet], ["Transactions", "/transactions", ArrowLeftRight],
  ["Payments", "/payments", Receipt], ["Cards", null, CreditCard], ["Savings", "/savings", PiggyBank],
  ["Loans", "/loans", Landmark], ["Investments", null, TrendingUp],
];

export default function AppShell({ children }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState(null);
  const [toast, setToast] = useState(null);
  const [menu, setMenu] = useState(false);

  const logout = useCallback(() => {
    localStorage.removeItem("token"); localStorage.removeItem("username"); router.push("/");
  }, [router]);
  const refresh = useCallback(async () => { try { setMe(await api("/balance")); } catch { logout(); } }, [logout]);
  const notify = useCallback((t) => { setToast(t); setTimeout(() => setToast(null), 3500); }, []);

  useEffect(() => { if (!getToken()) return router.replace("/"); refresh(); }, [refresh, router]);
  useEffect(() => setMenu(false), [path]);

  if (!me) return <div className="boot">Loading…</div>;
  const initial = me.username.charAt(0).toUpperCase();

  return (
    <Ctx.Provider value={{ me, refresh, notify }}>
      <div className="shell">
        {menu && <div className="scrim" onClick={() => setMenu(false)} />}
        <aside className={`side ${menu ? "open" : ""}`}>
          <div className="brand"><span className="logo"><Layers size={20} /></span>Nexa Bank</div>
          <small className="label">Banking</small>
          <nav>
            {NAV.map(([name, href, Icon]) =>
              href ? (
                <Link key={name} href={href} className={path === href ? "active" : ""}><Icon size={18} /> {name}</Link>
              ) : (
                <a key={name} className="soon" aria-disabled="true"><Icon size={18} /> {name}<small>Soon</small></a>
              )
            )}
          </nav>
          <nav className="bottom">
            <a href="#"><LifeBuoy size={18} /> Support</a>
            <a href="#"><Settings size={18} /> Settings</a>
          </nav>
          <div className="upsell">
            <span className="chip-ico"><Sparkles size={18} /></span>
            <b>Upgrade to NexaBank Plus</b>
            <small>Higher limits, better rewards and exclusive benefits.</small>
          </div>
        </aside>

        <div className="main">
          <header className="top">
            <button className="icon-btn menu-btn" onClick={() => setMenu(true)} aria-label="Menu"><Menu size={18} /></button>
            <nav className="tabs hide-sm">
              <Link href="/dashboard" className={path === "/dashboard" ? "on" : ""}>Overview</Link>
              <Link href="/transactions" className={path === "/transactions" ? "on" : ""}>Transactions</Link>
              <Link href="/payments" className={path === "/payments" ? "on" : ""}>Payments</Link>
            </nav>
            <div className="search hide-md"><Search size={16} /><input placeholder="Search transactions, bills, or help…" /></div>
            <div className="row gap">
              <button className="icon-btn" aria-label="Notifications"><Bell size={18} /></button>
              <span className="avatar">{initial}</span><b className="hide-sm">{me.username}</b>
              <ThemeToggle />
              <button className="btn outline hide-sm" onClick={logout}><LogOut size={16} /> Sign out</button>
            </div>
          </header>
          <div className="content">{children}</div>
        </div>

        {toast && <div className={`toast ${toast.ok ? "ok" : "err"}`} role="status">{toast.text}</div>}
        <ChatWidget />
      </div>
    </Ctx.Provider>
  );
}
