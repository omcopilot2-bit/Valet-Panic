# Valet Panic — Nocturne Hotel

An isometric 3D browser game prototype. Memory mode uses the Nocturne Hotel forecourt; the 10-shift Duel campaign visits venues with distinct parking arrangements, from the Casino Roundabout to the Opera Red Carpet and Terminal Run. Duel is the public mode. Memory remains in the code with its title button hidden.

- **Memory** (Classic in the code) – guests arrive in distinct cars, you park each in its assigned bay, then find the right vehicle when the lobby calls.
- **Duel** (Shifts in the code) – a 10-level arcade campaign, played as a **duel against an AI rival valet**. Both of you work the same lot and race for the same cars; whoever parks and returns more cars before the shift ends wins. Each shift has its own parking rules and a results screen. Park fast, chain combos, hand cars back to guests, and beat the rival to them.

## Shifts (campaign)
Each shift has a set number of guests (3–19), a time limit (90–370 s) and its own rules. **You must beat the rival to unlock the next shift** (1 star); replay to win by more for 2 and 3 stars. **The shift ends when the lot is empty**: after the last guest has arrived, "closing time" begins and the level completes once every car has been handed back (or the clock runs out). The results screen shows stars, XP, unlocks, your clear bonus, the mini-goal and what cost you the most, with a one-key "Next shift".

| # | Shift | What is different |
|---|---|---|
| 1 | Welcome Shift | Three regular guests plus two wave arrivals, wide rings, 90 seconds after the protected job |
| 2 | Lunch Rush | Five arriving cars plus one waiting return in 110 seconds. Choose between the keys and the bell at the start. |
| 3 | Casino Roundabout | Seven arrivals in 150 seconds. Bay 01 has alignment help and a head start of up to 25 seconds. |
| 4 | Cone Alley | Kenney city backdrops, concrete surfacing and wider cone gaps |
| 5 | Opera Red Carpet | **Slippery tarmac**, angled bays flank the carpet |
| 6 | Terminal Run | All 8 kerb-side bays along the terminal edges |
| 7 | Tight Squeeze | All 8 bays, **tiny rings**, slower park speed |
| 8 | VIP Gala | Half the guests are VIPs (double tips), noisy quirk cars |
| 9 | Valet Storm | 60-degree stalls on wet PBR asphalt, with snowy alpine grounds and snow-lined edges |
| 10 | Midnight Finale | Reverse park on a PBR concrete rooftop beneath a lit city skyline |

All eight bays are available on every shift; parking capacity and difficulty come from the venue layout, parking rules, hazards, and timing rather than closed-bay blockers. All the numbers live in `LEVELS` in `config.js` (`guests`, `secs`, `stars`, `callsFrom`, `calls`…); **the star goals are first estimates, so tune them after playtests.**

### The rival duel
- **Score:** every car you park and every car you return is 1 point; the same for the rival. The HUD box **YOU–RIVAL** shows the live score (green ▲ when you lead, red ▼ when you trail, so it does not rely on colour alone).
- **Stars** — Win by 1, 3 or 5 points to earn one, two or three stars.
- **How he plays:** he stands near the start, notices a new job after a short reaction delay, runs to it and, if you have not taken it first, hops in and drives it along a lane route (`routes.js`), pathfinding around shift hazards. Two kinds of job: the 🔑 car at the drop-off, or a 🔔 car a guest wants back. If you reach a car first, he goes looking for another. He never crashes and never fails a guest, so the only way to beat him is speed and combos.
- **Difficulty** rises with the shift (`diff`): his run speed is 3.4 + 0.17×diff (you run at 4.8), driving speed 3.0 + 0.15×diff (you top out at 4.4), and he notices a job after max(0.35, 1.6 − 0.12×diff) seconds (`newRival()` in `rival.js`). In the car he yields to other moving cars and navigates around the shift hazards.
- **Honk (H / horn icon)** freezes a rival who is running within a few metres for about a second.
- New players earn a one-time 10-coin welcome bonus on their first guided park. The rival joins after the guided handoff, with both points saved and two more guests to serve. Skip from Pause for a fresh three-car match. How to play opens a separate practice job. People are solid for cars: you cannot drive through the rival, guests or the doorman.

