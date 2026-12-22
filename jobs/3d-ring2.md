You work on a two-player browser boxing game. Each player's real arms are read with a webcam and drive a 3D boxer. The game changes from flat pictures to real 3D now. Three.js 0.188 and TypeScript strict. Read `src/scene3d/contract.ts` first and follow it exactly. Do not change it.

**Look:** a premium stylized 3D character film. Handmade vinyl-and-clay figures under warm arena light. Clear simple shapes, strong silhouettes, soft rounded forms, real materials (skin with soft sheen, worn leather gloves with a gentle clearcoat, satin shorts), warm key light, teal rim light, soft contact shadows. Our own design. Do not copy a character from any game or film. Colors: red #E4432D, teal #12908E, yellow #F5B82E, ink #1F1B2E, cream #F4E9D8.

It must run at 60 pictures per second on a normal laptop, next to a webcam model that also uses the graphics chip. Total budget for the whole scene: 150k triangles, 60 draw calls, one shadow light with a 1024 map, no full-screen effects.

Rules: no `any`, no `Math.random()` for shapes (use a fixed seed), free everything in `dispose`, small readable files. Do not install packages. Three people work at the same time, so touch only the files named in your job. Check types with `npx tsc --noEmit` and ignore errors in other files. If you can, render your work with a small test page and look at the picture before you finish; improve it until it looks good. `google-chrome` with Playwright is in node_modules (`channel: "chrome"`), and may be blocked in your sandbox. If it is blocked, say so. At the end report which checks you ran, the results, and what you could not check.

## Your job: polish the ring
The attached pictures show your ring in the running game. It looks very good. Fix these faults. Files: only `src/scene3d/ring/*`.
1. **The floor sign is broken.** Only a quarter of the sun is visible: it is cut at x = 0. It must be one complete round sun, centered on the floor at (0, 0, -0.8), about 2.6 m wide, a little worn. The white lines must be complete and symmetric too.
2. **The arena is too dark and empty in the upper half.** Make the crowd clearly easier to see (warm light from the ring on the front rows, a soft rim light, smoother round bodies without facets, some with raised arms), and hang a square light frame above the ring with cloth banners in red, teal and cream (no text), visible in the upper part of the picture. The rival's face must stay the brightest and clearest place.
3. **The rival's light:** add a little more warm light to the face from the front, so the eyes are clear, also when his gloves are near his face.
Keep the budget: under 45k triangles and 12 draw calls for the whole ring.
