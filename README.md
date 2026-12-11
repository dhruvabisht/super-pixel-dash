# Super Pixel Dash

A hand-pixelled 2D platformer that runs in the browser. You play a hooded courier with a long red scarf, crossing five worlds to reach the Kilnwarden, an iron golem with a furnace for a heart. Sign in with Google to post runs to a global leaderboard, or play offline with scores saved on your device.

- **No build step and no dependencies.** It is plain HTML5 Canvas, vanilla JavaScript (ES2017+) and CSS.
- **No asset files.** Every sprite, tile, background and letter of the font is drawn in code onto a 384×224 canvas. Every sound effect and song is synthesized with the Web Audio API.
- **One pixel grid.** Menus, HUD and text are drawn on the game canvas with the game's own 5×7 bitmap font. The canvas is scaled in whole pixels when the window allows it.
- **Leaderboard.** Firebase Auth (Google Sign-In) and Cloud Firestore power the global board. A `localStorage` fallback means the game works offline and before Firebase is set up.
- **Hosting.** It deploys to GitHub Pages automatically through GitHub Actions.

---

## The worlds

| # | World | Theme and hazards |
|---|-------|-------------------|
| 1 | **Grassland** | Meadow terraces, a garden of old stone pillars with wooden ledges, rune blocks, mosslings and flitters, a rock pile that keeps rolling boulders down the lane, and a moving platform over a wide gap |
| 2 | **Crystal Cavern** | Pitch dark. Light comes only from you, the crystals and the coins. Ceiling drips, swooping flitters, thornbacks, spike floors and crumbling rocks |
| 3 | **Sky Kingdom** | One-way cloud ledges, horizontal and vertical moving platforms, headwind and tailwind gusts, and bottomless sky |
| 4 | **Lava Castle** | Rotating fire chains, leaping lava sprites, crumbling bridges over lava, and a climb while the lava rises |
| 5 | **Iron Fortress** | A short gauntlet, then a sealed arena with **the Kilnwarden**: 9 HP across 3 phases |

The enemies:

- **Mosslings** walk back and forth. Stomp them.
- **Flitters** hover, patrol or dive at you. They shiver just before they dive. Stomp them.
- **Thornbacks** have spines and can't be stomped. Go around or over them.

**How the Kilnwarden fights:**

- **Phase 1:** walks, throws slag boulders and leaps at you.
- **Phase 2:** its core runs hotter. It adds ground-pound shockwaves and 3-way fireball spreads.
- **Phase 3:** the core goes white. It moves faster and adds 5-way spreads, double throws and a fireball rain with warning markers.

Stomp its head while it isn't flashing. A stomp while it is flashing just clanks off its armour. It is stunned for a moment after each ground pound, which is your opening.

## Controls

| Action | Keyboard | Gamepad | Touch |
|--------|----------|---------|-------|
| Move | ← → / A D | D-pad / left stick | Drag on the left half of the screen |
| Jump (hold to jump higher) | Space / ↑ / W / Z | A | A |
| Run | Shift / X | X / B / RT, or push the stick all the way | B, or drag far from where you started |
| Crouch | ↓ / S | Down | Drag down |
| Pause | P / Esc | Start | II |
| Sound on/off | M | – | Options menu |

Menus work with the arrow keys, Enter and Esc, with a gamepad, or by clicking and tapping.

### How the movement feels

These are the numbers in `PHYS` in `js/game.js` (pixels and pixels per frame at 60 fps):

- **Variable jump.** Rising while you hold Jump uses light gravity (0.36). Letting go cuts the jump. Falling is heavier (0.52), and a band around the top of the jump floats (0.2). A tap is a ¾-tile hop. A full hold rises about 4.6 tiles. A running jump clears about 9 tiles.
- **Forgiveness.** Coyote time (7 frames after leaving a ledge), jump buffering (8 frames before landing), corner correction (bumping a ceiling corner by up to 4 px slides you around it), and a ledge assist (missing a ledge by up to 4 px pops you onto it).
- **Ground feel.** Acceleration with a turnaround boost, a skid when you reverse at speed, and walk and run caps of 2.4 and 3.3.
- **Impact.** Stomps, hits and broken bricks freeze the action for a few frames (hit-stop). They also add trauma-based screen shake, which you can turn off in Options. The camera looks ahead in the direction you're moving.
- **The scarf** is a small rope simulation tied to the courier's neck. It streams behind you, flutters harder at speed, rests on the ground, and is left floating when you lose a life.