### How a shift plays
- **You ARE the valet, on foot.** WASD / arrows run around the lot. No ID tags, no strikes, no memory. Pressing play on the title screen jumps straight into your next shift (the Shifts card says "Start here"); **📋 All shifts** opens the level list.
- **Shift intro and boons.** Shift 1 and the tutorial start at once. From shift 2 a short intro card shows what is special about the shift and the star goals, and you pick 1 of 3 **boons** (press 1, 2 or 3). The clock is frozen until you pick. The intro also shows the **mini-goal** (an optional challenge worth +25 XP) and how the rival prioritizes jobs. A doorman stands at the drop-off.
- **Arrivals.** A guest's car pulls up at the gold **DROP-OFF**; a 🔑 floats over it. Run to it, press **E / Space**, drive to the glowing bay and it parks itself (roll in straight and slow). If nobody takes the keys in time (about 24 s, shorter later; the 🔑 blinks) the guest drives off: −$15 and the combo is lost.
- **Departures.** Pickup calls start late (each level has a `callsFrom` time, and at least 2 cars must be in the lot, whoever parked them) and are spaced out. **Safety net:** if nothing is happening and no guest can arrive (the lot is full for 2 s, or a dead spell of 9 s), a guest is called back at once, so a full lot can never freeze a shift. The guest walks to the green **PICK-UP** curb (🔔 over the car, orange bay). Run to the car, reverse out, then enter the PICK-UP ring facing the curb and stop (or press Space). Quick hand-offs (more than 50% patience left) pay more and give double combo points. A guest who gives up costs −$20 and the combo.
- **Closing time.** After the last arrival, remaining cars are called back one by one. When the lot is empty you get a clear bonus and the level completes.
- **Combo.** Each park or hand-off fills the combo meter; perfect parks and quick hand-offs count double (the chime rises with your streak). Every 3 chain points adds ×1 to all tips (up to ×8). The meter drains in about 7 s; a hard crash knocks 30% off it.
- **Special guests (shift 2+):** 🎬 Celebrity (tips ×1.8), 🚙 Vintage car (crashes cost $10), 🗺️ Tourist (+$12), 🐕 Dog guest (+$8, the dog comes along). They speak in a bubble when they arrive.
- **Random events:** 💒 a wedding party (+30% tips for 15 s), 🚙 a VIP convoy (next 3 cars are VIPs).
- **Pickups on the lot** appear later in the shift (not at the start) and last 12 s: ⚡ Nitro, ⏱️ +5 s, 💰 ×2 tips, 🪙 Lucky coin (+$15), ☕ Coffee (run faster). A few bonus tokens also sit around the lot.
- **Honk (H):** a tap of the horn briefly freezes a nearby rival on foot. The sound depends on your equipped horn.
- **Near miss:** squeezing past a cone with a hair to spare gives +$3 and a short slow-motion moment.
- **HUD.** The YOU–RIVAL box shows the duel score.
- **Tutorial.** The first time you open Shifts you get a 4-step guided run (clock frozen) that leads into shift 1. Replay it from the title screen; Skip is in the pause menu.
- **Instant retry / continue:** Space or Enter on the results screen (Next shift after a win, retry after a loss).
- **Boons** (`RUSH_PERKS` in `config.js`) last for one shift only: Head Start, Extra Time, Big Tipper, Slow Burn, Wide Ring, Sneakers, Bumper Guards, Calm Guests, Power Magnet. They are opened by `offerShiftIntro()` from `startRush()`.
- **Playtest log.** Every finished shift is appended to `save.runLog` (last 60: score, stars, time left, crashes, guests lost, combo, boon). In debug builds (`?debug`), **📊 Copy playtest log** copies the runs plus a per-shift summary (how often each star goal was reached) as JSON. Use it to tune `stars` in `LEVELS`.
- **Scene Lab.** Open the game with `?debug` and choose **🧪 Scene lab** to launch any of the 10 shifts without unlocking it. The selected shift uses its real venue, bay arrangement, hazards and parking rules, but has no rival, its timer is frozen, and it does not write scores, stars, XP or run logs. Pause and choose **Choose another scene** to switch layouts.

