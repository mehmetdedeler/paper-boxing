# Final build prompt

Build a two-player boxing game for the web, in this folder. Each player opens it on their own computer. The webcam reads the player's arms, and the player's fighter copies them live.

You (Claude) write all the app code. Codex makes the art and the animations, with the prompts in Part 2. If this file and `PLAN.md` disagree, follow this file.

---

# Part 1: the app (Claude)

## 1.1 What each player sees

- **Bottom of the screen:** my own two gloves and forearms, seen from behind. They copy my arms.
- **Center:** the rival, facing me, from the waist up. The rival copies the other player's arms and takes the damage.
- **Top:** two health bars, two names and the round clock.
- **Corner:** a small mirrored camera preview with my arm points. I can hide it.

## 1.2 Tools

- Vite, React, TypeScript (strict), Tailwind, shadcn/ui
- PixiJS **version 8** for the fight scene (flat image parts that turn, stretch and bend)
- `@mediapipe/tasks-vision`, Pose Landmarker, **lite** model
- Zustand for app state
- Node with `ws` for the server. The same server also serves the built app, so one address is enough.
- Vitest for logic tests, Playwright for the two-player test

Store the MediaPipe model and its wasm files in `public/mediapipe/`. The game must not need another website during a fight.

## 1.3 Screens (shadcn, simple)

Use the default shadcn neutral theme. Use white space, one accent color (`#E4432D`), and short words. No gradients, no glow, no extra decoration. The paper art belongs only in the fight scene.

| Screen | Content | shadcn parts |
|---|---|---|
| Home | Name, "Create fight", "Join with code" | Card, Input, Button |
| Lobby | Room code, copy-link button, both players' ready state | Card, Badge, Button, Sonner |
| Camera check | Camera preview, "Hold your fists up", 3-second countdown, clear error text | Card, Progress, Alert |
| Fight | Scene, health bars, clock, pause menu | Progress, Badge, Dialog |
| Result | Winner, punches landed, punches blocked, "Rematch" | Card, Button |
| Settings | Punch sensitivity, smoothing, camera choice, sound | Dialog, Slider, Select, Switch |

All controls must work with the keyboard and have visible focus.

## 1.4 Arm tracking

1. Ask for the camera at 640x480, 30 pictures per second.
2. Run the model in a Web Worker, so the scene stays smooth. If the worker fails, run it on the main thread.
3. Always process the newest picture. Drop old ones. Never build a queue.
4. Use only the nose (0), shoulders (11, 12), elbows (13, 14) and wrists (15, 16).
5. Smooth each point with a One Euro filter. Slow movement gets more smoothing and fast movement gets less, so punches do not feel late.
6. Put the points in "body units": the zero point is the middle of the shoulders, and 1 unit is the shoulder width from the camera check. Correct for the camera's width-to-height ratio first.
7. If a point is not visible (visibility below 0.5), hold its last position for 200 ms. Then move the arm slowly to the guard pose.

### Left and right (do this exactly)

- Give the model the camera picture **without** mirroring. The labels "left" and "right" then mean the player's real left and right.
- Send these unmirrored points to the other player.
- **My gloves:** flip x. My right glove is on the right side of my screen.
- **Rival:** do not flip x. The rival's right arm is on the left side of my screen.
- Write a test for both cases.

## 1.5 Moving the fighter

Each arm has three parts: upper arm, forearm, glove. For each arm:

- The art has right-side parts only. Flip them (`scale.x = -1`) for the left arm.
- Turn the upper arm from the shoulder point to the elbow point.
- Turn the forearm from the elbow point to the wrist point.
- Stretch or shorten each part to fit the distance, from 0.35 to 1.15 of its normal length. This makes an arm that points at the camera look short.
- `reach` is a number from 0 (guard) to 1 (full punch). Calculate it from the elbow angle and the wrist depth.
- **Rival:** the glove grows from 1.0 to 1.9 with `reach`, and it draws in front of the head.
- **My gloves:** the glove shrinks from 1.0 to 0.6 with `reach` and moves toward the center of the screen.
- Turn the torso up to 12 degrees with the punching arm. Move the head with the nose, with a small delay.