## Scoring

Each world you clear is scored as:

```
World Score = (Coins Collected × 500) + Max(0, 10000 − (TimeTakenInSeconds × 50))
```

- Your run score is the sum of your world scores.
- If you get a Game Over partway through a world, you still get the coin points from that world, but no time bonus.
- Every 50 coins gives you an extra life.
- You have 3 lives per run and 3 HP per life. Pits and lava kill instantly.
- Lighting a lantern (checkpoint) saves your respawn point. Touching the beacon at the end of a world clears it.

---

## Quick start (local)

The game itself will run if you open `index.html` directly, but Google Sign-In and the Firebase SDK need a real `http(s)` origin. Serve the folder over HTTP:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static server works, for example `npx serve`.

> Add `?unlockall` to the URL to unlock every world in level select, which is handy for testing.

## File structure

```
index.html                    Canvas, touch controls, the hidden name field and a screen-reader live region
style.css                     Whole-pixel scaling, the optional scanline overlay, touch controls
js/font.js                    The 5x7 bitmap font and the bevelled logo lettering
js/art.js                     All pixel art: the courier, enemies, auto-tiled terrain, tiles, decorations,
                              parallax backgrounds, the Kilnwarden, dithered fades and cave lighting
js/levels.js                  World themes (palettes), level layouts (builder DSL), enemy and boss behaviour
js/ui.js                      Every menu, the HUD, the boss bar, banners and toasts, drawn on the canvas
js/game.js                    Fixed 60 Hz loop, input (keyboard, gamepad, touch), physics and feel,
                              collisions, particles, camera, scarf, run and score flow, render pipeline
js/audio.js                   Web Audio synth: pulse waves, stepped-triangle bass, LFSR noise,
                              sound effects, jingles and a four-channel step sequencer
js/firebase.js                Google Sign-In, Firestore high scores, local fallback and retry queue
js/firebase-config.example.js Template for the gitignored js/firebase-config.js (Firebase web config)
firestore.rules               Security rules for the `pixeldash_scores` collection
.github/workflows/deploy.yml  GitHub Pages deployment on every push to `main`
```

---

## Firebase setup (global leaderboard)

The game works without Firebase: scores are saved to `localStorage` and the leaderboard shows "LOCAL (THIS DEVICE)". Follow these steps to turn on Google Sign-In and the global board.

> **Current setup:** the live game uses the existing **MP3 Player IOS** Firebase project (`mp3-player-ios`) through its own web app, *Super Pixel Dash*. The leaderboard lives in its own collection, `pixeldash_scores`, separate from the MP3 app's data. Google sign-in is shared with that project, so game players appear in its Authentication user list.
>
> You can also use a project that already belongs to another app. Register a new web app in it, then follow steps 2–4. In step 4, **merge** the rules instead of replacing them.

### 1. Create a project and a web app