## Progression and the Locker
Every run earns XP (Memory and Duel runs; stars and first clears pay extra). Player levels unlock cosmetics, which you equip in the **Locker** on the title screen. Duel and Endless shifts also award persistent coins for parked cars, successful hand-offs, stars, clean shifts, perfect parking and a one-time first clear. Spend coins in **Companions** to adopt and equip a low-poly follower that appears beside the Rush valet. Practice, tutorial and Scene Lab runs do not award wallet coins.
- Companion prices: Scout the dog 200, Pip the parrot 700, Miso the cat 700, Ember the fox 1,200 and Orbit the robot 2,200 coins. Purchases and equipped companions are saved with player progress.
- Uniforms (levels 2, 4, 6, 9), **hats** (Top Hat 3, Beret 5, Gold Crown 8), **horns** (Beep Beep 4, Trumpet 6), bay-line themes (3, 5, 7), confetti styles (4, 6, 8) and four extra car paints (3, 5, 7, 9) that start appearing on the lot.
- Progress (including shift stars, wallet balance and companion ownership) lives in one `localStorage` record (`valetSave2`); the old single-value keys are migrated on first launch.

## Classic mode: how a night works
*Classic got a gentler first-pass retune (longer clock, more patient guests, fewer quirk and VIP cars, a bit more breathing room between cars). It is untested: use the same playtest approach as for Shifts.*

- **Shift 1 is a tutorial:** 3 guests, 110 seconds, single-digit IDs, no quirks. Later shifts have 4, 5, 6… guests and 95 seconds. Two-digit IDs arrive from shift 3.
- Three strikes ends the night. A guest who gives up waiting is a strike. One strike is restored after each completed shift.
- **Quirks arrive one per shift:** 🛞 Bad Brakes (shift 2), ⭕ Wide Turn (3), 💧 Leaky Roof (4), 📯 Loud Horn (5). The newest one shows up most. Quirk cars pay extra.
- **VIP guests (⭐, from shift 3):** park within 16 seconds for double tips; they tip more on pickup but are less patient.
- Best night is saved in localStorage.
- Sound: engine playback crossfades six CC0 loop recordings across RPM, with restrained per-car pitch, filter, and shift differences. Horns, bumps, doors, and coins use sampled effects; the procedural score gains layers and tempo with your streak (Classic) or combo and level (Shifts).

### Memory is fair
- After you park, the car's tag stays readable for 2 seconds, then fades. No pickup is called while a tag is still readable.
- The pickup banner shows the guest's car colour, so colour is a real memory aid.
- **Peek:** hover a car for a moment (mouse), or press and hold (touch), to see its tag for 2.5s. It costs $5 (free with Master Key).

### Mistakes are cheaper
- The first wrong car each shift is a free pass (−$10, streak reset). After that it is a strike. Spare Key adds more free passes.
- The shift clock pauses during a pickup; only the guest's own timer runs. Guests wait about 20s at first (down 0.75s per shift, minimum 10s). A strike costs 2 seconds on the clock.
- **Mercy hint:** in the last 3 seconds of a pickup, the requested car's bay lights up.

### Driving helps you
- Snappier steering, quicker coasting stop, a bigger parking ring and speed limit.
- **Park assist:** near your own bay and slow, the car straightens itself and drifts toward the middle.

### Perks, combo and juice
- After each shift, pick 1 of 3 perks (they stack): Long Memory, Wide Ring, Spare Key, Big Tipper, Calm Guests, Extra Hour, Master Key.
- **Parking quality:** tips grow with how centred, straight and gentle you park. A perfect park adds to your combo, with confetti and a chime.
- Combo (streak) boosts all tips by up to +50%. Wrong cars and timeouts reset it.
- **Tip jar:** every $100 of tips fills it and pays a $10 bonus.

## Controls
- WASD / arrow keys: drive and steer (in Shifts: run, when you are on foot). Movement follows the physical key position, so French keyboards get ZQSD (and the hints say so on Chromium); the letter printed on the key works too. The boon picker accepts the digit row and the numpad.
- Touch screens: use the left joystick to run on foot; while driving, hold a steering arrow (or choose Steering Wheel from Pause) and hold **GAS**, **BRAKE**, or the separate **REVERSE** pedal on the right. The horn icon honks; **ENTER**, **PARK** or **RETURN** appears only when entering, parking, or handing over is currently valid. Use the fullscreen button for a wider view; rotate to landscape if the browser cannot lock orientation.
- E / Space / ACTION button: get into a car (Shifts, on foot), park, or hand a car over. In Shifts you also hop in by running up to the 🔑 / 🔔 car, and a gold arrow points the way.
- Space: park when you are in the highlighted bay, lined up and moving slowly
- Click/tap a parked car: return the car requested by the lobby
- P or the ❚❚ button: pause/resume (Escape remains available to exit platform fullscreen; switching tabs also pauses)
- H, or the on-screen horn icon on touch: honk (Shifts, while driving)
- ♫: toggle sound
- Touch: joystick on foot; steering arrows or wheel, gas, brake, reverse, and available-action controls while driving

