# Valet Panic • Phase 8 release decision

**8.7/10 for assessed design. Go to portal preview and private testing. Hold public resubmission until the opening, replay and real phone performance have independent evidence.** The game now has a clear contest, a quick first reward and distinct reasons to replay. The biggest unknowns sit before loading, after the guide and at the decision to come back tomorrow.

## Evidence and limits

I applied the ENGAGEMENT-REVIEW.md rubric and compared the 2.2, 2.3 and 4.3 scorecards with the four original dashboard screenshots and RELAUNCH.md. I already knew the route. These are scripted Chrome observations and a design critique. No blind playtest, live traffic, production crash distribution, physical handset run, portal listing assets or new D1/D7 cohorts were supplied.

The Phase 8 ZIP passed integrity verification. Its game.js and analytics.js differ from the development source due to packaging. Timings for the opening came from clean local debug contexts using ordinary keys or touch gestures timed from game state, with the game's normal assists. The network tests used the extracted package. Prior Phase 8 package tests covered 35 viewport/outcome combinations with staged scores, reward callback deduplication, and WebGL suspension and restart. A simulated win proves a button works. It cannot establish that a player wanted the next shift.

## Same weighted rubric

| Measure | Weight | /10 | Evidence and counterexample |
|---|---:|---:|---|
| First frame and speed | 10 | 9 | A key, rival and a single gold Play action tell one story. Slow downloads still delay agency. |
| First success | 15 | 9 | Both scripts park and return the same guest's car. A novice may struggle switching from walking to steering. |
| Precision and recovery | 15 | 8 | Bay number, direction marker, assistance and brake/reverse give control. Recovery from a wide miss and reverse parking with a long vehicle need player observation. |
| First-minute pacing | 10 | 8.5 | The race starts quickly. Inactivity can still advance the match and register a minute. |
| Rival and variety | 15 | 9 | Following the early cue now wins on both inputs. The margin for hesitation and ten-minute appeal remain uncertain. |
| Readability and comfort | 10 | 8.5 | Stable framing, gold goal and portrait map. Portrait players must map an offscreen destination while reading a dense HUD. |
| Voluntary replay design | 10 | 9 | Preview, rematch target, practice and series each change the next action. Secondary choices still compete for attention. |
| Lasting motivation | 10 | N/A | Daily challenge, garage, companion and save systems work in tests. No measured voluntary return. |
| Control and honest rewards | 5 | 8.5 | Pause, sound, reduced motion and optional reward path. Real browser interruptions and assistive use remain unverified. |

782.5 ÷ 90 = 8.69. Coverage 90% by weight. Previous provisional design scores were 7.3, 8.0 and 8.2. These are subjective judgments. The original 8.1 was a player rating on a different scale of evidence.

## First-minute audit

| Milestone | Keyboard 1280×720 | Emulated touch 390×844 |
|---|---:|---:|
| Controls ready from local navigation | 1.05s | 0.32s |
| First movement, active clock | 0.82s | 0.39s |
| Enter car | 1.51s | 1.10s |
| Park | 3.77s | 3.45s |
| Return | 12.22s | 12.00s |
| Guide complete | 13.42s | 13.20s |
| Rival job when waiting | 19.48s | 19.20s |
| Claim contested car following cue, separate runs | 17.13s | 16.78s |

Touch toggled sound. Each opening covered about 19 active seconds. The longer keyboard observation stopped moving after the guide. It deliberately tested passivity. The project recovery suite also passed missing assets, storage denial, steering changes, skip, SDK readiness, resume and context loss. Rival steering and mobile brake/reverse simulations passed with the project's simulation loader.

| Active time | Intended question and action | Exit risk |
|---|---|---|
| 3s | Where do I steer? Follow the gold ring and bay number. | Player is still learning the new controls. |
| 10s | Why go back? Follow the bell and return the same car. | A novice may think the first park ended the job. |
| 13–20s | Can I beat Benny? Move left before the next car is claimed. | An offscreen job demands fast interpretation. |
| 30s | Which job now? Without input the lead narrowed to 2–1 and keys and a bell were available. | Multiple clocks can hide the easiest recovery. |
| 60s | Can I catch up? An inactive player trailed 2–3. | The local active_60s milestone fired despite no new action. Pair it with a voluntary post-guide job. |
| 2–10m | Will another shift change my strategy? | The strongest venue mechanics arrive only if the player continues. No unassisted ten-minute observation. |

Shift score tracks performance and personal records. The duel counts jobs, with special scoring in series. Winning margin determines stars. Coins fund purchases. A player who can score 275 points yet lose 1–2 needs to understand why.

## Game-wide design marks

