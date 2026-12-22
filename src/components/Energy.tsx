import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

/** Shows how tired I am. Green is fresh, yellow is tired, red means: take a break. */
export function Energy({ className }: { className?: string }) {
  const energy = useStore((s) => s.energy), tired = useStore((s) => s.tired), low = tired || energy < 25, text = tired ? "Worn out" : energy < 25 ? "Very tired" : energy < 55 ? "Tired" : "Fresh";
  return (
    <div className={cn("grid gap-1", className)} data-testid="energy" data-energy={Math.round(energy)} data-tired={tired}>
      <div className="flex justify-between text-xs text-muted-foreground"><span>Energy</span><span className={cn(low && "font-semibold text-[#B91C1C]")}>{text}</span></div>
      <div role="progressbar" aria-label="Your energy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(energy)} className="h-2.5 overflow-hidden rounded-sm bg-muted">
        <div className={cn("h-full transition-[width] duration-150", low ? "bg-[#DC2626]" : energy < 55 ? "bg-[#EAB308]" : "bg-[#16A34A]")} style={{ width: `${energy}%` }} /></div>
    </div>
  );
}
/** A clear message when the player must rest. */
export function RestNow() {
  const tired = useStore((s) => s.tired); if (!tired) return null;
  return <div data-testid="rest" role="status" className="absolute inset-x-0 bottom-20 mx-auto w-fit rounded-lg border bg-background px-5 py-2.5 text-center"><p className="font-semibold">You are worn out. Stop punching.</p><p className="text-sm text-muted-foreground">Let your arms hang to rest faster, but watch your head.</p></div>;
}
