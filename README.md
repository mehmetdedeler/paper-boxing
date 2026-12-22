# Paper Boxing

Two players box from two computers. The webcam reads each player's arms.

Play: https://paper-boxing.vercel.app

## Play
1. Player 1 types a name, clicks **Create fight**, and does the camera check.
2. Player 1 sends the link to player 2.
3. While you wait, practice in the ring. **Copy me** shows a 3D fighter that copies your arms. **Box the coach** boxes back.
4. Both click **I am ready**.

After the first camera check, make your own fighter: click **Scan my face**. The photo stays on your computer. A switch lets your friend see it.

The fight starts with your hands down. Then nothing is covered. You cover something only on purpose:
- **Head:** hold your fists in front of your face. For hooks, hold them at the sides of your head.
- **Body:** hold both fists together in front of your belly. Elbows at your sides do not count.
- **Slip:** move your head fast, and a straight punch misses. Go down fast to avoid a hook.

The punches, from weak to strong:
- **Jab:** straight, with the front hand. Fast, and it costs little energy.
- **Cross:** straight, with the other hand.
- **Hook:** a bent arm from the side.
- **Uppercut:** the fist goes up from your belly to the chin, or to the belly of the rival.
- **Overhand:** the fist goes up at the side, over the top, and down to the head.
- **Height counts:** the glove lands where your fist really goes: forehead, chin, chest or belly. Too high or too low is a miss.
- **Distance counts:** move closer to the camera to step in, move back to avoid a punch. Hooks and uppercuts are shorter than straight punches.

The head hurts almost twice as much as the body. A body punch takes energy from the other player.

The energy bar shows how tired you are. Less energy means weaker punches. At zero you are worn out: stop punching until the bar comes back. Hanging arms rest fastest. In the settings you choose your front hand, and you can put the camera behind your fighter.

For the best arm reading, stand or sit so the camera sees your face, both shoulders and your belly. Use good light from the front.

Add `?input=keyboard` to play with keys: `F` `J` punch, `D` `K` body, `S` `L` hook, `R` `U` uppercut, `E` `I` overhand, `Shift` makes it low, `W` closer, `X` back, `Space` covers the head, `B` covers the body, arrows move. Add `?debug=1` to see and change the arm values, and to record 10 seconds of arm points in a file.

## Work on it
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # rules and arm tracking
npm run test:e2e   # two real browser windows (needs Chrome)
npx vercel@latest deploy --prod
```

- `shared/` fight rules and messages, used by the server and the app
- `server/`, `api/` live connection
- `src/tracking/` camera, body model (15 points), hand model (21 points for each hand), punches, blocks
- `shared/stamina.ts` the energy of a player
- `shared/contact.ts` decides each punch in 3D: head, body, block or miss
- `src/scene3d/` the 3D fight (Three.js): `drive.ts` moves the joints from the 3D arm points, `fight3d.ts` is the camera and the fight
- `src/scene3d/fighter/` the realistic fighter: skin, hair, clothes, and the player's own face (`face.ts`)
- `src/scene3d/arena`, `effects` the arena and the animations, made by Codex with GPT-6.3 Astra
- `src/tracking/faceScan.ts` reads the face from the camera, only on this computer
- `tools/body/build.py` builds the bodies in `public/models/v3/`. `tools/blender/` holds the Blender scripts of Astra: gloves, clothes, skin and arena
- `tests/face-check.mjs` shows a picture of a person to the face scan
- `tests/look3d.mjs` takes pictures of each animation
- `tests/camera-check.mjs` plays a webcam video through the arm reader

Keep `maxDuration` at 300 in `vercel.json`. The app gets a new connection between fights, because the host closes each one after 5 minutes.

## Free work that this game uses

- Bodies, skin, hair and eyes: MakeHuman data (CC0), from the npm package `ara3d-data`
- `src/scene3d/fighter/align.ts`: from HumanForge (MIT)
- Arm, hand and face models: Google MediaPipe (Apache 2.0)
