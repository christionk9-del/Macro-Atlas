"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_HISTORY, MAX_QUESTION, ROLES, type Event, type Said, type Show } from "@/lib/agents";
import type { Country } from "@/lib/countries";
import { IS_STATIC } from "@/lib/paths";
import type { Leg } from "@/lib/trade";
import { getJson } from "@/lib/getJson";
import { Shell } from "./Drawers";

/** Whether the owner has switched the assistants on. Until then nothing about them is shown. */
export function useAgentsOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { if (!IS_STATIC) getJson("/api/agents").then((r) => setOn((r as { on: boolean }).on), () => {}); }, []);
  return on;
}

export function Agents({ role, onRole, legs, place, onShow, onClose }: {
  role: string; onRole: (id: string) => void; legs: Leg[]; place: Country | null; onShow: (s: Show) => void; onClose: () => void;
}) {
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
      if (!gone.signal.aborted) setProblem((e as Error).message || "The assistant could not be reached. Try again.");
    }
    if (stop.current === gone) setBusy(null);
  };
  const restart = () => { stop.current?.abort(); setSaid([]); setBusy(null); setProblem(null); };

  return (
    <Shell title="Ask an assistant" half onClose={onClose}>
      <div role="group" aria-label="Assistant" className="flex gap-1 rounded-lg bg-white/5 p-1">
        {ROLES.map((r) => <button key={r.id} type="button" aria-pressed={r === who} onClick={() => { restart(); onRole(r.id); }} className="min-h-9 flex-1 rounded-md px-1.5 text-[13px] text-mute hover:text-ink aria-pressed:bg-[#24406b] aria-pressed:font-semibold aria-pressed:text-ink">{r.label}</button>)}
      </div>
      <p className="mt-2.5 text-[13px] text-mute">{who.says}{who.id === "trade" && !legs.length && " Build a trade first, or ask how one works."}</p>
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
