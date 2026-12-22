import { useEffect, useRef } from "react";
import { game } from "@/game/controller";
import { cn } from "@/lib/utils";
import { EARL, EARR, ELL, ELR, HIPL, HIPR, NOSE, SHL, SHR, WRL, WRR } from "@/tracking/types";

const LINES = [[SHL, SHR], [SHL, ELL], [ELL, WRL], [SHR, ELR], [ELR, WRR], [SHL, HIPL], [SHR, HIPR], [EARL, NOSE], [NOSE, EARR]];
/** The five fingers and the palm of the hand model. */
const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const DOTS = [NOSE, SHL, SHR, ELL, ELR, WRL, WRR, EARL, EARR];
/** Mirrored camera picture with the arm points. It stays on this computer. */
export function CameraPreview({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let id = 0; const c = ref.current!, g = c.getContext("2d")!;
    const draw = () => {
      id = requestAnimationFrame(draw); const v = game.camera?.video, f = game.lastFrame, w = c.width, h = c.height;
      g.setTransform(-1, 0, 0, 1, w, 0); g.fillStyle = "#e5e5e5"; g.fillRect(0, 0, w, h);
      if (v && v.readyState >= 2) g.drawImage(v, 0, 0, w, h);
      if (!f) return;
      g.lineWidth = 5; g.lineCap = "round"; g.strokeStyle = "#D53A24";
      for (const [a, b] of LINES) { const p = f.image[a], q = f.image[b]; if (p.v < 0.5 || q.v < 0.5) continue; g.beginPath(); g.moveTo(p.x * w, p.y * h); g.lineTo(q.x * w, q.y * h); g.stroke(); }
      g.strokeStyle = "#12938C"; g.lineWidth = 4;
      for (const q of f.hands) for (const line of FINGERS) { g.beginPath(); line.forEach((i, n) => { const p = q.pts[i]; if (!p) return; if (n) g.lineTo(p[0] * w, p[1] * h); else g.moveTo(p[0] * w, p[1] * h); }); g.stroke(); }
      g.fillStyle = "#12938C"; for (const q of f.hands) for (const p of q.pts) { g.beginPath(); g.arc(p[0] * w, p[1] * h, 3.5, 0, 7); g.fill(); }
      g.strokeStyle = "#D53A24"; g.fillStyle = "#fff"; for (const p of DOTS.map((i) => f.image[i])) if (p.v >= 0.5) { g.beginPath(); g.arc(p.x * w, p.y * h, 6, 0, 7); g.fill(); g.lineWidth = 2; g.stroke(); }
    };
    draw(); return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} width={640} height={480} role="img" aria-label="Your camera picture with your arm points" className={cn("aspect-[4/3] w-full rounded-lg border bg-muted", className)} />;
}