## 1.6 Punch and block rules

These are start values. Put all of them in `src/game/config.ts`.

**Punch**, for each hand separately:
- The wrist moves faster than 4 body units per second, measured against its own shoulder. Use the 3D world points. They are in meters, so divide them by the shoulder width in meters from the camera check.
- And one of these is true: the elbow angle passes 145 degrees, or the wrist moves toward the camera by more than 0.6 units in 200 ms.
- After a punch, that hand cannot punch again until the elbow bends below 115 degrees, or `reach` drops below 0.4. It must also wait at least 300 ms.
- Power is from 0 to 1, from the wrist speed.

**Block:** both wrists are within 0.6 units of the nose, and neither hand is punching.

**Damage**, from 100 health:

| Hit | Health lost |
|---|---|
| Normal | 3 |
| Strong (power above 0.75) | 6 |
| Blocked | 1 |
| Tired (not enough energy) | 1 |

**Energy** stops wild swinging. Each player has 100 energy. A normal punch uses 12 and a strong punch uses 18. Energy comes back at 12 per second. If a player has too little energy, the punch still shows, but it is a tired punch. The `punch` message says if it is tired. Show energy as a thin bar under my health bar.

A fight is 90 seconds. At 0 health there is a knockout. If the time ends, the player with more health wins. Equal health is a draw.

## 1.7 Online play

The server keeps rooms in memory. A room has a 5-letter code and at most 2 players. Players join with `/?room=ABCDE`.

Messages (define them once in `shared/protocol.ts` and check every message with Zod):

| Message | From | Content |
|---|---|---|
| `join`, `ready`, `rematch` | player | name, room code |
| `room` | server | players, ready state, my side (red or teal) |
| `start` | server | fight number |
| `clock` | server, once per second | time left |
| `pose` | player, 30 times per second | sequence number, 7 points, `reach` for each hand, blocking |
| `punch` | puncher | punch id, hand, power, tired |
| `hit` | player who got hit | punch id, blocked, damage, new health |
| `end` | server | winner, reason |
| `left` | server | which player left |

Rules:
- **The computer of the player who gets hit decides the result**, because it knows its own block best.
- The server owns the fight clock, because the clocks of two computers can differ. Players only show it.
- Use each punch id only once, so one punch cannot cause damage twice.
- The server remembers the last health of both players. It rejects health that goes up, and it announces the end of the fight.
- The puncher plays `effects.contact` immediately. The full damage reaction waits for `hit`.
- Draw the rival about 80 ms in the past and blend between poses, so movement looks smooth.
- Drop old `pose` messages when the connection is slow. Never drop `punch` or `hit`.
- If a player disconnects, pause for 10 seconds and let them come back. After that, the other player wins.
- Never send camera pictures or video.
- Limit message size and message rate on the server.

## 1.8 Test modes

- **Keyboard mode** (`?input=keyboard`): `F` left punch, `J` right punch, `Space` block. It makes the same points as the camera, so all later code is the same.
- **Practice mode:** one player against a simple computer rival. It needs no server.
- **Debug panel** (`?debug=1`): arm points, wrist speed, elbow angle, punch log, pictures per second, message delay. It has sliders for the values in 1.6.

## 1.9 Folders

```
shared/protocol.ts      messages
server/                 rooms, relay, serves the app
src/screens/            the shadcn screens
src/components/ui/      shadcn parts
src/tracking/           camera, worker, smoothing, body units
src/game/               punch, block, health, config
src/net/                connection
src/scene/              PixiJS scene, fighter parts, rig types
src/effects/            CODEX ONLY: animations
public/art/             CODEX ONLY: images and manifest.json
```

Claude does not edit the two Codex folders. If something in them is wrong, send Codex a new prompt.

## 1.10 The agreement between the app and the animations

Create `src/scene/rig.ts` first, with exactly this. Codex imports it and does not change it.

