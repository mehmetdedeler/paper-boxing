import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { CameraCheck } from "@/screens/CameraCheck";
import { Fighter } from "@/screens/Fighter";
import { Fight } from "@/screens/Fight";
import { Home } from "@/screens/Home";
import { Lobby } from "@/screens/Lobby";
import { useStore } from "@/state/store";
import { armModels } from "@/tracking/armModels";
import "./index.css";

const SCREENS = { home: Home, camera: CameraCheck, fighter: Fighter, lobby: Lobby, fight: Fight };
function App() { const Screen = SCREENS[useStore((s) => s.screen)]; return <><Screen /><Toaster position="top-center" /></>; }
createRoot(document.getElementById("root")!).render(<App />);

// Load the 3D boxer and the arm models early, so nobody waits later.
const EARLY = ["/models/v3/man.bin", "/models/v3/arena.glb", "/models/v3/glove.glb", "/models/v3/skin_young_caucasian_male.webp", "/models/v3/skin-normal-man.webp"];
addEventListener("load", () => setTimeout(() => EARLY.forEach((f) => void fetch(f, { priority: "low" }).catch(() => {})), 600));
// Start the arm models on the home page. Then the camera check opens at once.
if (useStore.getState().input === "camera") addEventListener("load", () => setTimeout(() => void armModels().catch(() => {}), 300));
