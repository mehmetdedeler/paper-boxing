Write the animations for a two-player browser boxing game. The app uses PixiJS version 8 and TypeScript. Write files only in `src/effects/`. Read `src/scene/rig.ts` first and follow it exactly. Do not change it. Do not install packages.

The fighter is a paper puppet. Paper is light and stiff. It snaps, bends, flutters and folds. It does not stretch like rubber.

The most important rule: the player's real arms move the fighter live. Your animations add to that movement through `rig.offsets`. They must never replace it. The one exception is `knockout`, which calls `rig.setLivePose(false)`.

Export `effects: EffectsApi` from `src/effects/index.ts` with these:

- **idle:** slow breathing in the torso and a tiny late movement in the head. Never move the arms. It runs until it is destroyed.
- **contact:** a very small paper puff, about 150 ms, at the given point. The puncher sees it before the full hit.
- **hit:** call `rig.showHitFace(300)` and freeze for 50 to 90 ms by power. Then the head snaps away from the hit side in about 60 ms and returns in about 350 ms, with one small extra swing. The torso follows 40 ms later. Show a burst of torn paper at the head and 8 to 20 paper bits that spin and fall. Shake the screen by power.
- **blocked:** a short shake in both gloves, a small puff of paper dust, no head snap. It must look clearly weaker than a hit.
- **damageUp:** call `rig.setDamageLevel`, then flick one larger paper strip off the head.
- **knockout:** about 1.8 seconds. The head snaps back. The body holds still for a moment. Then the arms go loose, the fighter folds at the waist and joints, and it drops down like paper with one small flutter. It stays down.
- **win:** a small proud bounce of the torso and head. The arms stay live.
- **hurtView:** for the player who gets hit. The view tilts a little, and torn red paper edges close in from the sides for about 300 ms.

Rules:
- Draw bursts and paper bits with PixiJS Graphics in cream #F4E9D8, red #E4432D and yellow #F5B82E. No glow, no neon, no blur.
- Use `deltaMs` for all timing. Do not use timers. The result must be the same at 30 and 120 pictures per second.
- Two hits can overlap. Add to the offsets and never set them. Limit the total head turn to 35 degrees.
- Reuse paper bits. Never have more than 80 on the screen.
- When an effect ends or is destroyed, remove everything it made.
- If `reducedMotion` is true, use no shake and no tilt, and use half the paper bits.
- No `any` types. The project type check must pass.

Also make `src/effects/demo.ts`, which exports `mountDemo(rig, ctx)`. It adds one button for each animation, so a person can look at each one alone.

At the end, report which checks you ran, their results, and anything you could not check.
Practical notes: other people edit other folders at the same time, so touch only src/effects/. pixi.js 8 is already installed. Check types with: npx tsc --noEmit (ignore errors outside src/effects/). Use import type for types and do not add tests outside src/effects/.
