import { useEffect, useState } from "react";
import { CameraPreview } from "@/components/CameraPreview";
import { SettingsDialog } from "@/components/SettingsDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { beginInput, game } from "@/game/controller";
import { set, useStore } from "@/state/store";
import { enter } from "./Home";

/** The first time, the player makes a fighter. Later the game goes on at once. */
const next = () => { if (useStore.getState().made) enter(); else set({ screen: "fighter", made: true }); };
export function CameraCheck() {
  const [state, setState] = useState<"loading" | "check" | "done" | "error">("loading"), [msg, setMsg] = useState(""), [p, setP] = useState(0), [turn, setTurn] = useState(0);
  const cam = useStore((s) => s.settings.cameraId);
  useEffect(() => {
    const stop = new AbortController(); setState("loading"); setP(0);
    void (async () => {
      try {
        await beginInput("camera"); if (stop.signal.aborted) return; setState("check"); setMsg("Hold both fists up, at your chin.");
        await game.calibrate((v, hint) => { setP(v); setMsg(hint); }, stop.signal); setState("done");
      } catch (e) { if (!stop.signal.aborted) { setState("error"); setMsg(e instanceof Error ? e.message : "The camera did not start."); } }
    })();
    return () => stop.abort();
  }, [turn, cam]);
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <Card className="w-full max-w-xl">
        <CardHeader><div className="flex items-start justify-between"><div className="grid gap-1.5"><CardTitle>Camera check</CardTitle>
          <CardDescription>{state === "done" ? "Move your arms. The red lines must follow them." : "First hold your fists up, so the game learns your size. Then let your arms hang."}</CardDescription></div><SettingsDialog /></div></CardHeader>
        <CardContent className="grid gap-4">
          <CameraPreview />
          {state === "error" ? <Alert variant="destructive"><AlertDescription>{msg}</AlertDescription></Alert>
            : <><Progress value={state === "done" ? 100 : p * 100} aria-label="Camera check" /><p role="status" className="text-center font-medium">{state === "loading" ? "Starting the camera. The first time takes a moment." : state === "done" ? "Ready." : msg}</p></>}
          <div className="flex justify-between gap-2">
            <Button variant="ghost" onClick={() => game.toHome()}>Back</Button>
            <div className="flex gap-2">
              {state === "error" && <Button variant="outline" onClick={() => { void beginInput("keyboard"); enter(); }}>Use the keyboard</Button>}
              {(state === "error" || state === "done") && <Button variant={state === "error" ? "default" : "outline"} onClick={() => { set({ input: "camera" }); setTurn(turn + 1); }}>Try again</Button>}
              {state === "done" && useStore.getState().made && <Button variant="outline" onClick={() => set({ screen: "fighter" })}>Your fighter</Button>}
              {state === "done" && <Button onClick={next}>Continue</Button>}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
