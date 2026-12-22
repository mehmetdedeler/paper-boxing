import { noGraphicsChip } from "@/tracking/armModels";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { beginInput, game } from "@/game/controller";
import { save, set, useStore } from "@/state/store";

export function start(mode: "online" | "practice", code: string | null) {
  save(); set({ mode, joinCode: code, error: null });
  if (useStore.getState().input === "keyboard") { void beginInput("keyboard"); enter(); } else set({ screen: "camera" });
}
export function enter() {
  const { mode, joinCode } = useStore.getState();
  set({ screen: mode === "practice" ? "fight" : "lobby" }); game.connect(mode, joinCode);
}
export function Home() {
  const { name, joinCode, error, input } = useStore(), [code, setCode] = useState(joinCode ?? "");
  const named = name.trim().length > 0, full = /^[A-Z]{5}$/.test(code);
  return (
    <div className="grid min-h-dvh items-center gap-10 p-6 md:grid-cols-2 md:p-12">
      <div className="mx-auto w-full max-w-sm">
        <h1 className="mb-2 text-4xl font-semibold tracking-tight">Paper Boxing</h1>
        <p className="mb-8 text-muted-foreground">Box a friend with your real arms. You need a webcam and two computers.</p>
        {noGraphicsChip() && <Alert className="mb-4"><AlertDescription>The game will be slow, because your browser does not use the graphics chip. In Chrome, open Settings, then System. Turn on "Use graphics acceleration when available", then open Chrome again.</AlertDescription></Alert>}
        {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error}</AlertDescription></Alert>}
        <Card>
          <CardHeader><CardTitle>{joinCode ? "A friend invited you" : "Start a fight"}</CardTitle><CardDescription>Your video never leaves your computer.</CardDescription></CardHeader>
          <CardContent className="grid gap-5">
            <div className="grid gap-2"><Label htmlFor="name">Your name</Label><Input id="name" maxLength={16} autoComplete="off" value={name} placeholder="Name" onChange={(e) => set({ name: e.target.value })} /></div>
            {!joinCode && <Button size="lg" disabled={!named} onClick={() => start("online", null)}>Create fight</Button>}
            <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); if (named && full) start("online", code); }}>
              <Label htmlFor="code">Fight code</Label>
              <div className="flex gap-2"><Input id="code" value={code} maxLength={5} autoComplete="off" placeholder="ABCDE" className="uppercase" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
                <Button type="submit" variant={joinCode ? "default" : "outline"} disabled={!named || !full}>Join</Button></div>
            </form>
            <Button variant="ghost" disabled={!named} onClick={() => start("practice", null)}>Practice alone</Button>
          </CardContent>
        </Card>
        {input === "keyboard" && <p className="mt-4 text-sm text-muted-foreground">Keyboard mode: F J punch. D K body. S L hook. R U uppercut. E I overhand. Shift makes it low. W goes closer, X goes back. Space covers the head, B covers the body. Arrows move.</p>}
      </div>
      <img src="/art/hero.webp" alt="The two boxers in the ring" className="mx-auto hidden max-h-[80dvh] rounded-xl md:block" onError={(e) => { e.currentTarget.style.display = "none"; }} />
    </div>
  );
}