1. Go to the [Firebase console](https://console.firebase.google.com/) and click **Add project**. Google Analytics is optional.
2. On the project overview, click the **Web** icon (`</>`) to register a web app. You don't need Firebase Hosting.
3. Copy the `firebaseConfig` object that Firebase shows you.

### 2. Add the config (kept out of git)

The config is **not committed**. `js/firebase-config.js` is gitignored, and `js/firebase.js` only contains placeholders.

- **For the live site:** add a repository secret named `FIREBASE_CONFIG` (Settings → Secrets and variables → Actions) whose value is the config as JSON, for example `{"apiKey":"...","authDomain":"...","projectId":"...","storageBucket":"...","messagingSenderId":"...","appId":"..."}`. The deploy workflow writes it to `js/firebase-config.js` at build time. *This repo already has the secret set.*
- **For local testing:** copy `js/firebase-config.example.js` to `js/firebase-config.js` and fill in your values.

> A Firebase web API key can never be fully hidden. Browsers need it, so it's always readable on the live site. Protect it by **restricting the key** in Google Cloud console → APIs & Services → Credentials:
> - **Website restrictions:** `https://<you>.github.io/*` and `https://<project-id>.firebaseapp.com/*`. The second one is where the Google sign-in popup runs.
> - **API restrictions:** only *Identity Toolkit API*, *Token Service API* and *Cloud Firestore API*.
>
> The live game uses a dedicated key restricted exactly this way.

### 3. Enable Google Sign-In

1. Go to **Build → Authentication → Get started**.
2. Open the **Sign-in method** tab, enable **Google**, choose a support email and save.
3. Open the **Settings** tab, go to **Authorized domains** and add every domain that will host the game:
   - `localhost` (already there by default)
   - `<your-username>.github.io`
   - your custom domain, if you have one

### 4. Create Firestore and apply the rules

1. Go to **Build → Firestore Database → Create database**, pick a location and start in **production mode**.
2. Open the **Rules** tab, paste the contents of [`firestore.rules`](firestore.rules) and click **Publish**.

> **Using a project that other apps also use?** Publishing rules **replaces all** of the project's rules. Copy only the `match /pixeldash_scores/{scoreId}` block into the existing rules, just above any catch-all `match /{document=**}` rule. Also add it to that app's own `firestore.rules` file, so its next deploy keeps the leaderboard.

The rules work like this:

- Anyone can read the leaderboard.
- Only a signed-in user can add a score, and only under their own `uid`.
- Field types and ranges are validated. The `createdAt` timestamp must come from the server.
- Scores can't be edited or deleted from the client.

Firestore creates the single-field index that the `orderBy('score', 'desc')` query needs automatically. You don't need to create one.

> **Anti-cheat note:** the game logic runs in the client. The rules reject impossible values, such as more coins than exist or scores above the theoretical maximum of about 162,000. They can't fully stop a determined cheater. For a competitive board, validate runs in a Cloud Function.

### What gets stored

Collection `pixeldash_scores`, one document per finished run:

| Field | Type | Notes |
|-------|------|-------|
| `uid` | string | Firebase Auth uid |
| `name` | string | Google display name (max 24 characters) |
| `photoURL` | string | Google avatar URL |
| `level` | int | World reached (1–5) |
| `cleared` | bool | `true` if the boss was beaten (shown as ★) |
| `coins` | int | Total coins in the run |
| `time` | int | Total seconds in the run |
| `score` | int | Total score in the run |
| `createdAt` | timestamp | Server time |

If an upload fails (offline, timeout), the score is kept in a local retry queue. The game uploads it automatically the next time that player signs in.

---

## Deploying to GitHub Pages

1. Create a GitHub repository and push this project to the `main` branch:

   ```bash
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```

2. In the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Every push to `main` now runs `.github/workflows/deploy.yml`. The workflow:
   - checks the syntax of every JS file,
   - assembles `index.html`, `style.css` and `js/` into `_site`,
   - optionally injects the `FIREBASE_CONFIG` secret,
   - publishes the site.

   You can also run it by hand from the **Actions** tab, using *Run workflow*.
4. The site is served at `https://<you>.github.io/<repo>/`. Remember to add `<you>.github.io` to Firebase's **Authorized domains**.

All asset paths are relative, so the game works from a project sub-path with no extra configuration.

---

## Customising

### Levels

Each world in `js/levels.js` is built with a small builder DSL on a grid 14 rows tall:

```js
b.ground(0, 15);               // solid ground, columns 0–15, top at row 12
b.ground(22, 27, 10);          // a raised terrace with its top at row 10
b.row(36, 8, 'B?B');           // bricks and a rune block on row 8
b.pipe(44, 3);                 // a 2-wide stone pillar, 3 tiles tall
b.coins(36, 9, 3);             // a row of coins
b.enemy('walker', 20, 11);     // enemy standing on row 11
b.enemy('platform', 119, 10, { w: 3, axis: 'x', range: 5, speed: 0.8 });
b.checkpoint(92);              // a lantern
b.goal(196, 8);                // the beacon, standing on row 9
```

The characters `row()` understands:

| Character | Tile |
|-----------|------|
| `#` | ground |
| `B` | brick |
| `?` | rune block (gives a coin) |
| `S` | stone |
| `=` | one-way ledge (wood, rock, cloud or stone, by theme) |
| `~` | crumbling tile |
| `^` | spikes |
| `L` | lava |
| `o` | coin |
| `*` | crystal (decoration) |

Ground tiles are auto-tiled from their neighbours, so any shape you fill gets edges, rounded corners and grass or moss on top. Decorations (flowers, mushrooms, bones, banners) are scattered automatically on free ground.

**Physics budget for level design:** a full jump rises about 4.6 tiles (enough to stand on a block row 4 tiles above the ground). It reaches about 6.5 tiles across at walking speed and about 9 at running speed.

### Enemies and hazards

Each type is a behaviour object in `Levels.BEHAVIORS` with `init`, `update`, `draw` and optional `onStomp`, `onBump`, `onTouch` and `collide` hooks. The available types are:

`walker`, `spiny`, `flyer` (hover, patrol or swoop), `barrel`, `barrelSpawner`, `fireball`, `leaper`, `firebar`, `drip`, `platform`, `wind`, `risingLava`, `checkpoint`, `goal`, `bossTrigger`, `shockwave`, `boss`.

Some names in the code differ from the names in the game. `walker` is the mossling, `spiny` the thornback and `flyer` the flitter. `barrel` and `barrelSpawner` are the boulder and the rock pile, `leaper` is the lava sprite and `firebar` is the fire chain. `checkpoint` is the lantern and `goal` the beacon.

### Look and sound

- **Themes:** the `THEMES` palettes in `js/levels.js`. Each world sets its outline colour, terrain style, background builder, enemy palettes and how dark it is.
- **Sprites:** the `HERO` frames and `SHEETS` in `js/art.js`. Sprites are strings of palette letters. A 1px outline is added automatically. `HERO_NECK` says where the scarf is tied in each frame.
- **Sprite preview:** open `dev/sprites.html` (for example `dev/sprites.html?z=6&theme=cave`) to see every sprite, tile and the logo at a large zoom. It is not deployed.
- **Music:** `SONGS` in `js/audio.js`. Each section has `lead`, `bass`, `arp` (chord names) and `drums` (`k` kick, `s` snare, `h` hat, `o` open hat) tracks of eighth-note steps. Use note names, `-` for a rest, `~` to hold and `|` as a bar line.

## Debugging

Open the browser console:

- `SPD.G` shows the live game state.
- `SPD.loadLevel(3)` jumps to World 4.
- `SPD.step(60, { right: true, jump: true })` advances 60 frames with keys held. It's useful for scripted tests.
- `SPD.freeze()` stops the clock but keeps drawing, so only `SPD.step` moves time. `SPD.freeze(false)` restarts it.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "Firebase is not configured yet" | Set the `FIREBASE_CONFIG` secret (live site) or create `js/firebase-config.js` (local) |
| `API_KEY_HTTP_REFERRER_BLOCKED` | Add the site's address to the key's website restrictions in Google Cloud console |
| `auth/unauthorized-domain` | Add the domain under Authentication → Settings → Authorized domains |
| `auth/operation-not-allowed` | Enable the Google provider under Authentication → Sign-in method |
| Leaderboard shows LOCAL even after setup | Check the console. Usually the Firestore database hasn't been created yet or the rules haven't been published |
| Popup blocked | The game falls back to redirect sign-in automatically |
| No sound | Browsers start audio only after your first click or key press. Press M, or check MUSIC and SOUND FX in Options |
| Sign-in fails when opened as a file | Serve it over HTTP (see Quick start) |

## Credits

All code, pixel art, the font, the music and the sound effects are original and made for this game.
