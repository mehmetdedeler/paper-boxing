import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HAIR, type Look } from "@shared/look";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CameraPreview } from "@/components/CameraPreview";
import { game } from "@/game/controller";
import { Portrait } from "@/scene3d/portrait";
import { save, set, useStore } from "@/state/store";
import { scanFace } from "@/tracking/faceScan";
import { enter } from "./Home";

const HAIR_NAME: Record<string, string> = { short01: "Short 1", short02: "Short 2", short03: "Short 3", short04: "Very short", afro01: "Rows", none: "No hair", ponytail01: "Ponytail", bob01: "Bob", braid01: "Braid", rehmanpolanski_hair_bun_brown: "Bun" };
const HAIR_COLORS = ["#17120f", "#2a1d16", "#5a3a22", "#8a5a30", "#c79a5b", "#8c2f1b", "#8f8f8f"], SKINS: [Look["skin"], number][] = [["caucasian", 1.05], ["caucasian", 0.8], ["asian", 0.95], ["asian", 0.6], ["african", 1.5], ["african", 1], ["african", 0.65]];
const SWATCH: Record<Look["skin"], number[]> = { caucasian: [242, 189, 156], asian: [217, 172, 144], african: [91, 60, 41] };
const swatch = (s: Look["skin"], k: number) => `rgb(${SWATCH[s].map((v) => Math.min(255, Math.round(v * k ** (1 / 2.2)))).join(",")})`;

/** The player makes a 3D fighter that looks like them. */
export function Fighter() {
  const { look, shareFace, input } = useStore(), box = useRef<HTMLDivElement>(null), portrait = useRef<Portrait | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [bad, setBad] = useState(false);
  useEffect(() => { try { portrait.current = new Portrait(box.current!); } catch { setBad(true); } return () => { portrait.current?.destroy(); portrait.current = null; }; }, []);
  useEffect(() => { void portrait.current?.show(look).catch(() => setBad(true)); }, [look]);
  const change = (p: Partial<Look>) => { set({ look: { ...look, ...p } }); save(); };
  const scan = async () => {
    const v = game.camera?.video; if (!v) return; setBusy(true); setError("");
    try { const { hairColor, ...found } = await scanFace(v, look.body); change({ ...found, ...(hairColor ? { hairColor } : {}) }); } catch (e) { setError(e instanceof Error ? e.message : "The face scan did not work. Try again."); } finally { setBusy(false); }
  };
  const hairs = HAIR[look.body] as readonly string[];
  const body = (b: Look["body"]) => { const list = HAIR[b] as readonly string[]; change({ body: b, hair: list.includes(look.hair) ? look.hair : list[0] }); };
  return (
    <div className="grid min-h-dvh place-items-center p-4 md:p-6">
      <Card className="w-full max-w-4xl">
        <CardHeader><CardTitle>Your fighter</CardTitle><CardDescription>Put your own face on your 3D fighter. Your photo stays on this computer.</CardDescription></CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div ref={box} data-testid="portrait" role="img" aria-label="Your 3D fighter" className="relative aspect-[4/5] max-h-[65dvh] w-full overflow-hidden rounded-lg bg-[#14161c]">{bad && <p className="p-4 text-sm text-white">This browser cannot show the 3D fighter.</p>}</div>
          <div className="grid content-start gap-5">
            {input === "camera" && <div className="grid gap-3"><div className="flex gap-3"><CameraPreview className="w-40" /><p className="text-sm text-muted-foreground">Put your hands down. Look straight at the camera, with light on your face.</p></div>
              <Button disabled={busy} onClick={() => void scan()}><Camera /> {busy ? "Reading your face" : look.face ? "Scan my face again" : "Scan my face"}</Button></div>}
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2"><Label htmlFor="body">Body</Label><Select value={look.body} onValueChange={(v) => body(v as Look["body"])}><SelectTrigger id="body" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="man">Man</SelectItem><SelectItem value="woman">Woman</SelectItem></SelectContent></Select></div>
              <div className="grid gap-2"><Label htmlFor="hair">Hair</Label><Select value={look.hair} onValueChange={(v) => change({ hair: v })}><SelectTrigger id="hair" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{hairs.map((h) => <SelectItem key={h} value={h}>{HAIR_NAME[h]}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <Colors label="Hair color" value={look.hairColor} list={HAIR_COLORS.map((c) => [c, c])} on={(c) => change({ hairColor: c })} />
            {!look.face && <Colors label="Skin color" value={SKINS.map(([s, k]) => (s === look.skin && Math.abs(look.tint[1] - k) < 0.01 ? `${s}${k}` : "")).find(Boolean) ?? ""} list={SKINS.map(([s, k]) => [`${s}${k}`, swatch(s, k)])} on={(id) => { const [s, k] = SKINS.find(([a, b]) => `${a}${b}` === id)!; change({ skin: s, tint: [k, k, k] }); }} />}
            <div className="grid gap-2"><Label htmlFor="eyes">Eyes</Label><Select value={look.eyes} onValueChange={(v) => change({ eyes: v as Look["eyes"] })}><SelectTrigger id="eyes" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{([["darkbrown", "Dark brown"], ["brown", "Brown"], ["brownlight", "Light brown"], ["green", "Green"], ["blue", "Blue"], ["grey", "Grey"]] as const).map(([v, n]) => <SelectItem key={v} value={v}>{n}</SelectItem>)}</SelectContent></Select></div>
            {look.face && <><div className="flex items-center justify-between gap-4"><Label htmlFor="share" className="leading-snug">Show my face to my friend. The game then sends the small face picture to your friend's computer.</Label><Switch id="share" checked={shareFace} onCheckedChange={(v) => { set({ shareFace: v }); save(); }} /></div>
              <Button variant="outline" onClick={() => { change({ face: null }); }}>Remove my face</Button></>}
            <div className="flex justify-between"><Button variant="ghost" onClick={() => game.toHome()}>Back</Button><Button onClick={() => { save(); enter(); }}>Continue</Button></div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
function Colors({ label, value, list, on }: { label: string; value: string; list: string[][]; on: (id: string) => void }) {
  return <div className="grid gap-2"><Label>{label}</Label><div className="flex flex-wrap gap-2">{list.map(([id, c], i) => <button key={id} type="button" aria-label={`${label} ${i + 1}`} aria-pressed={value === id} onClick={() => on(id)} className="size-8 rounded-full border-2 border-background outline-2 outline-offset-1 outline-transparent aria-pressed:outline-foreground focus-visible:outline-ring" style={{ background: c }} />)}</div></div>;
}
