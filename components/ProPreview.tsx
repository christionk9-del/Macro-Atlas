"use client";

import { useEffect, useState } from "react";

export function ProPreview() {
  const [pro, setPro] = useState<boolean | null>(null);
  const [say, setSay] = useState("");
  useEffect(() => { fetch("/api/pro").then((r) => r.json()).then((r: { pro: boolean }) => setPro(r.pro), () => setPro(false)); }, []);
  const send = async (method: "POST" | "DELETE", code?: string) => {
    setSay("Working");
    try {
      const res = await fetch("/api/pro", { method, headers: { "Content-Type": "application/json" }, body: code == null ? undefined : JSON.stringify({ code }) });
      const body = await res.json() as { pro?: boolean; error?: string };
      if (!res.ok) return setSay(body.error ?? "That did not work.");
      setPro(!!body.pro);
      setSay(body.pro ? "Pro is on in this browser for 30 days." : "Pro is off in this browser.");
    } catch { setSay("The site could not be reached. Try again."); }
  };
  const button = "min-h-11 rounded-lg bg-[#24406b] px-4 text-sm font-semibold hover:brightness-125";
  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <h1 className="text-2xl font-bold">Pro preview</h1>
      <p className="mt-2 text-sm text-mute">For the owner, to try Pro before it is on sale. It works in this browser only.</p>
      {pro ? <button type="button" className={`${button} mt-5`} onClick={() => void send("DELETE")}>Turn Pro off</button> : (
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); void send("POST", String(new FormData(e.currentTarget).get("code"))); }}>
          <label className="block text-sm">Preview code
            <input name="code" type="password" autoComplete="off" required className="mt-1.5 h-11 w-full rounded-lg border border-line bg-card px-3 text-base" /></label>
          <button type="submit" className={`${button} mt-3`}>Turn Pro on</button>
        </form>
      )}
      <p role="status" className="mt-3 min-h-5 text-sm">{say}</p>
      <a href="/" className="text-sm underline underline-offset-2">Back to the globe</a>
    </main>
  );
}
