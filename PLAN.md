# Boxing game plan

Two players box from two computers. The camera sees your arms, and your fighter copies them.

## 1. The main rule

GPT draws the fighter. Code moves the arms.

A ready-made animation always plays the same way, but your arms move in a new way each time. So GPT draws the fighter in separate parts, like a paper puppet. The code then moves each part to match your real arm.

GPT can also make short animations for moments that do not copy a player, such as a hit burst.

## 2. The style

Pick one. We test each with one image before we choose.

| Style | Look | What a hit does |
|---|---|---|
| **A. Paper fighters (my pick)** | Thick cut paper, visible layers, metal pins at the joints | The paper creases, then tears. At a knockout, the fighter folds up and drops. |
| B. Shadow fighters | Black puppets in front of a warm lamp | Light shines through new cracks. |
| C. Clay fighters | Soft clay with finger marks | The glove leaves a dent. |

Why A: a paper puppet is made of flat parts, so our flat parts look right. The damage also becomes the special thing people remember.

### Style sheet for A (every prompt uses this)

- **Material:** thick cut paper, rough edges, small soft shadows between layers.
- **Colors:** cream `#F4E9D8`, ink `#1F1B2E`, red `#E4432D`, teal `#12908E`, yellow `#F5B82E`.
- **Shapes:** big gloves, wide shoulders, small waist. Simple shapes that read well from far away.
- **Joints:** one round brass pin at each shoulder, elbow and wrist.
- **Never:** neon, glowing lines, shiny 3D plastic, words inside images, or the name of any game, film or artist.

## 3. Who does what

| Tool | Job |
|---|---|
| GPT-6.3 Astra in Codex | Improves the image prompts, orders the images, checks that they match, makes the hit and knockout effects |
| OpenAI image tool | Draws the pictures |
| Claude (this session) | Camera, arm copying, online play, hits, health, joining the art to the game, tests |
| You | Sign in, pick the style, approve the fighter, test with a real person |

The game does not need Claude API credits to run. Later, they could pay for a ring announcer that talks about the fight. This is optional.

Two tools must not edit the same files. So Codex writes only in `public/art/` and `src/effects/`. Claude writes everything else.

## 4. The art list

All parts are PNG files with a clear (see-through) background. Draw arms straight, pointing down. The joint point is where the part turns.

| File | What | Size (px) | Joint point |
|---|---|---|---|
| `master.png` | Whole fighter, front view, arms down | 1024x1536 | none |
| `torso.png` | Chest, waist, shorts | 1024x1024 | neck |
| `head-0.png` to `head-3.png` | Head: fresh, creased, torn, badly torn | 1024x1024 | bottom of neck |
| `head-hit.png` | Head at the moment of a hit | 1024x1024 | bottom of neck |
| `upper-arm.png` | Shoulder to elbow | 512x1024 | shoulder pin |
| `forearm.png` | Elbow to wrist | 512x1024 | elbow pin |
| `glove-front.png` | Rival's glove, seen from the front | 1024x1024 | wrist pin |
| `glove-back.png` | Your glove, seen from behind | 1024x1024 | wrist pin |
| `my-forearm.png` | Your forearm, seen from behind | 512x1024 | elbow |
| `ring.png` | Ring, ropes and paper crowd | 1536x1024 | none |
| `hit-burst`, `paper-bits` | Hit effects | made in code | none |

- The code flips one arm to make the other arm.
- Player 1 is red and player 2 is teal. The body is the same, so we draw it once and change the color.

## 5. How the animation becomes good

The code adds these to the live arms:

1. **Smooth arms.** The code removes small shakes from the camera points.
2. **Depth.** The rival's glove grows fast as it comes to you.
3. **Weight.** The body turns with each punch, and the head moves a little late.
4. **Hit stop.** The picture freezes for about 0.08 seconds on a hit, so the hit feels strong.
5. **Hit reaction.** The head snaps back, paper bits fly, and the screen shakes.
6. **Lasting damage.** Creases and tears stay until the end of the fight.
7. **Knockout.** The fighter folds at the joints and drops like paper.

## 6. First prompts

**Master fighter**

> A boxer built as a jointed paper puppet, full body, facing the viewer, standing straight, both arms hanging straight down and away from the body. Thick cut paper with rough edges, visible stacked layers and small soft shadows between them. One round brass pin at each shoulder, elbow and wrist. Very large gloves, wide shoulders, small waist. Colors: cream #F4E9D8, ink #1F1B2E, red #E4432D, yellow #F5B82E. Original character, calm and stubborn face. Plain transparent background. No words, no neon, no glow, no plastic shine.

**Each part (sent together with `master.png`)**

> Using the attached fighter as the exact reference, draw only the FOREARM as one separate paper piece, straight, elbow at the top, wrist at the bottom, one brass pin at the top. Same paper, colors, edge style and light. Centered, transparent background, nothing else in the image.

**Head damage (sent together with `head-0.png`)**

> Keep this exact head, same size, position and angle. Change only the paper: add deep creases on the left cheek and one small tear above the eye that shows a yellow layer below. No blood.

## 7. Steps

| Step | Claude | GPT / Codex | Done when |
|---|---|---|---|
| 1 | Camera and arm copying with plain shapes | One test image for each style | Your arms move the shapes, and you picked a style |
| 2 | Two computers join with one link | `master.png` | Each player sees the other move, and you approved the fighter |
| 3 | Punch, block, damage, knockout, rematch | All parts from the art list | A full fight works with plain shapes |
| 4 | Put the art on the moving parts | Hit burst, paper bits, knockout | A full fight works with the art |
| 5 | Put it online and tune it | Fix parts that do not match | Two people finish a fight on two computers |

The game works with plain shapes first. So a late or bad picture never stops us.

## 8. Risks

| Risk | What we do |
|---|---|
| Parts do not match each other | Make every part from `master.png`. Redo bad ones. |
| The background is not clear | Test this with the first image. If it fails, use a flat color and remove it in code. |
| Images use too many credits | Make drafts at low quality. Check the credits used after the first image. |
| The camera misses fast punches | Test in step 1, before we make all the art. |
| The game looks like other Astra games | Astra must follow the style sheet. It does not choose the style. |

## 9. Access

Codex is ready. It is inside the ChatGPT app, and you are signed in with your ChatGPT account. Claude sends the prompts through it, and the images arrive in this folder.

Test images for the three styles are in `art-tests/`. The clear background works.

Do not paste a password or key into the chat.