## Run locally
The game uses ES modules, so serve it over HTTP rather than opening `index.html` as `file://`:

```
python -m http.server 5173
```

Then visit http://127.0.0.1:5173.

Add `?debug` to the URL to expose `window.__valet` (state, `startRush`, `endRush`, `offerShiftIntro`, the save record) for automated tests (`startRush({level: N})`, `showLevelSelect()`, `endRush()`, score/seconds setters).

## Project layout
Flat ES modules; no production bundler or root npm scripts are configured. Serve the repository over HTTP for local play. For a submission archive, include `index.html`, the JavaScript modules it imports, and the referenced `assets/`; exclude `.git/` and `tests/`. The import map in `index.html` resolves the bundled Three.js module.

| File | What it holds |
|---|---|
| `index.html` | markup and styles |
| `game.js` | **entry point**: boot, the main `update()` / render loop (camera, engine audio, music), quality scaling, `?debug` hook |
| `state.js` | shared state: the `G` object (score, mode, running, phase…) plus `rush`, `tutorial`, `perks`, `keys`, `cars`, `slots`, `addTime()` and the late-bound `hooks` |
| `core.js` | renderer, scene, camera, DOM `ui` refs, difficulty and tuning helpers, toast / coach / popScore, confetti |
| `cars.js` | car models, spawning, placement, tags, peek |
| `driving.js` | car physics, collisions, parking assist, exit lane |
| `people.js` | procedural valet and guest figures, walking, hand-off and drop-off rings |
| `fx.js` | particles, rings, car animation |
| `input.js` | keyboard, mouse, touch, sound button |
| `menus.js` | title screen, level select, locker, cards, pause |
| **`classic.js`** | **Classic mode**: arrivals, pickups, strikes, perks, shift end, per-frame `updateClassic()` |
| **`shifts.js`** | **Duel mode**: start and end of a shift, arrivals, calls, hand-offs, closing time, combo, mini-goals, per-frame `updateRush()` |
| `rival.js` | the **rival AI**: job picking, walking, driving, yielding to cars and props |
| `hud.js` | the Duel HUD (`updateRushHUD()`) |
| `results.js` | the end-of-shift results card |
| `routes.js` | pure waypoint helpers for the rival (walking and driving lanes, approach points); unit-tested |
| `shifts-world.js` | Shifts support: venue layouts, hazards, tokens and power-ups, events, honk, near miss, boon picker |
| `config.js` | all tuning constants and static data (`LEVELS`, perks, quirks, specials, cosmetics, layout) |
| `progress.js` | off-platform local save, account-scoped CrazyGames Data save, XP and levels, unlock rules, the playtest log |
| `platform.js` | CrazyGames SDK wrapper: only loads the SDK on CrazyGames (or with `?sdk`), a no-op elsewhere. Gameplay/loading events, game settings and system info, Data module, ad-blocker check, midgame and rewarded ads |
| `keymap.js` | pure key-event naming (layout-independent movement keys) |
| `world.js` | lighting, forecourt, hotel, bays, props and prop colliders |
| `audio.js` | car-specific synthesized engines, sampled rev accents and effects, procedural music |
| `assets/` | bundled Three.js, Kenney venue and car models, and sounds (`assets/sounds/CREDITS.txt`) |
| `assets/covers/` | legacy cover concepts. Current media is in release/A and release/B |

**Shared state rule:** ES imports are read-only, so any value that several modules reassign lives on the `G` object (`G.score += 5`). Objects that are only mutated (`rush`, `keys`…) are exported directly. `shifts-world` no longer imports `shifts`: the two things it needed (`addTime`, the HUD refresh) live in `state.js` (`addTime`, `hooks.rushHud`, which `shifts.js` fills in). `rivalScore()` lives in `state.js` and the HUD in `hud.js`, so `rival`, `hud` and `results` do not need the game loop. Some modules still import each other in a cycle (e.g. `cars` ↔ `classic`, `cars` ↔ `shifts`, `rival` ↔ `shifts`); that is safe because they only reference each other's functions inside function bodies. Don't call another game module's function at module top level (`people.js` builds the pick-up and drop-off rings there, but only from `world.js` helpers, never from the cyclic game modules).

