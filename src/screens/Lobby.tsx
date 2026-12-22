import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CameraPreview } from "@/components/CameraPreview";
import { DebugPanel } from "@/components/DebugPanel";
import { Call } from "@/components/Call";
import { Energy, RestNow } from "@/components/Energy";
import { Ring } from "@/components/Ring";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { game } from "@/game/controller";
import { isDebug, useStore } from "@/state/store";

export function Lobby() {
  const { code, players, me, connecting, input, lost, warmup, blocking, guard } = useStore(), [ring, setRing] = useState<"loading" | "ready" | "bad">("loading"), mine = players.find((p) => p.side === me), rival = players.find((p) => p.side !== me);
  useEffect(() => { if (ring === "ready") game.startWarmup(warmup); return () => game.stopWarmup(); }, [ring]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = async () => {
    const link = `${location.origin}/?room=${code}`;
    try { await navigator.clipboard.writeText(link); toast("Link copied. Send it to your friend."); } catch { toast(link); }
  };
  const row = (p: typeof mine, empty: string) => (
    <div className="flex items-center justify-between rounded-lg border p-3">
      <span className={p ? "font-medium" : "text-muted-foreground"}>{p?.name ?? empty}{p === mine && p ? " (you)" : ""}</span>
      {p && <Badge variant={p.ready ? "default" : "secondary"}>{!p.connected ? "Away" : p.ready ? "Ready" : "Not ready"}</Badge>}
    </div>
  );
  return (
    <main className="fixed inset-0 flex flex-col overflow-hidden bg-[#05070c] md:flex-row">
      <section aria-label="Practice" className="relative min-h-[45dvh] flex-1">
        <Ring onState={setRing} /><Call />
        <div className="absolute inset-x-0 top-4 mx-auto flex w-fit items-center gap-1 rounded-lg border bg-background p-1">
          {(["mirror", "coach"] as const).map((k) => <Button key={k} size="sm" variant={warmup === k ? "default" : "ghost"} aria-pressed={warmup === k} disabled={ring !== "ready"} onClick={() => game.startWarmup(k)}>{k === "mirror" ? "Copy me" : "Box the coach"}</Button>)}
        </div>
        {ring !== "ready" && <div role="status" className="absolute inset-x-0 top-20 mx-auto w-fit rounded-lg border bg-background px-4 py-2 font-medium">{ring === "bad" ? "This browser cannot show the practice ring. You can still wait here." : "Loading the ring"}</div>}
        {blocking && <div data-testid="block" className="absolute inset-x-0 bottom-6 mx-auto w-fit rounded-full border bg-background px-4 py-1.5 text-sm font-medium">{guard.head && guard.body ? "Head and body covered" : guard.head ? "Head covered" : "Body covered"}</div>}
        {warmup === "coach" && ring === "ready" && <><Energy className="absolute top-4 left-4 w-40 rounded-lg border bg-background p-2.5 max-lg:top-20" /><RestNow /></>}
        {isDebug && <DebugPanel />}
      </section>
      <Card className="z-10 m-4 max-h-[calc(100dvh-2rem)] w-auto shrink-0 overflow-y-auto md:w-96">
        <CardHeader><div className="flex items-start justify-between"><div className="grid gap-1.5"><CardTitle>Practice while you wait</CardTitle>
          <CardDescription>{connecting || lost ? "Connecting to the server." : rival ? "The fight starts when you are both ready." : "Send the link to your friend."}</CardDescription></div><SettingsDialog /></div></CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex items-center justify-between rounded-lg bg-muted p-4">
            <span data-testid="code" className="font-mono text-2xl font-semibold tracking-[0.15em]">{code ?? "....."}</span>
            <Button variant="outline" disabled={!code} onClick={() => void copy()}><Copy /> Copy link</Button>
          </div>
          {row(mine, "You")}{row(rival, "Waiting for a friend")}
          {input === "camera" ? <CameraPreview /> : <p className="text-center text-sm text-muted-foreground">F J punch. D K body. S L hook. R U uppercut. E I overhand. Shift makes it low. W goes closer, X goes back. Space covers the head, B covers the body. Arrows move.</p>}
          <div className="flex justify-between"><Button variant="ghost" onClick={() => game.toHome()}>Leave</Button>
            <Button disabled={!rival || lost} variant={mine?.ready ? "outline" : "default"} onClick={() => game.ready(!mine?.ready)}>{mine?.ready ? "Not ready" : "I am ready"}</Button></div>
        </CardContent>
      </Card>
    </main>
  );
}