```ts
import type { Container } from "pixi.js"; // version 8

export type PartName =
  | "torso" | "head"
  | "upperArmL" | "forearmL" | "gloveL"
  | "upperArmR" | "forearmR" | "gloveR";

/** Added on top of the live pose. Reset to zero by the scene before each frame. */
export interface Offset { x: number; y: number; rotation: number; scaleX: number; scaleY: number; }

export interface FighterRig {
  root: Container;
  parts: Record<PartName, Container>;     // holds a plain shape or an image
  offsets: Record<PartName, Offset>;      // scaleX and scaleY are added to 1
  effectsLayer: Container;                // in front of the fighter
  setDamageLevel(level: 0 | 1 | 2 | 3): void;
  showHitFace(ms: number): void;          // shows head-hit.png, then the normal head
  setLivePose(enabled: boolean): void;    // false only during a knockout
}

export interface EffectContext {
  shake(strength: number, ms: number): void;
  freeze(ms: number): void;               // hit stop
  reducedMotion: boolean;
}

export interface Effect {
  /** Returns false when finished. */
  update(deltaMs: number): boolean;
  destroy(): void;
}

export interface EffectsApi {
  idle(rig: FighterRig, ctx: EffectContext): Effect;
  hit(rig: FighterRig, ctx: EffectContext, o: { fromSide: "left" | "right"; power: number }): Effect;
  blocked(rig: FighterRig, ctx: EffectContext, o: { fromSide: "left" | "right"; power: number }): Effect;
  damageUp(rig: FighterRig, ctx: EffectContext, o: { level: 1 | 2 | 3 }): Effect;
  knockout(rig: FighterRig, ctx: EffectContext): Effect;
  win(rig: FighterRig, ctx: EffectContext): Effect;
  contact(layer: Container, ctx: EffectContext, o: { x: number; y: number }): Effect;
  hurtView(view: Container, ctx: EffectContext, o: { power: number }): Effect;
}
```

`FighterRig` is only for the rival. My own gloves are not a rig. They get no animation except the live arms and `hurtView`.

`public/art/manifest.json` has this shape. Points are pixels from the top left of the image.

```ts
type Point = [number, number];
interface ArtEntry { width: number; height: number; pivot: Point | null; end: Point | null; }
interface TorsoEntry extends ArtEntry { neck: Point; shoulderL: Point; shoulderR: Point; } // the fighter's own left and right
interface Manifest {
  torso: { red: TorsoEntry; teal: TorsoEntry };
  heads: [ArtEntry, ArtEntry, ArtEntry, ArtEntry];   // head-0 to head-3
  headHit: ArtEntry;
  upperArm: ArtEntry; forearm: ArtEntry; myForearm: ArtEntry;
  gloveFront: { red: ArtEntry; teal: ArtEntry };
  gloveBack: { red: ArtEntry; teal: ArtEntry };
  ring: ArtEntry;
}
```

`fromSide` is the side of the screen. `src/effects/index.ts` exports `effects: EffectsApi`. Until Codex delivers, use an empty version in `src/scene/stubEffects.ts`.

Damage levels: 0 above 70 health, 1 above 40, 2 above 15, 3 at 15 or less.

## 1.11 Order of work

Finish and check each step before the next one. Codex can work at the same time.

1. **App and shapes.** Set up the app and `rig.ts`. Make the fighter from plain colored shapes with the same part names. Then start Codex job A1. **Show the user `master.png` and wait for a yes** before job A2.
2. **My arms.** Camera check, tracking, my gloves and a mirror test with the rival view. **Stop and ask the user to test with real arms.** Tune the punch values with the user.
3. **Two players.** Server, rooms, live rival. Test with two browser windows.
4. **The fight.** Punch, block, health, clock, knockout, result, rematch. Start Codex job B when `rig.ts` is stable.
5. **Art and animations.** Load the art from `public/art/manifest.json`. Replace the empty effects. A missing image must fall back to the plain shape.
6. **Online.** Prepare one production build and a Dockerfile. The camera needs `https`. Ask the user before you create an account, install a tunnel or put the app online.

## 1.12 Tests