## Technical notes (Stage 3)
- Point lights cut from ~44 to 8 (emissive meshes and glow sprites fake the rest) for weaker GPUs and mobile.
- Cars dispose their cloned materials and tag textures when they leave the lot.
- Click picking raycasts parked cars only; tags and fake shadows never intercept clicks.
- Collisions: cars are two circles (radius 0.7, centred ±0.7 from the middle; matches the ~2.85 × 1.4 body) vs. parked-car boxes and props. `collision.js` holds the constants and `circleVsCollider()`, which every mover (cars, walkers, the player, the rival) shares. Props with `halfX`/`halfZ` (planters) collide as real boxes, not bounding circles. Bollards moved out of the bays.
- Anti-stuck: scripted cars (delivery exit, arrivals, rival) wait for traffic at most ~2–3 s, then creep on, so two cars can never deadlock. Walkers that make no progress for 0.6 s take their best open direction. The rival's A* obstacle clearance is `GRID_CLEAR` (1.05) in `rival.js`.
- Guests can reach the hotel door: guests, dogs and the doorman carry `buildingRoute`, which skips the lot-boundary and prop push-back near the sidewalk strip (`WALK_Z`) so angled bays and planters cannot block the entrance.
- The island shift's median is visual only (no collider): cars may drive over it, which keeps the aisle and exit lane open. Cones use small colliders; the luggage cart/robot is not spawned.
- Exit: cars back out of the bay into a lane and drive off, instead of driving through neighbours.
- Pilot layouts: Shift 3 uses two inward-facing casino rows around a central fountain, with a clear side aisle for departures; Shift 5 uses opposing bay columns around a central opera carpet, and Shift 6 uses parallel airport kerb-side rows. Shift-specific bay centres and headings are in `config.js`.
- Main menu button on the end screen restores the title screen.
- Reduced-motion users get no screen shake, red flash or particles. Pinch-zoom is no longer disabled.
- Quality: constrained touch devices (including known entry GPUs such as Mali-G57) start in Low; other devices start in High. Low keeps texture and output resolution unchanged, disables dynamic shadows while retaining contact-shadow decals, and caps transient effects. A touch device switches from High to Low after 10 seconds below 45 FPS; desktop uses the 30 FPS / 30 second emergency fallback. Low returns to High after 20 seconds at 55 FPS on constrained devices, or 12 seconds at 45 FPS elsewhere.
- Game feel: dust trails (blue with nitro), crash sparks, a squash on crashes and parks, and an expanding ring on parks and hand-offs.

## Week 2 gameplay and replay

- Pick a boost in one tap from Shift 2 onward. The recommended option is first. Lunch Rush recommends faster running and Casino recommends larger rings.
- After a campaign shift, check your personal best, score gap, next venue and companion progress. Open **Shift breakdown** for rewards, highlights and XP.
- **Best of three** starts a fresh exhibition at the same venue. Each round has three arrivals and a 70-second clock. Round one awards one duel point per job. Rounds two and three add a waiting return at the start and double the points for returns and parks respectively. Two wins end the series early. Draws count toward the three rounds. After round three, the most wins takes the series and equal wins produce a draw.
- **Practice** appears after two consecutive non-wins on the same shift. The rival runs and drives more slowly. Neither exhibition mode changes campaign scores, XP, wallet, stars or companion bond. Leaving a series discards the round tally.
- **All shifts** offers the first cleared venue with fewer than three stars as a mastery challenge. Completing the ten authored venues unlocks the Endless shortcut.
- Run `node --import ./tests/sim/register.mjs tests/sim/replay.mjs` for the gameplay and save checks, and `node tests/week2-browser.mjs` for Chrome results navigation. The browser test injects scores to cover every result quickly.

## Week 4 packaging

Run `python tools/package.py` to create the ZIP and print the fresh extracted QA directory. Run `node tests/release-browser.mjs "<QA directory>"` with playwright-core and Chrome. The production build disables debug tools. See release/RELAUNCH.md for QA results and remaining live gates.

Run `node tools/covers.mjs` for staged in-engine covers. For new footage run `node tests/capture-preview.mjs landscape portrait` twice, once without RACE and once with RACE=1. Set FFMPEG to an encoder path if needed and run `python tools/encode.py`. Review frame cuts and the recorded results after gameplay changes.

## Week 3 daily challenge and progression

