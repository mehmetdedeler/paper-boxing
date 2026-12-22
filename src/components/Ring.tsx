import { useEffect, useRef, useState } from "react";
import { game } from "@/game/controller";
import { FightScene } from "@/scene3d/fight3d";

/** The drawn ring with both fighters. It fills its parent. */
export function Ring({ onState }: { onState: (s: "ready" | "bad") => void }) {
  const box = useRef<HTMLDivElement>(null), [tell] = useState(() => onState);
  useEffect(() => {
    const s = new FightScene(); let live = true;
    s.init(box.current!).then(() => { if (live) { game.setScene(s); tell("ready"); } }).catch((e) => { console.error(e); if (live) tell("bad"); });
    return () => { live = false; game.setScene(null); s.destroy(); };
  }, [tell]);
  return <div ref={box} className="absolute inset-0" />;
}
