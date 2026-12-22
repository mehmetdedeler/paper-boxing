import { Settings as Gear } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { game } from "@/game/controller";
import { set, useStore, type Settings } from "@/state/store";
import { listCameras } from "@/tracking/camera";

export function SettingsDialog() {
  const s = useStore((x) => x.settings), [cams, setCams] = useState<{ id: string; label: string }[]>([]), [open, setOpen] = useState(false);
  useEffect(() => { if (open) void listCameras().then(setCams); }, [open]);
  const change = (p: Partial<Settings>) => { set({ settings: { ...s, ...p } }); game.applySettings(); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="icon" aria-label="Settings"><Gear /></Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Settings</DialogTitle><DialogDescription>Changes work immediately. A new camera works from the next camera check.</DialogDescription></DialogHeader>
        <div className="grid gap-6 py-2">
          <Range label="Punch sensitivity" low="Fast punches only" high="Light punches count" value={s.sensitivity} on={(v) => change({ sensitivity: v })} />
          <Range label="Arm smoothing" low="Faster" high="Smoother" value={s.smoothing} on={(v) => change({ smoothing: v })} />
          {cams.length > 0 && <div className="grid gap-2"><Label htmlFor="cam">Camera</Label>
            <Select value={s.cameraId || "default"} onValueChange={(v) => change({ cameraId: v === "default" ? "" : v })}>
              <SelectTrigger id="cam" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="default">Default camera</SelectItem>{cams.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
            </Select></div>}
          <div className="grid gap-2"><Label htmlFor="view">Fight camera</Label>
            <Select value={s.view} onValueChange={(v) => change({ view: v as Settings["view"] })}><SelectTrigger id="view" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="eyes">From my eyes</SelectItem><SelectItem value="behind">Behind my fighter</SelectItem></SelectContent></Select></div>
          <div className="grid gap-2"><Label htmlFor="front">Front hand</Label>
            <Select value={s.front} onValueChange={(v) => change({ front: v as Settings["front"] })}><SelectTrigger id="front" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="L">Left. My right hand hits harder.</SelectItem><SelectItem value="R">Right. My left hand hits harder.</SelectItem></SelectContent></Select></div>
          <Toggle id="snd" label="Sound" value={s.sound} on={(v) => change({ sound: v })} />
          <Toggle id="prev" label="Show my camera during the fight" value={s.preview} on={(v) => change({ preview: v })} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
const Range = ({ label, low, high, value, on }: { label: string; low: string; high: string; value: number; on: (v: number) => void }) => (
  <div className="grid gap-3"><Label>{label}</Label><Slider aria-label={label} min={1} max={10} step={1} value={[value]} onValueChange={([v]) => on(v)} />
    <div className="flex justify-between text-xs text-muted-foreground"><span>{low}</span><span>{high}</span></div></div>
);
const Toggle = ({ id, label, value, on }: { id: string; label: string; value: boolean; on: (v: boolean) => void }) => (
  <div className="flex items-center justify-between"><Label htmlFor={id}>{label}</Label><Switch id={id} checked={value} onCheckedChange={on} /></div>
);