- **Logic (Vitest):** elbow angle, body units, left and right, punch start and reset, block, damage, a punch id used twice, health that goes up.
- **Punch data:** made-up point series for a slow stretch (no punch), a fast side punch (one punch), a fast punch toward the camera (one punch), and shaking hands (no punch).
- **Two players (Playwright, keyboard mode):** two browser windows join one room. One lands a hit, the other blocks one, one wins by knockout, and both see the same result. Then they start a rematch.
- **Look:** take pictures of every screen at 1440x900 and 1280x720, and look at them.

## 1.13 The game is done when

- A real person's arms move the gloves with no swapped sides.
- 10 real punches give at least 8 found punches. 30 seconds of guard gives no more than 1 false punch.
- The scene runs at about 60 pictures per second on the user's computer, and tracking runs at 20 or more.
- Two people on two computers finish a fight and see the same winner.
- All tests pass, and there are no errors in the browser console.

Only the user can check the lines that need a real person or a second computer. Say clearly which lines are not checked yet.

---

# Part 2: art and animations (Codex)

Claude sends these three jobs with this command, from the project folder. Replace `JOB.md` with a file that contains the job text.

```bash
/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex exec -m gpt-6.3-astra -s workspace-write --skip-git-repo-check -C "$PWD" - < JOB.md
```

For job A1, put `-i art-tests/style-a-paper.png` right after `exec`. For job A2, put `-i public/art/master.png` there. Run the jobs in the background, because the images take several minutes. After each job, Claude opens every image and plays every animation before accepting it.

## Job A1: the fighter

> Make the art for a two-player browser boxing game. Write files only in `public/art/`. Use your built-in image generation tool. Do not draw the images with code. You may use code to cut, resize and check them.
>
> The attached image sets the material: a jointed paper puppet. Keep the thick cut paper, rough edges, stacked layers and brass pins. Make the character more original: a long wide jaw, one ear folded over like a paper corner, uneven eyebrows, very big gloves, wide shoulders and a small waist. The waistband is red. The face is calm and stubborn. It must not look like a known character.
>
> Style rules for every image:
> - Colors: cream #F4E9D8, ink #1F1B2E, red #E4432D, yellow #F5B82E.
> - Light comes from the top left. Shadows between layers are small and soft.
> - No words, logos, neon, glowing lines, shiny plastic or blood. Do not copy any game, film or artist.
> - Transparent background with clean edges. No glow and no floor shadow.
>
> Make `master.png`, 1024x1536: the full fighter, front view, arms straight down and away from the body. Look at it and fix it. Then stop. Make no other image.

## Job A2: the parts

Start this job only after the user approves `master.png`. Copy the style rules from job A1 to the top of this job.

> Make the separate parts of the attached fighter, `public/art/master.png`. Write files only in `public/art/`. Use your built-in image generation tool. Do not draw the images with code. You may use code to cut, resize and check them. Do not change `master.png`.
>
> Step 1. Use `master.png` as the reference for every part below. Draw each part alone, straight, in the center. Extend the paper past each joint in a round shape, so no hole shows when the joint turns.
>
> | File | Size | Content | Joint point |
> |---|---|---|---|
> | `torso-red.png` | 1024x1024 | Neck base, chest, waist, top of the shorts. No head and no arms. | neck base |
> | `head-0.png` | 1024x1024 | Head and neck, no damage | bottom of neck |
> | `head-1.png` | 1024x1024 | Same head, light creases on one cheek | same as head-0 |
> | `head-2.png` | 1024x1024 | Same head, deep creases and one small tear that shows a yellow layer | same as head-0 |
> | `head-3.png` | 1024x1024 | Same head, several tears, one flap of paper hanging | same as head-0 |
> | `head-hit.png` | 1024x1024 | Same head, eyes shut, face squeezed by a hit | same as head-0 |
> | `upper-arm.png` | 512x1024 | Shoulder at the top, elbow at the bottom | shoulder pin |
> | `forearm.png` | 512x1024 | Elbow at the top, wrist at the bottom | elbow pin |
> | `glove-front-red.png` | 1024x1024 | Rival's right glove, knuckles toward the viewer | wrist |
> | `glove-back-red.png` | 1024x1024 | My right glove from behind, thumb on the left, wrist at the bottom | wrist |
> | `my-forearm.png` | 512x1024 | My right forearm from behind, wrist at the top, elbow at the bottom | elbow |
> | `ring.png` | 1536x1024 | Paper boxing ring from the inside, ropes, a simple paper crowd, empty center. No transparency. | none |
>
> The five heads must have the same size, position and angle. Edit `head-0.png` to make the others.
>
> Step 2. Make the teal versions of the torso and both gloves by changing only the red paper to #12908E. Name them `-teal.png`. The torso must have a clear red area, such as the waistband, so the two sides look different.
>
> Step 3. Write `public/art/manifest.json`. Follow the `Manifest` type in section 1.10 of `PROMPT.md` exactly. `pivot` is the joint point. `end` is the next joint point, or null. For the torso, also give `neck`, `shoulderL` and `shoulderR`. Measure the points on the final images. Do not guess.
>
> Step 4. Check your work. Put the parts together with the pivots, once with straight arms and once with both arms in a guard. Save the two pictures as `check-straight.png` and `check-guard.png`. Look for gaps, wrong sizes, color differences and leftover background. Fix the problems.
>
> At the end, list each file, its size, whether the transparency is real, and every problem that is still there.

