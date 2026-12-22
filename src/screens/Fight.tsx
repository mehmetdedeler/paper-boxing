import { Menu } from "lucide-react";
import { useState } from "react";
import { CameraPreview } from "@/components/CameraPreview";
import { DebugPanel } from "@/components/DebugPanel";
import { Call } from "@/components/Call";
import { Energy, RestNow } from "@/components/Energy";
import { Ring } from "@/components/Ring";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { game } from "@/game/controller";
import { cn } from "@/lib/utils";
import { isDebug, useStore } from "@/state/store";

export function Fight() {
  const [ring, setRing] = useState<"loading" | "ready" | "bad">("loading"), loaded = ring !== "loading", bad = ring === "bad";
  const { players, me, leftMs, countdown, result, paused, lost, input, settings, phase, blocking, guard } = useStore();
  const mine = players.find((p) => p.side === me), rival = players.find((p) => p.side !== me), sec = Math.ceil(leftMs / 1000);
  const banner = bad ? "This browser cannot show the fight. Use Chrome or Edge." : !loaded ? "Loading the ring" : lost ? "Connection lost. Trying to come back." : paused ? `${rival?.name ?? "Your rival"} left. Waiting 10 seconds.` : null;
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#05070c]" data-phase={phase}>
      <Ring onState={setRing} /><Call />
      <header className="absolute inset-x-0 top-0 p-4">
        <div className="mx-auto flex max-w-4xl items-start gap-4 rounded-xl border bg-background px-5 py-3 shadow-sm">
          <Bar name={mine?.name ?? "You"} side={me} health={mine?.health ?? 100} mine testid="my-health" />
          <div data-testid="clock" className="w-16 text-center text-2xl font-semibold tabular-nums">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</div>
          <Bar name={rival?.name ?? "Rival"} side={me === "red" ? "teal" : "red"} health={rival?.health ?? 100} right testid="rival-health" />
          <PauseMenu />
        </div>
      </header>
      {settings.preview && input === "camera" && <CameraPreview className="absolute bottom-4 left-4 w-44 border-2 border-white" />}
      {countdown !== null && !banner && !result && <div className="absolute inset-x-0 bottom-[12%] grid place-items-center"><div data-testid="countdown" className="text-8xl font-bold text-white tabular-nums drop-shadow-[0_4px_16px_rgba(0,0,0,.8)]">{countdown || "Box!"}</div></div>}
      {banner && <div role="status" className="absolute inset-x-0 top-28 mx-auto w-fit rounded-lg border bg-background px-4 py-2 font-medium">{banner}</div>}
      {blocking && !result && phase === "fight" && <div data-testid="block" className="absolute inset-x-0 bottom-6 mx-auto w-fit rounded-full border bg-background px-4 py-1.5 text-sm font-medium">{guard.head && guard.body ? "Head and body covered" : guard.head ? "Head covered" : "Body covered"}</div>}
      {!result && phase === "fight" && <RestNow />}
      {input === "keyboard" && !result && <p className="absolute bottom-4 left-4 rounded-md border bg-background px-3 py-1.5 text-sm">F J punch. D K body. S L hook. R U uppercut. E I overhand. Shift makes it low. W goes closer, X goes back. Space covers the head, B covers the body. Arrows move.</p>}
      {result && <ResultCard />}
      {isDebug && <DebugPanel />}
    </main>
  );
}
function Bar({ name, side, health, mine, right, testid }: { name: string; side: "red" | "teal"; health: number; mine?: boolean; right?: boolean; testid: string }) {
  return (
    <div className="grid min-w-0 flex-1 gap-1.5" data-testid={testid} data-health={health}>
      <div className={cn("flex items-baseline justify-between gap-2", right && "flex-row-reverse")}><span className="flex min-w-0 items-center gap-2 font-medium"><span className="size-2.5 shrink-0 rounded-full" style={{ background: side === "red" ? "#D4232B" : "#2F6FDE" }} /><span className="truncate">{name}</span></span><span className="text-sm tabular-nums text-muted-foreground">{health}</span></div>
      <Progress value={health} aria-label={`${name} health`} className={cn("h-3 rounded-sm bg-muted", right && "-scale-x-100", side === "teal" && "[&>*]:bg-[#2F6FDE]")} />
      {mine && <Energy />}
    </div>
  );
}
function PauseMenu() {
  return (
    <div className="flex gap-2"><SettingsDialog />
      <Dialog><DialogTrigger asChild><Button variant="outline" size="icon" aria-label="Menu"><Menu /></Button></DialogTrigger>
        <DialogContent><DialogHeader><DialogTitle>Leave the fight?</DialogTitle><DialogDescription>The clock does not stop. If you leave, the other player wins.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="destructive" onClick={() => game.toHome()}>Leave</Button></DialogFooter></DialogContent></Dialog></div>
  );
}
function ResultCard() {
  const { result, me, players } = useStore(), r = result!, other = me === "red" ? "teal" : "red", mine = players.find((p) => p.side === me), rival = players.find((p) => p.side !== me);
  const title = r.winner === null ? "Draw" : r.winner === me ? "You win" : "You lose";
  const why = r.reason === "knockout" ? "Knockout" : r.reason === "time" ? "Time is up" : r.winner === me ? "The other player left" : "You left the fight";
  const line = (a: string, x: number, y: number) => <div className="grid grid-cols-3 py-1.5 text-center"><span className="font-medium tabular-nums">{x}</span><span className="text-muted-foreground">{a}</span><span className="font-medium tabular-nums">{y}</span></div>;
  return (
    <div className="absolute inset-0 grid place-items-center p-4">
      <Card className="w-full max-w-sm" role="dialog" aria-label="Result">
        <CardHeader className="text-center"><CardTitle data-testid="result" className="text-3xl">{title}</CardTitle><p className="text-muted-foreground">{why}</p></CardHeader>
        <CardContent className="divide-y text-sm"><div className="grid grid-cols-3 pb-1.5 text-center text-muted-foreground"><span>You</span><span /><span>Rival</span></div>
          {line("Punches landed", r.stats[me].landed, r.stats[other].landed)}{line("Punches blocked", r.stats[me].blocked, r.stats[other].blocked)}{line("Punches slipped", r.stats[me].slipped, r.stats[other].slipped)}{line("Punches thrown", r.stats[me].thrown, r.stats[other].thrown)}</CardContent>
        <CardFooter className="justify-between"><Button variant="ghost" onClick={() => game.toHome()}>Leave</Button>
          <Button disabled={!rival || mine?.ready} onClick={() => game.ready(true)}>{!rival ? "Rival left" : mine?.ready ? "Waiting for your rival" : rival.ready ? "Accept rematch" : "Rematch"}</Button></CardFooter>
      </Card>
    </div>
  );
}
