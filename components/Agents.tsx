"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { MAX_HISTORY, MAX_QUESTION, ROLES, type Event, type Said, type Show } from "@/lib/agents";
import type { Country } from "@/lib/countries";
import { IS_STATIC } from "@/lib/paths";
import type { Leg } from "@/lib/trade";
import { getJson } from "@/lib/getJson";
import { useAlerts } from "@/lib/useAlerts";
import { Shell } from "./Drawers";
import { Icon, type IconName } from "./icons";

// Loaded when opened, as it brings the list of countries with it.
const Portfolio = lazy(() => import("./Portfolio"));

/** Whether the owner has switched on the agents that use AI. Null until known. */
export function useAgentsOn(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { if (!IS_STATIC) getJson("/api/agents").then((r) => setOn((r as { on: boolean }).on), () => setOn(false)); }, []);
  return on;
}

// The agents a visitor has put away. The rest are ready.
const KEY = "macro-atlas:agents-off";
const readOff = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

function Switch({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className="-m-2 grid h-11 w-14 shrink-0 place-items-center">
      <span className={`flex h-6 w-10 items-center rounded-full border px-0.5 transition-colors ${on ? "justify-end border-signal bg-[#24406b]" : "justify-start border-line bg-white/5"}`}><i className={`size-[18px] rounded-full ${on ? "bg-ink" : "bg-mute"}`} /></span>
    </button>
  );
}