- The campaign remains available at all times. Continue opens the first unfinished venue or the next Endless shift. All shifts and the result breakdown show the best job margin separately from the best score.
- Scout costs 200 coins. Two clean first clears with four and six jobs and one star each cover the price with the welcome reward. Partial shifts, higher stars and purchases change the timing.
- The hotel daily lasts up to 90 seconds. Reach the displayed job target and finish ahead of the rival. Every park and return counts once. The first win awards 25 coins. Replays can improve personal records. Missed days have no penalty.
- The device's UTC date chooses a hotel layout, five assignments, models, paints and target in `daily.js`. A run belongs to its starting date even across midnight. Player decisions affect the rival and timing. No campaign stars, XP, pet bonuses or random power-ups apply.
- With DAILY=1, `node --import ./tests/sim/register.mjs tests/sim/run.mjs` runs eight dates with idle, slow, quick and replay bots under the real timer. Bots reposition actors and cars. Use human tests to judge driving difficulty.
- Run `node tests/daily-browser.mjs` with Chrome and playwright-core for desktop and touch UI, rollover, persistence, Scout and mocked account switches. Scores are set at the results boundary. Check actual cloud sync separately with two signed-in devices.
- Local diagnostics include the UTC day and daily start, finish, reward, campaign resume and adoption events. They do not measure population retention. Compare eligible new players who return the next day across randomized release groups. Use first park, first win, adoption and device as diagnostic segments.

## Playtest diagnostics

### Rival routes and job choices

- When several jobs are available on foot, press **F** or tap the gold objective to change the guided route. Walk to any job to claim it. The minimap marks the rival and their target in blue, keys in gold and bells in mint. On the overview, follow the ground arrow.
- Shifts 5, 6 and 9 open with two returns. The first new arrival starts after five seconds. Rival priorities change by venue and never depend on your score. Both valets use the same automatic entry distance and hold time. Manual entry remains available to the player.
- A stalled rival drive can clear the lane without earning a point. Results follow the last job after a 1.25-second closing beat. Campaign scoring stays at one point per job.
- Run `node tests/duel-browser.mjs` to drive the first park and return using keyboard and emulated multi-touch. Set LONG_DUEL=1 for an extended keyboard observation of an unattended rival. The test uses game state to time inputs.

### Camera and vehicle lamps

Arcade is the only camera. It keeps the street grid fixed and follows the player sideways on narrow screens.

The five vehicle models share a colormap layout. `car-visuals.js` uses the original front and rear lens regions for emission. Replacement models with a different atlas will need their own UV mapping. Run `node tests/camera-browser.mjs` with Chrome and playwright-core to check lamp pixels, braking, turning, reversing, Arcade-only framing, portrait navigation and reduced motion.

### Local events

Use **Copy playtest log** on the title screen with `?debug` to export the last 300 diagnostic events together with the existing run summary. The regular first-visit title hides secondary choices. The debug title keeps the tools accessible. Events are kept in memory and in browser storage under `valetDiagnostics1` when available. They are separate from the account save. No analytics endpoint is configured.

Each event includes a page-session key, sequence, build, device class, attempt, milliseconds since navigation and active milliseconds. The first control input is measured per attempt. Use the events to compare boot, vehicle readiness, controls, first input, park, handoff, rival jobs, results and retries. Active milestones at 60, 120, 300 and 600 seconds exclude paused, hidden and boon-selection time. The numbers are internal playtest measures. Only the portal can count visitors who never start the game.

## Tests
- `node --import ./tests/sim/register.mjs tests/sim/opening.mjs` covers a keyboard-driven park and return, 20 restarts, welcome bonus, assistance, practice and milestones.
- `node tests/week1-browser.mjs` requires Chrome and playwright-core available to Node. It starts a loopback server with a temporary browser profile. Set SNAPS to an existing folder to save title and parking screenshots. The test injects asset failures, uses a mock SDK, and exercises desktop and touch controls. Positioning is scripted to isolate button behavior.
- `node --import ./tests/sim/register.mjs tests/sim/run.mjs` simulates three play styles on each of the ten shifts. It extends the clock to detect deadlocks.

`node tests/smoke.mjs` checks the data and save logic without a browser: level definitions, unlock chain, XP curve, duel star thresholds, account-scoped save selection, engine gear changes and rival routes. `smoke.mjs` at the repository root is the implementation; the test path is its compatibility entry point.

`node tests/audio.mjs` verifies that both upshifts produce a strong engine-pitch reset, a gear-following harmonic, a short descending shift cue, and an output dip, using a mocked Web Audio context.

`node tests/platform.mjs` checks CrazyGames loading events, settings updates, system information, disabled-ad fallback, account-authoritative saves, and guest-only legacy migration with a mocked SDK.

