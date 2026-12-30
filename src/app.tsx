import { useCallback, useEffect, useRef, useState } from "react";
import { useAgent } from "agents/react";

type Message = { id: string; role: "user" | "assistant"; text: string; status: "pending" | "done" | "error" };

export default function App() {
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [dark, setDark] = useState(() => localStorage.getItem("theme") !== "light");
  const end = useRef<HTMLDivElement>(null);
  const agent = useAgent({
    agent: "PiGrowthAgent",
    name: "oplerou-growth",
    onOpen: useCallback(() => setConnected(true), []),
    onClose: useCallback(() => setConnected(false), []),
    onError: useCallback(() => setConnected(false), []),
    onMessage: useCallback((event: MessageEvent) => {
      try {
        const data = JSON.parse(String(event.data));
        if (data.type === "history" && Array.isArray(data.messages)) {
          setMessages(data.messages);
        } else if (data.type === "message" && data.message) {
          const message = data.message as Message;
          setMessages(old => old.some(m => m.id === message.id)
            ? old.map(m => m.id === message.id ? message : m)
            : [...old, message]);
        }
      } catch { /* Ignore SDK control frames */ }
    }, [])
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-mode", dark ? "dark" : "light");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  function submit(text = input) {
    const value = text.trim();
    if (!connected || !value) return;
    const id = crypto.randomUUID();
    agent.send(JSON.stringify({ type: "submit", id, text: value }));
    setInput("");
  }

  return (
    <main className="min-h-screen bg-kumo-elevated text-kumo-default flex flex-col">
      <header className="border-b border-kumo-line px-5 py-4 flex items-center justify-between">
        <div>
          <h1 className="font-semibold text-lg">O’Plérou Studio</h1>
          <p className="text-sm text-kumo-subtle">Agent de développement commercial · Pi</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs" role="status">{connected ? "Connecté" : "Déconnecté"}</span>
          <button type="button" onClick={() => setDark(!dark)} aria-label="Changer le thème">{dark ? "Clair" : "Sombre"}</button>
        </div>
      </header>
      <section aria-label="Missions" className="flex-1 w-full max-w-3xl mx-auto p-5 space-y-4">
        {!messages.length && <div className="py-12">
          <h2 className="text-xl font-semibold">Quelle mission lancer ?</h2>
          <div className="flex flex-wrap gap-2 mt-4">
            {["Identifier 10 partenaires de licence pour Zouzoukwa", "Analyser les opportunités de vente des polices", "Trouver des conférences rémunérées"].map(p => (
              <button key={p} type="button" disabled={!connected} onClick={() => submit(p)} className="border border-kumo-line rounded-lg p-3 text-left text-sm">{p}</button>
            ))}
          </div>
        </div>}
        {messages.map(m => <article key={m.id} className={m.role === "user" ? "ml-auto max-w-[85%] rounded-xl bg-kumo-contrast text-kumo-inverse p-4" : "max-w-[90%] rounded-xl bg-kumo-base p-4"}>
          <p className="text-xs opacity-70 mb-2">{m.role === "user" ? "Mission" : "Agent"} · {m.status === "pending" ? "En cours" : m.status === "error" ? "Erreur" : "Terminé"}</p>
          <div className="whitespace-pre-wrap break-words">{m.text || "Exécution de la mission…"}</div>
        </article>)}
        <div ref={end}/>
      </section>
      <form className="w-full max-w-3xl mx-auto p-5 flex gap-2" onSubmit={e => { e.preventDefault(); submit(); }}>
        <textarea aria-label="Mission" placeholder="Décris une mission…" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if(e.key === "Enter" && !e.shiftKey){e.preventDefault(); submit();} }} rows={2} className="flex-1 rounded-lg border border-kumo-line bg-kumo-base p-3" />
        <button type="submit" disabled={!connected || !input.trim()} className="rounded-lg bg-kumo-contrast text-kumo-inverse px-5 disabled:opacity-40">Lancer</button>
      </form>
    </main>
  );
}
