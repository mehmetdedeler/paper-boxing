You work on a two-player browser boxing game. Each player's real arms are read with a webcam and drive a 3D boxer. The game changes from flat pictures to real 3D now. Three.js 0.188 and TypeScript strict. Read `src/scene3d/contract.ts` first and follow it exactly. Do not change it.

**Look:** a premium stylized 3D character film. Handmade vinyl-and-clay figures under warm arena light. Clear simple shapes, strong silhouettes, soft rounded forms, real materials (skin with soft sheen, worn leather gloves with a gentle clearcoat, satin shorts), warm key light, teal rim light, soft contact shadows. Our own design. Do not copy a character from any game or film. Colors: red #E4432D, teal #12908E, yellow #F5B82E, ink #1F1B2E, cream #F4E9D8.

It must run at 60 pictures per second on a normal laptop, next to a webcam model that also uses the graphics chip. Total budget for the whole scene: 150k triangles, 60 draw calls, one shadow light with a 1024 map, no full-screen effects.

Rules: no `any`, no `Math.random()` for shapes (use a fixed seed), free everything in `dispose`, small readable files. Do not install packages. Three people work at the same time, so touch only the files named in your job. Check types with `npx tsc --noEmit` and ignore errors in other files. If you can, render your work with a small test page and look at the picture before you finish; improve it until it looks good. `google-chrome` with Playwright is in node_modules (`channel: "chrome"`), and may be blocked in your sandbox. If it is blocked, say so. At the end report which checks you ran, the results, and what you could not check.

## Your job: the 3D animations
Files: `src/scene3d/effects/*` with `src/scene3d/effects/index.ts` that exports `effects: Effects3D`.

Use **animejs 5** (MIT, in `node_modules/animejs`; read its type files). Build each animation as a paused timeline of keyframes on a plain state object, with springs and easings. Drive it by hand from `update(dt)`: keep your own age and seek the timeline. anime.js must never run its own clock. Then add the state to `rival.offsets`.

Use the classic principles: anticipation, squash and stretch, follow-through, overlapping parts, arcs, ease, hold frames, exaggeration by `power`. Sample timing for a strong hit: the contact pose is held during the freeze (50 to 90 ms), the head snaps in 50 ms with a 25 to 35 degree turn away from the punch, the chest follows 40 ms later, hips and knees 70 ms later, then a spring back with one clear overshoot and a small second one, about 600 ms in total.

**The most important rule: the players' real arms move the fighter live, and this exact copy is the best part of the game.** Never add offsets to shoulder, elbow or wrist joints in idle, hit, damageUp or win. In `blocked` you may add at most 4 degrees to the wrists for 140 ms. Only `knockout` turns the live arms off.

- **idle:** a boxer's bounce on the feet with bent knees (the feet stay on the floor: move the hips down, bend hip, knee and ankle so they match), weight shift, breathing in the chest, late head movement, a blink every few seconds with `setFace`.
- **swing:** a soft curved ribbon trail behind the glove along its real path, in cream, thin and see-through, about 220 ms. Nothing if the glove moves less than 8 cm.
- **hit:** `setFace("hit")`, freeze, body reaction as above. The direction and height of `point` change it: a high hit turns the head, a low hit folds the body. At the point: a chunky clay-like impact star that pops and shrinks in 180 ms, a flat shock ring, 10 to 24 small rounded clay chips and sweat drops with gravity and floor bounce (instanced mesh). Three clear sizes: light (power under 0.35), normal, heavy (over 0.7). `cheer` for heavy hits.
- **blocked:** a dull small ring at the gloves, few chips, the body slides back 3 cm and returns. Clearly weaker than a hit.
- **damageUp:** `setDamage(level)`, a short stagger with one step back, `setFace("tired")` for a moment.
- **knockout:** about 2.6 seconds with real weight. The head snaps back, a long freeze, the eyes go out, the knees give way one after the other, the body twists and falls backward and to the side, the arms trail behind, a heavy landing with one bounce, dust ring, shake, big cheer. Stay down. He must lie on the floor in view, feet and body on y = 0, nothing below the floor. The pose values are yours: hips position, spine, neck, legs, and the loose arms.
- **win:** chest up, two hops, `setFace("happy")`, confetti from above for 2.5 seconds.
- **hurt:** camera jolt through `addCamera` (add the change since the last frame; the sum at the end is zero): quick turn and dip, spring back, 350 ms. A blocked one is a third of it. The rival must stay visible.

Rules: all timing from `dt`, the same result at 30 and 120 pictures per second, no timers. Effects overlap: add to offsets, never set them. Reuse pooled instanced meshes, at most 160 chips. Remove everything an effect made when it ends or is destroyed. `reducedMotion`: no shake, no camera jolt, half the chips. Test the logic with a small Node script or Vitest file in `src/scene3d/effects/` (joint offsets return to zero, knockout keeps all joints above the floor when you apply the offsets on a skeleton built from `BODY`).