`node --import ./tests/sim/register.mjs tests/rival-drive.mjs` checks gradual turns, reversing, heading wraparound and route planning around an obstacle.

`node --import ./tests/sim/register.mjs tests/sim/car-colors.mjs` checks that generated cars use a varied, balanced mix of unlocked paints.

`node --import ./tests/sim/register.mjs tests/sim/pickup-guest-facing.mjs` checks that pickup guests face the hand-off ring while waving across the venue levels.

`tests/sim` is a headless liveness test: it runs the real Shifts logic (arrivals, calls, the rival, closing time) on stand-in graphics, for every shift, with an idle player, a player who parks one car and leaves, a slow player and a fast bot, and fails if a shift stops making progress or the bay/car bookkeeping goes wrong. Install its declared test dependency and run it after changing shift logic:
```
cd tests/sim && npm install
node --import ./register.mjs run.mjs                   # every shift, every player type, once
REPEAT=7:onepark:25 node --import ./register.mjs run.mjs   # shift 7, 25 random runs (level:player:count)
```
It cannot test driving feel, collisions, player-input feel or visuals.

## Known gaps
- The rival's speeds, reaction times and duel star margins still need tuning from human playtests. Use the debug playtest log to compare player and rival wins across shifts. The old tip-based `stars` in `LEVELS` are unused for Duel.
- Collision/entry pass: stuck states from over-strict colliders and guests unable to enter the hotel were fixed; still needs hands-on playtesting on every shift layout (angled bays, islands, Casino roundabout, Airport rows).
- Fixed in this round: a full lot froze every shift if you had parked fewer than 2 cars yourself (the call timer only counted your own parks, and the rival now parks too).
- Rival routes are deterministic; the headless simulation does not measure whether the opponent feels fair or fun.
- Classic retune is untested.
- Rival steering has a focused heading-alignment regression test; driving feel across all layouts, collision edge cases and visuals still need hands-on testing.
- See release/RELAUNCH.md for listing materials and pending portal and device checks.
- Fredoka and Nunito are bundled as WOFF2 files under `assets/fonts/`; their SIL Open Font Licenses are included beside them.