function Card({ icon, name, says, state, on, onSwitch, children }: { icon: IconName; name: string; says: string; state: string; on: boolean; /** Left out when it cannot be switched on yet. */ onSwitch?: () => void; children?: React.ReactNode }) {
  return (
    <li className="rounded-xl border border-line bg-white/[0.03] p-3">
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg bg-white/5 ${on ? "text-gold" : "text-mute"}`}><Icon name={icon} /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-semibold">{name}</h3>
          <p className="text-[13px] text-mute">{says}</p>
        </div>
        {onSwitch && <Switch on={on} label={name} onClick={onSwitch} />}
      </div>
      <div className="mt-2.5 flex min-h-9 items-center justify-between gap-3 text-[13px]"><span className="text-mute" role="status">{state}</span>{children}</div>
    </li>
  );
}

/** The agent hub: every agent, whether it is on, and the way in. A chosen agent opens in its place. */
export function AgentHub({ ai, role, onRole, onClose, ...rest }: { ai: boolean | null; role: string | null; onRole: (id: string | null) => void } & Omit<Talk, "role" | "onBack">) {
  const [off, setOff] = useState(readOff);
  const alerts = useAlerts();
  if (role === "portfolio") return <Suspense fallback={<Shell title="My portfolio" onClose={onClose}><p className="text-[13px] text-mute">Loading</p></Shell>}><Portfolio onBack={() => onRole(null)} onClose={onClose} /></Suspense>;
  if (role && ai) return <Agents {...rest} role={role} onBack={() => onRole(null)} onClose={onClose} />;
  const flip = (id: string) => {
    const next = off.includes(id) ? off.filter((x) => x !== id) : [...off, id];
    setOff(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* kept until the page closes */ }
  };
  const open = "min-h-9 rounded-lg bg-[#24406b] px-4 font-semibold hover:brightness-125";
  // First while it is the only one that works.
  const watcher = (
    <Card icon="bell" name="Alert watcher" says="Checks your price alerts and tells you when one is reached. The bell at the top is the same switch." on={alerts.on} onSwitch={() => void window.MacroExtras?.toggleAlerts()}
      state={!alerts.on ? "Off" : alerts.watching ? `Watching ${alerts.watching}` : "On. Tap a country, then Alert, to set one."}>
      {alerts.on && alerts.watching > 0 && <button type="button" onClick={() => window.MacroExtras?.alerts()} className={open}>See alerts</button>}
    </Card>
  );
  return (
    <Shell title="Agents" half onClose={onClose}>
      {/* The visitor's own list. It uses no AI, so it is here whether or not the agents are on. */}
      <ul className="mb-4">
        <Card icon="briefcase" name="My portfolio" says="Write down what you hold. It stays in this browser." state="No AI" on>
          <button type="button" onClick={() => onRole("portfolio")} aria-label="Open My portfolio" className={open}>Open</button>
        </Card>
      </ul>
      <p className="mb-3 text-[13px] text-mute">{ai === false ? "More agents are on the way." : "Switch on the agents you want, then open one."}</p>
      <ul className="space-y-2.5">
        {!ai && watcher}
        {ROLES.map((r) => {
          const on = !!ai && !off.includes(r.id);
          return (
            <Card key={r.id} icon={r.icon} name={r.label} says={r.says} on={on} onSwitch={ai ? () => flip(r.id) : undefined} state={ai === null ? "Checking" : !ai ? "Not available yet" : on ? "Ready" : "Off"}>
              {on && <button type="button" onClick={() => onRole(r.id)} aria-label={`Open ${r.label}`} className={open}>Open</button>}
            </Card>
          );
        })}
        {ai && watcher}
      </ul>
    </Shell>
  );
}

interface Talk { role: string; onBack: () => void; legs: Leg[]; place: Country | null; onShow: (s: Show) => void; onClose: () => void }

function Agents({ role, onBack, legs, place, onShow, onClose }: Talk) {
  const [said, setSaid] = useState<Said[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const stop = useRef<AbortController>(undefined);
  const end = useRef<HTMLDivElement>(null);
  const who = ROLES.find((r) => r.id === role) ?? ROLES[0];
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [said, busy, problem]);

  const ask = async (question: string) => {
    if (busy || !question.trim()) return;
    const gone = (stop.current = new AbortController());
    setSaid([...said, { role: "user", text: question }]);
    setText("");
    setProblem(null);
    setBusy("Thinking");
    let answer = "";
    const take = (e: Event) => {
      if ("text" in e) {
        answer += e.text;
        setSaid([...said, { role: "user", text: question }, { role: "assistant", text: answer }]);
      } else if ("looking" in e) setBusy(e.looking);
      else if ("show" in e) onShow(e.show);
      else if ("error" in e) setProblem(e.error);
    };
    try {
      const res = await fetch("/api/agents", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: gone.signal,
        body: JSON.stringify({ role: who.id, question, history: said.slice(-MAX_HISTORY).map((m) => ({ ...m, text: m.text.slice(0, 6000) })), view: place?.name, trade: legs.length ? legs : undefined }),
      });
      if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let rest = ""; ;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const l of lines) if (l) take(JSON.parse(l) as Event);
      }
    } catch (e) {
      if (!gone.signal.aborted) setProblem((e as Error).message || "The agent could not be reached. Try again.");
    }
    if (stop.current === gone) setBusy(null);
  };
  const restart = () => { stop.current?.abort(); setSaid([]); setBusy(null); setProblem(null); };

  return (
    <Shell title={who.label} half onClose={onClose}>
      <button type="button" onClick={onBack} className="-ml-2 flex min-h-11 items-center gap-1 rounded-lg px-2 text-[13px] text-mute hover:text-ink"><Icon name="down" className="size-4 rotate-90" />All agents</button>
      <p className="text-[13px] text-mute">{who.says}{who.id === "trade" && !legs.length && " Build a trade first, or ask how one works."}</p>
      <div className="mt-3 space-y-3 text-[14px] leading-relaxed" aria-live="polite">
        {said.map((m, i) => (m.role === "user"
          ? <p key={i} className="ml-8 rounded-lg bg-[#24406b] px-3 py-2 break-words">{m.text}</p>
          : <p key={i} className="break-words whitespace-pre-wrap">{m.text}</p>))}
        {busy && <p className="text-[13px] text-mute">{busy}&hellip;</p>}
        {problem && <p role="alert" className="rounded-lg border border-line px-3 py-2 text-[13px]">{problem}</p>}
      </div>
      {!said.length && (
        <div className="space-y-2">
          {who.ask.map((q) => <button key={q} type="button" onClick={() => void ask(q)} className="flex min-h-11 w-full items-center rounded-lg border border-line px-3 text-left text-[13.5px] hover:bg-white/10">{q}</button>)}
        </div>
      )}
      <div ref={end} />
      <form onSubmit={(e) => { e.preventDefault(); void ask(text); }} className="sticky bottom-0 mt-3 flex gap-2 bg-[#0b111e] pt-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_QUESTION} aria-label="Your question" placeholder="Ask a question" enterKeyHint="send"
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-base outline-none focus:border-signal md:text-sm" />
        {busy ? <button type="button" onClick={() => { stop.current?.abort(); setBusy(null); }} className="h-11 rounded-lg border border-line px-4 text-sm font-semibold">Stop</button>
          : <button type="submit" disabled={!text.trim()} className="h-11 rounded-lg bg-[#24406b] px-4 text-sm font-semibold hover:brightness-125 disabled:opacity-50">Ask</button>}
      </form>
      <p className="mt-2 text-xs text-mute">Answers are written by AI and can be wrong, so check them against the figures on the site. Not investment advice. Questions are sent to Anthropic, which makes the AI.{said.length > 0 && <> <button type="button" onClick={restart} className="underline underline-offset-2 hover:text-ink">Start over</button></>}</p>
    </Shell>
  );
}
