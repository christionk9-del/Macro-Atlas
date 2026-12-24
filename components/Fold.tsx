"use client";

import { useId, useState } from "react";
import { Icon, type IconName } from "./icons";

/** A drop-down. Contents mount on first open, which is also when their data is requested. */
export function Fold({ label, icon, startOpen = false, children }: { label: string; icon?: IconName; startOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const [seen, setSeen] = useState(startOpen);
  const id = useId();
  const top = icon !== undefined;
  const Heading = top ? "h3" : "h4";
  return (
    <div className={top ? "border-t border-line" : ""}>
      <Heading>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { setOpen(!open); setSeen(true); }}
          className={`flex w-full items-center gap-3 text-left transition-colors hover:bg-white/5 focus-visible:-outline-offset-2 ${
            top ? `px-4 py-3 text-sm font-semibold ${open ? "bg-[#152845] text-signal" : ""}` : "py-2 pr-4 pl-4 text-[13.5px] text-ink/90"}`}>
          {icon && <Icon name={icon} className={`size-[18px] ${open ? "" : "text-mute"}`} />}
          <span className="flex-1">{label}</span>
          <Icon name="down" className={`size-4 text-mute transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
      </Heading>
      <div id={id} className="fold" data-open={open}><div>{seen && children}</div></div>
    </div>
  );
}
