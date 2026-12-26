"use client";

import { useId, useRef, useState } from "react";
import { Icon, type IconName } from "./icons";

/** A drop-down. Contents mount on first open, which is also when their data is requested. */
export function Fold({ label, icon, startOpen = false, children }: { label: string; icon?: IconName; startOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const [seen, setSeen] = useState(startOpen);
  const id = useId();
  const top = icon !== undefined;
  const header = useRef<HTMLButtonElement>(null), opened = useRef(false);
  const toggle = () => { opened.current = !open; setOpen(!open); setSeen(true); };
  // A section opens at the top of the panel, so what is in it can be seen at once.
  const settle = (e: React.TransitionEvent<HTMLDivElement>) => {
    const button = header.current, panel = top ? button?.closest(".overflow-y-auto") : null;
    if (e.target !== e.currentTarget || !opened.current || !button || !panel) return;
    opened.current = false;
    panel.scrollTo({ top: panel.scrollTop + button.getBoundingClientRect().top - panel.getBoundingClientRect().top,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const Heading = top ? "h3" : "h4";
  return (
    <div className={top ? "border-t border-line" : ""}>
      <Heading>
        <button ref={header} type="button" aria-expanded={open} aria-controls={id} onClick={toggle}
          className={`flex w-full items-center gap-3 text-left transition-colors hover:bg-white/5 focus-visible:-outline-offset-2 ${
            top ? `px-4 py-3 text-sm font-semibold ${open ? "bg-[#152845] text-signal" : ""}` : "py-2 pr-4 pl-4 text-[13.5px] text-ink/90"}`}>
          {icon && <Icon name={icon} className={`size-[18px] ${open ? "" : "text-mute"}`} />}
          <span className="flex-1">{label}</span>
          <Icon name="down" className={`size-4 text-mute transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
      </Heading>
      <div id={id} className="fold" data-open={open} onTransitionEnd={settle}><div>{seen && children}</div></div>
    </div>
  );
}
