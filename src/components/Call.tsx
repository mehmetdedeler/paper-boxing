import { useEffect, useState } from "react";
import { useStore } from "@/state/store";
/** Says in a few words what the last punch did. */
export function Call() {
  const call = useStore((s) => s.call), [shown, setShown] = useState<number | null>(null);
  useEffect(() => { if (!call) return; setShown(call.id); const t = setTimeout(() => setShown(null), 900); return () => clearTimeout(t); }, [call]);
  if (!call || shown !== call.id) return null;
  return <div data-testid="call" role="status" className={`absolute inset-x-0 top-32 mx-auto w-fit rounded-full border px-4 py-1.5 text-sm font-semibold ${call.good ? "bg-background" : "border-transparent bg-[#D4232B] text-white"}`}>{call.text}</div>;
}
