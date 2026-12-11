"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, X, Send, MessageCircle } from "lucide-react";
import { api } from "@/lib/api";

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState([
    { role: "bot", text: "Hi! I'm Nexa AI. Ask me about your balance, transactions, or everyday banking." },
  ]);
  const end = useRef(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, open]);

  const send = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setMsgs((m) => [...m, { role: "user", text }]);
    setBusy(true);
    try {
      const data = await api("/chat", { method: "POST", body: { message: text } });
      setMsgs((m) => [...m, { role: "bot", text: data.reply || data.response }]);
    } catch (err) {
      setMsgs((m) => [...m, { role: "bot", text: "Sorry, I couldn't reach the assistant. Try again." }]);
    } finally { setBusy(false); }
  };

  if (!open)
    return <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Open Nexa AI"><MessageCircle size={22} /></button>;

  return (
    <aside className="chat" role="dialog" aria-label="Nexa AI">
      <header>
        <span className="chat-ico"><Sparkles size={18} /></span>
        <div><b>Nexa AI</b><small><i className="dot ok" /> Banking assistant</small></div>
        <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
      </header>
      <div className="chat-body">
        {msgs.map((m, i) => <div key={i} className={`bubble ${m.role}`}>{m.text}</div>)}
        {busy && <div className="bubble bot typing">…</div>}
        <div ref={end} />
      </div>
      <form onSubmit={send}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask Nexa AI…" autoFocus />
        <button className="send" aria-label="Send"><Send size={18} /></button>
      </form>
      <small className="disclaimer">AI responses can make mistakes. Verify important details.</small>
    </aside>
  );
}
