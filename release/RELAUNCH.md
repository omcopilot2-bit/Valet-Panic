# Valet Panic · Week 4.3 release candidate

**Status** — Ready for private portal QA. Nothing has been submitted. There is no evidence yet of a retention lift or a Full Launch decision.

## Upload inventory

Use only `Valet-Panic.zip` as the game. It contains 114 files, 11,433,184 bytes compressed and 17,852,628 bytes extracted. The entry point is index.html at the root. Match the archive to build.json before uploading.

Start with folder A for the clear two-valet competition. Folder B emphasizes precision parking. Each has landscape.jpg (1920 × 1080), square.jpg (800 × 800), portrait.jpg (800 × 1200) and silent 17.08-second H.264 landscape and portrait previews (1920 × 1080 and 1080 × 1620). Keep each set together. Cover scenes are staged with in-game models. Video cuts from a contested pickup to the guided first job at normal speed. Both sets use the same footage with the matching cover as the first frame.

Use the [cover guide](https://docs.crazygames.com/requirements/game-covers/) and [technical requirements](https://docs.crazygames.com/requirements/technical/) for final portal validation. Check the original decision email for an invitation. The [FAQ](https://docs.crazygames.com/faq/) limits restarts to the original seven-day window and describes a new submission after substantial rework. Confirm your available route in the portal. Attach earlier footage if available and report only measured cohort results.

## Listing copy

**Valet Panic**

Race a rival valet to the keys, squeeze into a bay and return the car before they do.

Every park and return earns one point. Watch for the next arrival or answer a guest’s bell while your rival is busy. Win shifts across ten venues, adopt companions, and try a fresh 90-second hotel challenge each day.

**Controls** — Move and drive with WASD or arrow keys. Walk up to a car to get in. Slow down and line up in the glowing bay. Return the car to the green pickup ring. On touchscreens, drag the stick to run, then steer and use the pedals to drive. The pause menu offers another steering layout.

## Changes since the first launch

- Guided first park and handoff with a welcome reward. The first job counts toward the duel.
- Job choices, reverse parking, boost recommendations, slower practice rival, best-of-three, score retries, mastery and Endless shifts.
- Wide Arcade by default and optional Steady camera, vehicle lamp feedback, only the current destination ring while driving and aligned airport curbs.
- Resume campaign progress, see personal margins, adopt Scout for 200 coins, gain bond, and replay a rotating daily for a once-per-day reward.
- Smaller distribution containing only runtime modules, selected assets and credits. Query debug tools disabled. Original vector steering wheel. Local diagnostics record venue, guide status and active frame-time samples. No new external telemetry.

- Rival runners now search for another reachable boarding position when blocked by traffic.

## Validation record

- Rendered all seven special models and verified dimensions in Chrome. Simulation checked the stretch limousine nose and tail, a powered final approach and reverse in a cleared Opera bay, and a scripted pickup handoff.
- Checked campaign rivals, seven garage saves, three clean-job tricks, duck and bag bonuses, blackout lighting reset and both tiebreak winners in simulation.
- Verified Panic Waves across ten venues and repeated the two Cone Alley traffic scenarios 12 times each. Chrome tests checked warning, bonus, pause, cooldown, results and daily reset on desktop and emulated touch.
- Checked Arcade bay centers across 10 venues on 11 landscape viewports, plus portrait framing on two sizes.
- Verified two-finger banana drops while walking in portrait and landscape, fullscreen rotation, tap fallback and manual exit with Chrome mobile emulation.
- Checked touch and keyboard trick activation, close scores, sudden death, garage navigation and reload in Chrome with scripted game states.
- Passed nine blocked-runner tests with parked cars at three angles and frame rates.
- Passed 27 smoke checks, 40 campaign liveness simulations and 32 timed daily simulations. Campaign simulations extend the timer. Bots shortcut movement. These runs check logic and stalls, not player success.
- Passed desktop and touch-emulated Chrome tests covering opening, actual keyboard and multi-touch driving, campaign progression, retry, daily rollover, adoption, mock account switching, targeting in all ten venues, cameras, asset fallbacks and context-loss handling.
- Tested the extracted ZIP in Chrome with software WebGL. Desktop used a mock SDK, touch used local storage. Initial resource bodies through first keys were 4,589,938 and 4,229,694 bytes respectively. These exclude portal overhead and do not predict real network timings. 100 desktop and 101 touch paths checked including 25 GLBs. Checked debug suppression, all venue loads, reload, and one bonus XP grant despite duplicate mock completion. Tests use scripted state for results.
- Both preview pairs decoded successfully. Inspect the portal transcodes before submission.

## Remaining gates

1. Run the ZIP in the private portal preview. Test a real Android phone, iPhone and desktop browser. Check first load, mute, tab switch, pause, rotation, graphics recovery, ad unavailable and completed, cloud login, logout and second-device resume. Check account changes between shifts because switching accounts reloads the game. Daily rollover uses device UTC.
2. Observe 12–16 first-time players split across touch and keyboard without coaching. Note first hesitation, first park, first return, voluntary replay, early exits and crashes. Test the airport at least once. Recheck blockers with fresh players.
3. Enter matched platform counts in Scorecard.html. Save reports via Print. The original 3m 47s average playtime, 32.42% one-minute conversion, 3.99% ten-minute reach and 1.08% D1 need a fresh comparison. D7 was immature. Allow eight days after the final cohort for D7. Do not infer population retention from the local diagnostic log.
4. Internal recovery goals are 80% from start to one minute, 25% from one to ten minutes, six minutes average playtime and 5% mature D1. Prefer ten minutes and 10% D1 before spending another launch opportunity. Treat small samples as directional. Hold the build and cover constant during evaluation. Compare covers with a randomized test when available, otherwise match device, placement and time windows. Reject a CTR gain if qualified visits per impression fall.
5. Check errors immediately after launch, review eligible D1 at 48 hours and review playtime, conversion, retention and CTR at day seven. Review feedback by theme. Avoid rating incentives.