## Included game assets
- Five vehicle models from Kenney's Car Kit, CC0 1.0 (`assets/vehicles/Kenney-Car-Kit-License.txt`).
- Kenney City Kit (Commercial) models for venue backdrops, CC0 1.0.
- [AmbientCG Concrete 034](https://ambientcg.com/view?id=Concrete034) PBR maps for the Midnight Finale rooftop, CC0 1.0 (`assets/ambientcg-finale/`).
- [AmbientCG Net 004 A](https://ambientcg.com/a/Net004A) opacity map for Cone Alley's green construction safety net, CC0 1.0 (`assets/ambientcg-net/Net004A_Opacity.png`).
- Three.js r187 and GLTF loader utilities, MIT (`assets/three/LICENSE`).
- [Font Awesome Free Bullhorn](https://github.com/FortAwesome/Font-Awesome/blob/6.x/svgs/solid/bullhorn.svg), by Fonticons, Inc., CC BY 4.0 (`assets/ui/bullhorn.svg`).
- Original vector steering wheel in assets/ui/valet-wheel.svg.
- Sound effects: CC0 (Kenney, plus Freesound originals via OpenTTD OpenSFX); sources in `assets/sounds/CREDITS.txt`.
- All game assets, including the Fredoka and Nunito UI fonts, are bundled locally. System fonts (Trebuchet MS / Segoe UI / system-ui) remain as fallbacks.

## CrazyGames note
This build targets the Basic Launch workflow. `platform.js` loads the CrazyGames SDK on the platform (or with `?sdk` for testing), reports loading and gameplay events, applies the platform audio-mute setting, reads device information, and handles ads and the Data module. Without the SDK it uses localStorage. On CrazyGames, the Data Module is authoritative; a legacy local save is imported only for a guest with no platform save. Before submitting, test the actual archive in the CrazyGames QA tool, on a low-end Chromebook and on a real phone. For the mobile app, keep fixed UI inside the SDK-provided safe-area insets.

## CrazyGames integration
- **Ads:** only through the SDK. A midgame ad plays at most every second restart, at the results screen (Next / Replay), never during play or on menu navigation; the SDK also caps it at one per three minutes. If the ad errors, the game simply continues.
- **Rewarded video:** an optional "Watch a video · bonus XP" button on the results card gives that shift's XP a second time. It is granted only when the ad finished (never on an error), it can be used once per result and at most once a minute. If the SDK reports ads disabled or an ad blocker, later offers are hidden and the results explain why. Watching it skips the midgame ad on the next restart, so two ads never run back to back. Nothing in the game requires it.
- **Saves:** off-platform, progress is stored in localStorage. On CrazyGames, progress is stored in the account-scoped Data Module. A pre-existing browser save is migrated only for an unauthenticated guest with no Data Module save, preventing progress from another account on a shared device from being uploaded. Data Module read/write failures are reported in the console.
- **Results keys:** Space / Enter work the instant the results card appears. Keys still held down when the shift ends are ignored until released, so a player mashing Space cannot skip the card by accident.
- **Testing the SDK paths:** open the game with `?sdk` (and `?debug`). `tests/platform.mjs` covers mocked SDK settings, ads, loading, and save isolation; tests/release-browser.mjs covers duplicate rewarded callbacks with a mock SDK.

## First race and rematches

After the guided handoff, the arrow previews drop-off until the car becomes available. A gentle first-crossing assist corrects a nearly horizontal left run for differences in the handoff position. Steering up or down overrides it. The preview gives no ownership and leaves Benny's speed unchanged. A campaign loss offers a named rematch. The job margin decides the duel and the previous score remains a separate target. Set FOLLOW_PREVIEW=1 when running tests/duel-browser.mjs to race for the Comet with keyboard and touch.

## Panic Waves in week 4.3

Campaign shifts get a three-second warning, faster arrivals, staggered return calls and double tips. The route brief shows the countdown, remaining jobs and reward above the current destination. Score and combo stay visible. Complete the displayed target to earn 50 additional points once per wave. Only actual jobs count toward the duel. Existing guests keep their timers and places when the wave ends. New dispatches ease off for six seconds.

| Shifts | Maximum waves | Seconds per wave | Bonus goal | Concurrent calls |
| --- | ---: | ---: | ---: | ---: |
| 1–3 | 1 | 12 | 1 | 2 |
| 4–7 | 2 | 14 | 2 | 2 |
| 8 onward | 3 | 16 | 2 | 3 |

The first shift adds two guests and shifts 2–3 add one. Longer shifts draw on the existing queue. Later waves require open arrivals and enough time before the final sprint. Practice, series, daily runs, scene previews, the guided opening and the reverse lesson stay separate. The local playtest log records wave_warning, wave_start, wave_cleared and wave_end. Check clear rates and exits after each burst before changing difficulty.

## Campaign additions in week 4.2

Benny, Rocky, Sofia, Max and Ace rotate every five shifts. Rocky prefers incoming keys, Sofia prioritizes return calls, Max runs faster and Ace drives faster. Banter responds to contested jobs and tricks.

The second arrival and every fifth arrival after it have a special vehicle. Park or return one to add it to Crazy Garage. The first specials in shifts 1–7 are the Comet GT, Sunday Scoop ice-cream truck, Bumble Tractor, Moon Phantom, Crown Limousine, Engine 06 fire engine and Trail Boss pickup. Previously saved IDs still count. Discoveries are cosmetic records. The handling or scoring effect applies whenever that car appears.

Three consecutive collision-free jobs earn a single choice on foot. Q whistles at a running rival, X places a banana for up to 14 seconds and B grants six seconds of faster running. Touch players tap the choice. Charges do not stack. The guided opening can contribute clean jobs, but tricks are unavailable until the guide ends.

Collect moving bags for 15 each and earn double tips during a short blackout. Wedding and VIP events rotate into longer shifts. These bonus points do not increase the duel job count. When the last 20 seconds start with a gap of two jobs or less, the scoreboard and music change. A nonzero tie at closing or timeout starts a single-car race capped at 35 seconds. If neither parks, the draw stands. Practice, exhibition series and scored dailies exclude these additions.

The special GLBs are loaded per shift. The limousine has a 4.2-unit body compared with the 2.85-unit sedan. Rebuild its extended cabin and separated wheel positions with `node tools/build-limo.mjs`. Source details are in `assets/vehicles/Special-Fleet-Credits.txt`.

Run `node tests/fleet-browser.mjs`, `node --import ./tests/sim/register.mjs tests/sim/club.mjs` and `node tests/club-browser.mjs` with the same dependencies as the other simulations and browser tests. The opening simulation checks a real Comet GT pickup and the first earned charge. Browser tests use scripted charges and scores to exercise UI states.