## Job B: the animations

> Write the animations for a two-player browser boxing game. The app uses PixiJS version 8 and TypeScript. Write files only in `src/effects/`. Read `src/scene/rig.ts` first and follow it exactly. Do not change it. Do not install packages.
>
> The fighter is a paper puppet. Paper is light and stiff. It snaps, bends, flutters and folds. It does not stretch like rubber.
>
> The most important rule: the player's real arms move the fighter live. Your animations add to that movement through `rig.offsets`. They must never replace it. The one exception is `knockout`, which calls `rig.setLivePose(false)`.
>
> Export `effects: EffectsApi` from `src/effects/index.ts` with these:
>
> - **idle:** slow breathing in the torso and a tiny late movement in the head. Never move the arms. It runs until it is destroyed.
> - **contact:** a very small paper puff, about 150 ms, at the given point. The puncher sees it before the full hit.
> - **hit:** call `rig.showHitFace(300)` and freeze for 50 to 90 ms by power. Then the head snaps away from the hit side in about 60 ms and returns in about 350 ms, with one small extra swing. The torso follows 40 ms later. Show a burst of torn paper at the head and 8 to 20 paper bits that spin and fall. Shake the screen by power.
> - **blocked:** a short shake in both gloves, a small puff of paper dust, no head snap. It must look clearly weaker than a hit.
> - **damageUp:** call `rig.setDamageLevel`, then flick one larger paper strip off the head.
> - **knockout:** about 1.8 seconds. The head snaps back. The body holds still for a moment. Then the arms go loose, the fighter folds at the waist and joints, and it drops down like paper with one small flutter. It stays down.
> - **win:** a small proud bounce of the torso and head. The arms stay live.
> - **hurtView:** for the player who gets hit. The view tilts a little, and torn red paper edges close in from the sides for about 300 ms.
>
> Rules:
> - Draw bursts and paper bits with PixiJS Graphics in cream #F4E9D8, red #E4432D and yellow #F5B82E. No glow, no neon, no blur.
> - Use `deltaMs` for all timing. Do not use timers. The result must be the same at 30 and 120 pictures per second.
> - Two hits can overlap. Add to the offsets and never set them. Limit the total head turn to 35 degrees.
> - Reuse paper bits. Never have more than 80 on the screen.
> - When an effect ends or is destroyed, remove everything it made.
> - If `reducedMotion` is true, use no shake and no tilt, and use half the paper bits.
> - No `any` types. The project type check must pass.
>
> Also make `src/effects/demo.ts`, which exports `mountDemo(rig, ctx)`. It adds one button for each animation, so a person can look at each one alone.
>
> At the end, report which checks you ran, their results, and anything you could not check.
