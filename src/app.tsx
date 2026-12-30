import { useAgent } from "agents/react";
import { useCallback, useEffect, useRef, useState } from "react";

type PiMessage = { role: string; content?: string | Array<{type?:string;text?:string;thinking?:string;name?:string;arguments?:unknown}>; errorMessage?: string };
function messageText(message: PiMessage): string {
  if (typeof message.content === "string") return message.content;
  return (message.content ?? []).map(part => part.type === "text" ? part.text ?? "" : part.type === "thinking" ? part.thinking ?? "" : part.type === "toolCall" ? "Outil : " + part.name + "\n" + JSON.stringify(part.arguments ?? {}) : "").filter(Boolean).join("\n");
}
function readView(view: any): { messages: Array<{id:string;role:string;text:string}>; live:string; running:boolean; error:string } {
  const items = Array.isArray(view?.items) ? view.items : [];
  const messages = items.flatMap((item:any) => {
    if (item.kind !== "entry" || !item.entry?.model?.length) return [];
    const m = item.entry.model[0] as PiMessage;
    if (m.role === "system" || m.role === "toolResult") return [];
    return [{id:String(item.entry.id),role:m.role,text:messageText(m)}];
  });
  const live = view?.docs?.["pi.live"]?.generation?.message as PiMessage | undefined;
  return {messages,live:live ? messageText(live) : "",running:Boolean(view?.docs?.["pi.live"]?.run),error:live?.errorMessage ?? ""};
}
export default function App() {
  const [connected,setConnected] = useState(false);
  const [input,setInput] = useState("");
  const [state,setState] = useState({messages:[] as Array<{id:string;role:string;text:string}>,live:"",running:false,error:""});
  const [dark,setDark] = useState(() => localStorage.getItem("theme") !== "light");
  const end = useRef<HTMLDivElement>(null);
  const agent = useAgent({
    agent:"PiGrowthAgent",
    name:"oplerou-growth",
    onOpen:useCallback(() => setConnected(true),[]),
    onClose:useCallback(() => setConnected(false),[]),
    onError:useCallback(() => setConnected(false),[]),
    onMessage:useCallback((event:MessageEvent) => {
      try {
        const data = JSON.parse(String(event.data));
        if (data.type === "view") setState(readView(data.view));
        if (data.type === "error") setState(s => ({...s,error:data.message}));
      } catch { /* Ignore non-JSON WebSocket frames. */ }
    },[])
  });
  useEffect(() => {
    document.documentElement.setAttribute("data-mode",dark ? "dark" : "light");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    localStorage.setItem("theme",dark ? "dark" : "light");
  },[dark]);
  useEffect(() => { end.current?.scrollIntoView({behavior:"smooth"}); },[state]);
  function submit(text=input) {
    const value=text.trim();
    if (!connected || !value) return;
    agent.send(JSON.stringify({type:"submit",id:crypto.randomUUID(),text:value}));
    setInput("");
  }
  return <main className="min-h-screen flex flex-col bg-kumo-elevated text-kumo-default">
    <header className="flex items-center justify-between border-b border-kumo-line px-5 py-4">
      <div><h1 className="text-lg font-semibold">O’Plérou Studio</h1><p className="text-sm text-kumo-subtle">Agent de développement commercial · Pi</p></div>
      <div className="flex items-center gap-4"><span className="text-xs" role="status">{connected ? "Connecté" : "Connexion…"}</span><button onClick={()=>setDark(v=>!v)}>{dark ? "Mode clair" : "Mode sombre"}</button></div>
    </header>
    <section aria-label="Missions" className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-5">
      {!state.messages.length && !state.running && <div className="py-12"><h2 className="text-xl font-semibold">Quelle mission lancer ?</h2><div className="mt-4 flex flex-wrap gap-2">{["Identifier des partenaires de licence pour Zouzoukwa","Analyser les opportunités commerciales des polices","Trouver des conférences rémunérées"].map(p=><button key={p} disabled={!connected} onClick={()=>submit(p)} className="rounded-lg border border-kumo-line p-3 text-left text-sm disabled:opacity-40">{p}</button>)}</div></div>}
      {state.messages.map(m=><article key={m.id} className={m.role==="user" ? "ml-auto max-w-[85%] rounded-xl bg-kumo-contrast p-4 text-kumo-inverse" : "max-w-[90%] rounded-xl bg-kumo-base p-4"}><p className="mb-2 text-xs opacity-60">{m.role==="user" ? "Mission" : "Agent"}</p><div className="whitespace-pre-wrap break-words">{m.text}</div></article>)}
      {state.live && <article className="max-w-[90%] rounded-xl bg-kumo-base p-4"><p className="mb-2 text-xs opacity-60">Pi · En cours</p><div className="whitespace-pre-wrap break-words">{state.live}</div></article>}
      {state.running && !state.live && <p className="text-sm text-kumo-subtle">Mission en cours…</p>}
      {state.error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm">{state.error}</p>}
      <div ref={end}/>
    </section>
    <form className="mx-auto flex w-full max-w-3xl gap-2 p-5" onSubmit={e=>{e.preventDefault();submit();}}>
      <textarea aria-label="Mission" placeholder="Décris une mission…" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();submit();}}} rows={2} className="flex-1 rounded-lg border border-kumo-line bg-kumo-base p-3"/>
      <button type="submit" disabled={!connected||!input.trim()} className="rounded-lg bg-kumo-contrast px-5 text-kumo-inverse disabled:opacity-40">Lancer</button>
    </form>
  </main>;
}
