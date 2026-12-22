You work on a two-player browser boxing game. Each player's real arms are read with a webcam and drive a 3D boxer. The game changes from flat pictures to real 3D now. Three.js 0.188 and TypeScript strict. Read `src/scene3d/contract.ts` first and follow it exactly. Do not change it.

**Look:** a premium stylized 3D character film. Handmade vinyl-and-clay figures under warm arena light. Clear simple shapes, strong silhouettes, soft rounded forms, real materials (skin with soft sheen, worn leather gloves with a gentle clearcoat, satin shorts), warm key light, teal rim light, soft contact shadows. Our own design. Do not copy a character from any game or film. Colors: red #E4432D, teal #12908E, yellow #F5B82E, ink #1F1B2E, cream #F4E9D8.

It must run at 60 pictures per second on a normal laptop, next to a webcam model that also uses the graphics chip. Total budget for the whole scene: 150k triangles, 60 draw calls, one shadow light with a 1024 map, no full-screen effects.

Rules: no `any`, no `Math.random()` for shapes (use a fixed seed), free everything in `dispose`, small readable files. Do not install packages. Three people work at the same time, so touch only the files named in your job. Check types with `npx tsc --noEmit` and ignore errors in other files. If you can, render your work with a small test page and look at the picture before you finish; improve it until it looks good. `google-chrome` with Playwright is in node_modules (`channel: "chrome"`), and may be blocked in your sandbox. If it is blocked, say so. At the end report which checks you ran, the results, and what you could not check.

## Your job: polish the boxer
The attached pictures show your boxer in the running game. It looks very good. Fix these faults. Files: only `src/scene3d/boxer/*`, `tools/boxer/*`, `public/models/boxer.bin`. Keep the public functions.
1. **Cut arms.** In the "arms" view (red gloves), the arm ends at the elbow with an open, torn edge (see the hook picture and the punch at the lens). Show the whole arm up to the shoulder in this view, and close the end with a smooth cap. No open edges.
2. **Gloves.** Close to the camera they look low-poly: facets on the round shape, hard blotchy reflections, a boxy cuff, a broken black strip at the thumb. Make a smooth sculpted leather glove: enough segments (up to 6k triangles for each glove), smooth normals, soft panels with real seams and fine stitching, a rounded padded cuff with a strap, a clean thumb join. Roughness about 0.5, a weak clearcoat with high clearcoat roughness, no bright patches. Slightly deeper red (#D93A25), not orange.
3. **Shorts** look like hard blocks. Give them soft cloth folds, a small opening at the leg, and side stripes.
4. **Boots** have empty white soles. Add a simple sole pattern in ink and cream.
Check that `tests` still pass with `npx vitest run`.
