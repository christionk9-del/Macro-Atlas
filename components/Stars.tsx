"use client";

import { useEffect, useRef } from "react";

/** A quiet star field, drawn once. */
export function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const c = ref.current;
      if (!c) return;
      const k = Math.min(window.devicePixelRatio || 1, 2);
      c.width = innerWidth * k;
      c.height = innerHeight * k;
      const ctx = c.getContext("2d")!;
      let seed = 7;
      const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < (innerWidth * innerHeight) / 2600; i++) {
        ctx.globalAlpha = 0.15 + random() ** 3 * 0.75;
        ctx.fillStyle = random() > 0.8 ? "#ffe9c4" : "#cfe0ff";
        ctx.beginPath();
        ctx.arc(random() * c.width, random() * c.height, (0.35 + random() ** 4 * 1.1) * k, 0, 7);
        ctx.fill();
      }
    };
    draw();
    addEventListener("resize", draw);
    return () => removeEventListener("resize", draw);
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 size-full bg-[radial-gradient(ellipse_at_64%_50%,#0a1733_0%,#050914_48%,#03050b_100%)]" />;
}