| Area | /10 | Remaining question |
|---|---:|---|
| Identity, logo and hotel entrance | 9.3 | Does the portal cover communicate the same race? |
| Cars and special vehicles | 9 | Does a long car feel demanding yet fair? |
| Characters and rival identity | 8.7 | Can players locate themselves immediately in a crowd? |
| Lighting and environments | 9 | Check dim phone screens and glare. |
| Arcade camera and objective markers | 8.6 | Offscreen travel in portrait. |
| Mobile controls | 8.3 | Thumb reach, switching controls, accidental presses. |
| HUD and feedback | 8.5 | Distinguish shift points from duel jobs. |
| Sound feedback design | 8 | Mute works in the opening. Mix quality on phone speakers remains unaudited. |
| Panic waves, tricks and competition | 8.8 | Is the player making choices or reading timers? |
| Results, transitions and rewards | 9.1 | Primary actions fit. Secondary details require scrolling on short screens. |
| Progression systems | 8.5 | Multiple goals exist. Their effect on return is unknown. |
| Reliability and recovery design | 8.4 | Browser recovery passed. Rare crash rates require real volume. |
| Loading efficiency | 7 | Uncompressed local network test shows a weak slow-link case. |
| Measurement readiness | 5.5 | 300 local events, stale week4.3 build label, no aggregate experiment reporting. |

Venue marks below assess design and expected readability using authored rules and prior art checks. They do not claim ten fresh full clears.

| Shift | /10 | Distinct choice and risk |
|---|---:|---|
| Welcome Shift | 9.1 | Immediately race for keys. Test whether players understand the head start. |
| Lunch Rush | 9 | Keys versus bell is the first strategic choice. Avoid simultaneous instructions. |
| Casino Roundabout | 8.4 | Reverse adds skill. Watch for the first major difficulty spike. |
| Cone Alley | 8.5 | Median changes routing. Check catches on corners. |
| Opera Red Carpet | 8.7 | Two calls reward prioritization. Make urgency easy to compare. |
| Terminal Run | 8.6 | Curb lanes change pickup. Check edge visibility on phones. |
| Tight Squeeze | 8.1 | Precision rewards mastery. Highest concern for touch frustration. |
| VIP Gala | 8.5 | Double score changes priorities. Points and duel victory can conflict. |
| Valet Storm | 8.3 | Slick turns, angles and bells combine. Is a missed park diagnosable? |
| Midnight Finale | 9 | Strong culmination. Reverse and a long shift raise the cost of a late loss. |

## All 14 original charts

The historical dashboard covers eight displayed date labels across the reported seven-day launch. Compare matched days, devices and traffic sources. Goals are internal and independent of official moving benchmarks.

| Chart | Original reading | Decision for next cohort |
|---|---|---|
| Plays | 1,022, bottom fifth | 1.075 per reported player. Aim above 1.15 at matched age. |
| Players | 951, bottom fifth | Separate new and returning users. Normalize acquisition by exposure. |
| Impressions | 71K, bottom fifth | Gamepage dominates. Compare placement mix before judging a cover. |
| CTR | 3.2%, mid-range | Test 4%+ at matched mix. The title appears after the click. |
| Average playtime | 3m47s, bottom fifth | 6m recovery, 10m stretch. Inspect median and active jobs too. |
| Gameplay conversion | 32.42% of visits reach 1m | 50% recovery. At 80% starter retention this needs 62.5% of visits to start. |
| Gameplay funnel | 3.99% of visits reach 10m | 10% recovery. Target at least 25% of minute-one survivors. |
| Returning users | 2.31%, bottom fifth | Compare like-aged windows. 11% is a stretch toward the old lower line. |
| D1 | 1.08%, bottom fifth | 5% recovery, 10% stretch with mature cohorts. |
| D7 | 0.00%, immature | Wait at least eight days after the relevant cohort and report eligibility. |
| Rating | 8.1 from 16 votes | Small and self-selected. Reassess after 50+ votes with comments. |
| Average load | 4.3s | Mean ≤4s, p90 ≤8s on comparable traffic. |
| Load crashes | 0.59%, last day about 3.2% | Aim below 0.3%. Segment by device, browser and version. |
| Gameplay crashes | 0.25%, last day about 0.8% | Aim below 0.2%. Check shared spike dates without assuming a common cause. |

| Stage | Count | Of visits | Of previous stage | Lost since previous |
|---|---:|---:|---:|---:|
| Visit | 2,230 | 100% | — | — |
| Loading | 1,078 | 48.34% | 48.34% | 1,152 |
| Playing | 1,030 | 46.19% | 95.55% | 48 |
| 1m | 723 | 32.42% | 70.19% | 307 |
| 10m | 89 | 3.99% | 12.31% | 634 |
| 30m | 9 | 0.40% | 10.11% | 80 |
| 60m | 1 | 0.04% | 11.11% | 8 |

