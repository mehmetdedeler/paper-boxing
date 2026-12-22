import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { TUNING, type Tuning } from "@/game/config";
import { game } from "@/game/controller";

const KEYS: [keyof Tuning, number, number, number][] = [["punchSpeed", 0.5, 6, 0.1], ["punchReach", 0.3, 0.95, 0.05], ["resetReach", 0.1, 0.6, 0.05], ["punchWindowMs", 120, 800, 20], ["blockDistance", 0.6, 1.8, 0.05], ["smoothing", 0.4, 4, 0.1]];
export function DebugPanel() {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 100); return () => clearInterval(t); }, []);
  const [saving, setSaving] = useState(false), d = game.reader?.debug;
  return (
    <div className="absolute right-4 bottom-4 grid w-96 gap-2 rounded-lg border bg-background p-3 text-xs tabular-nums">
      <div>Scene {game.sceneFps.toFixed(0)} | Camera {game.camera?.fps ?? 0} per second, {(game.camera?.ms ?? 0).toFixed(0)} ms, level {game.camera?.level ?? 0} | Delay {game.conn?.delayMs ?? 0} ms</div>
      {d && (["L", "R"] as const).map((h) => <div key={h}>{h}: speed {d[h].speed.toFixed(1)}, elbow {d[h].angle.toFixed(0)}, size {d[h].grow.toFixed(2)}, face {d[h].face.toFixed(2)}, {d[h].hand ? "hand" : "no hand"}, {d[h].armed ? "ready" : "wait"}</div>)}
      <div>Reach {game.pose.reach.map((r) => r.toFixed(2)).join(" / ")} | Block {game.pose.block ? "yes" : "no"}</div>
      <div className="truncate">Punches: {game.punchLog.join(", ") || "none"}</div>
      <Button size="sm" variant="outline" disabled={saving || !game.camera} onClick={async () => { setSaving(true); await game.recordPoints(10_000); setSaving(false); }}>{saving ? "Recording. Box for 10 seconds." : "Record 10 seconds (points only)"}</Button>
      {KEYS.map(([k, min, max, step]) => <label key={k} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2">{k}<Slider aria-label={k} min={min} max={max} step={step} value={[TUNING[k]]} onValueChange={([v]) => { TUNING[k] = v; }} />{TUNING[k].toFixed(1)}</label>)}
    </div>
  );
}