Use the dashboard's funnel percentages where shown. Its totals and funnel use different bases. If the old start rate holds, even perfect starter retention caps visit-to-minute conversion at 46.19%. At 80% it reaches only 36.95%. At 80% and 25% through the next stage, about 206 visitors reach 10m versus 89 before. That is scenario arithmetic only. The page-to-load gap is upstream of confirmed loading. Verify the portal journey and definitions before attributing it to a game asset or button.

## Performance and three launch priorities

1. **Check the portal journey.** Use CrazyGames Preview in a fresh session. Compare the cover and first screen against the actual race. Try a real gameplay cover showing a red valet and blue rival converging on one key. Keep the message “Grab the keys. Beat your rival.” Measure matched CTR and visits reaching load/start separately. Revert a cover that wins clicks but loses qualified starts.
2. **Measure the cold path.** Clean emulated mobile 780×360, 80ms latency, one local uncompressed sample per speed. At 10 Mbps Play enabled at 4.50s and a car was waiting at 5.57s from navigation. At 4 Mbps the times were 9.58s and 9.90s. About 4.30 MB in recorded resources before Play, of which two Three.js files were 2.13 MB. Verify CDN compression first. If slow, test a smaller production bundle and defer nonessential car models in the preload path. Preserve the first playable model and reverse if missing meshes or first-frame stalls increase. These samples cannot establish the live 4.3s average changed.
3. **Validate voluntary continuation.** Before new features, label the build accurately in analytics.js, record player consent and observe 12–16 new players across physical phones and keyboard. Log a post-guide claim, completed job on run two, voluntary stop and next-day return. The local rolling buffer can overwrite early events. Use separate session records with permission. Keep dashboard outcomes separate.

## Controlled experiments after baseline

Run one change at a time, stable assignment per eligible player, same build and comparable devices and sources. The following are proposed thresholds. Report eligible counts, 95% intervals and unknown exits. Stop on reproducible crashes, save damage or discomfort. Treat tiny samples as directional.

| Test | Friction, mechanism and implementation | Primary prediction and rollback |
|---|---|---|
| Opening strip | Goal proximity may make four actions feel manageable. Compare the current step count with just the action in hud.js. “2/4 · Drive to bay 06.” Remove the counter in the control. It might add reading time. | Seek +5 percentage points first park per starter. Revert on a drop in handoff per park or slower successful parks. |
| Approach feedback | Competence depends on knowing what to correct. Compare the current contextual cue with it removed at the same approach distance in the parking/HUD flow. “Hold still to line up.” Preserve identical physics. Overhelp can teach waiting. | Seek 10% fewer repeat attempts per eligible approach. Revert if misses increase or the next unassisted park slows. |
| Rematch | Self-comparison might earn a second attempt. Compare results.js previous-score target against a plain retry. “Retry · beat 165 pts.” Keep the rival tally visible. Remove the secondary series explanation from the main view only in a later separate test if clutter persists. | Seek +5 points in same-shift retries completing a job per eligible result. Revert if next-shift starts fall by 5 points, pressure increases or players confuse points with wins. |

Track the rival claim rate, 60s per starter, 600s per 60s, failed parks, late-stage participation and final scores. A score crossing can be erased by penalties. The previous plan estimated roughly 300 independent starters per arm for a 70% to 80% change. Smaller differences generally require larger samples.

## Decision and five-minute human check

The strongest argument for immediate submission is that the game has changed substantially and the early race can now be won on both inputs. The stronger reason to wait is that we have no proof of voluntary continuation through the largest in-game loss, minute one to ten.

- 0–1m. Start fresh without coaching. Observe first park, return and independent move toward the contested car.
- 1–3m. Watch a missed call or parking mistake. Ask what decides the winner only after the shift.
- 3–5m. Let them choose Next, Rematch or stopping. Record actual choice and whether another job is completed. Ask where they would have stopped and what they would change.
- Let willing players continue unaided. Observe ten minutes separately and measure a voluntary next-day visit without a reminder.

Move toward submission with no reproducible blockers, clean saves and a working portal preview. Internal recovery signals are ≥80% of starters reaching 1m, ≥25% of those reaching 10m, ≥6m average playtime and ≥5% mature D1. A handful of friends cannot validate a 5% rate. Inspect eligible counts and uncertainty before committing.

CrazyGames compares playtime, retention, gameplay conversion and CTR against other games. Follow any specific invitation in the decision email. The first-seven-day restart window has closed for an ended test. A materially improved game can be submitted again as a new submission under the [official FAQ](https://docs.crazygames.com/faq/). See also the [launch process](https://docs.crazygames.com/). No submission was made.
