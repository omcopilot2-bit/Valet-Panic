# Valet Panic · Week 4.3 engagement review

**8.2/10 provisional design score · Iterate before public relaunch.** The best hook is the moment the player finishes the guest's return, leads 2–0 and has to defend that lead. The first race can reward moving before the game shows a destination, and the first wave can distract from the reason that race matters. Keep the wave, make that decision visible earlier and validate a voluntary second shift with new players.

## Evidence and limits

Applied ENGAGEMENT-REVIEW.md and the same weights used in ENGAGEMENT-SCORECARD.md and ENGAGEMENT-REVIEW-2.3.md. This was an informed review of the local 4.3 build, with automated Chrome input and code inspection. I knew the route. No blind human sessions, physical handset comparison, live portal traffic, A/B results, measured input latency or fresh retention cohorts were available.

The opening used separate fresh browser contexts, keyboard at 1280×720 and emulated touch at 390×844. The touch script toggled sound. A separate 780×360 touch run started muted, attempted to intercept the next car, then stopped moving after losing it. The opening scripts time keys and joystick movements from game state with the normal beginner assistance. They do not teleport the car or inject points. Each standard script ran through the first rival decision, about 19 active seconds. A separate keyboard run observed the first minute with no input after the guide. The muted interception observation ran about 39 active seconds. Longer progression, garage, daily, loss and recovery checks used scripted states or simulations. There was no continuous ten-minute human playthrough. The title screenshot used a debug-enabled session.

| Milestone | Keyboard 2.3 | Keyboard 4.3 | Touch 2.3 | Touch 4.3 |
| --- | ---: | ---: | ---: | ---: |
| Controls ready from navigation | 1.07 s | 1.12 s | 0.24 s | 0.25 s |
| First input | 0.59 s | 0.63 s | 0.20 s | 0.23 s |
| First entry | 1.28 s | 1.31 s | 0.89 s | 0.92 s |
| First park | 3.55 s | 3.57 s | 3.28 s | 3.26 s |
| First return | 11.99 s | 12.02 s | 11.82 s | 11.78 s |
| Rival joins | 13.19 s | 13.22 s | 13.02 s | 12.98 s |
| Rival chooses a job | 19.22 s | 19.25 s | 19.02 s | 18.98 s |

Rows after controls ready use active seconds from the start of play. These are individual local runs. Subsecond differences give no basis for a speed claim.

## Scorecard

| Criterion | Weight | 2.3 | 4.3 | Evidence and counterexample |
| --- | ---: | ---: | ---: | --- |
| First frame and speed | 10 | 8 | 8 | The coral Play button stands out. On the short landscape title screen the adoption and daily pitches appear before the main duel is explained. |
| First success | 15 | 8 | 8 | Both input paths completed the same guest's two jobs. The script knew to return to the same car. |
| Precision and recovery | 15 | 8 | 8 | In a forced crooked stop, “Hold still to line up” led to parking in 0.87 s. Far outside the ring the close-range cue disappears. |
| First-minute pacing | 10 | 8 | 8 | The first wave puts a decision inside the first minute. A player waiting for the keys can already be too late. |
| Rival and variety | 15 | 8 | 9 | Competing jobs, reverse bays, special handling, waves and changing series rules offer real route decisions. A race can still feel unfair, and the ten-minute appeal is unverified. |
| Readability and comfort | 10 | 8 | 7 | Stable framing and a visible arrow help. The wave replaces combo with seconds and the score label with jobs while the duel and car timer remain visible. |
| Voluntary replay design | 10 | 8 | 9 | A personal target, slower practice, garage discoveries and three-round scoring give distinct reasons to retry. A crowded results screen may compete with Next. |
| Lasting motivation | 10 | N/A | N/A | Daily rollover, saves and adoption passed. No evidence yet that people voluntarily return on D1 or D7. |
| Player control | 5 | 8 | 8 | Pause, manual fullscreen exit and two-finger banana drops passed in Chrome. Physical comfort, accessibility and background behavior on real phones still need observation. |

**735 ÷ 90 = 8.17, rounded to 8.2.** Coverage is 90% of rubric weight. Earlier reviews scored 7.3 in 2.2 and 8.0 in 2.3. The 0.2 change is a judgment call. Confidence is highest in mechanics, lower in predicted enjoyment and retention.

## Where attention can break

| Active time | Player question | Visual cue, action and payoff | Risk |
| --- | --- | --- | --- |
| 0–3 s | Which car is mine? | Press Play, follow keys and steer toward gold. | A phone player may not yet know the blue valet is the opponent. |
| 3–10 s | How do I get out again? | Park, follow the bell and reverse the same vehicle. | Steering in reverse is a harder input change than the first approach. |
| 12–20 s | Where do I go to protect 2–0? | The toast names Benny. Starting left now can win the next car. | The persistent route waits for claimable keys. The player is across the lot. |
| 20–30 s | Did I lose a job or lose my bonus? | In the muted run Benny claimed at 20.500 s, the warning registered at 20.506 s and the wave began at 23.512 s. A bell opened at 25.300 s and Benny took it at 26.900 s. | The loss and the new challenge landed in effectively the same frame. The rival claimed that bell 1.6 s after it opened. |
| 30–60 s | Can I come back? | In the separate hands-off keyboard observation, 2–1 at 30 s became 2–4 at 60 s. The final fork opened at 46.247 s and the rival took a return at 49.171 s. | A passive session can clear the one-minute threshold. It does not establish engagement. |
| Results to ten minutes | What would I change next time? | A forced 0–1 loss explained a tie. A subsequent 0–6 loss offered slower practice. Series rounds changed the value of returns and parks. | “7 more points” can sound like earning tips. Next, Retry, series, practice, garage and daily all compete for attention. |

**First-race diagnostic.** Repeated the guided keyboard route in the headless simulation at 30 Hz, then held left after fixed delays from the guide ending. Each schedule ran five times. Starting at 0, 1 or 2 s won 5/5 each. At 3, 4 or 5 s it won 0/5 each. Keys became claimable at 3.10 s. Starting precisely then also won 0/5. Benny claimed at 6.73 s, while the immediate player route took 3.97 s. That leaves about 2.76 s to start on this route. These are repeated deterministic scenarios, not player win rates. A muted landscape joystick run that waited for keys also lost. The underlying rule is visible in state.js and shifts.js. The route target defaults to a waiting car or a return, and the six-second head start against Benny begins when the guide ends.

**Wave diagnostic.** The ten venue simulations saw 2–5 new arrivals per first wave in this run. Queued, moving and returning vehicles can all contribute to a concurrency count. They are not all visible or available. A wave can be mechanically busy while the player sees an empty row of bays. A missed guest at a forced score of 100 reduced it to 80 and explicitly reported lost combo. Browser checks covered wave payout, pause, cooldown and daily reset. A separate simulation checked recovery cues at selected speeds and distances. Physical-device input lag and subjective stress remain open.

**What wins.** In campaign play each completed park or return earns one duel job. Winning margins of 1, 3 and 5 award one, two and three stars. Tips and the wave's +50 improve shift score. Coins buy items and companions. The 4–2 result screen showed 126 score, 123 XP and 91 coins in a scripted case. Ask players what changed the winner before explaining it.

## Historical funnel

| Stage | Count | Of visits | Of preceding stage |
| --- | ---: | ---: | ---: |
| Visit | 2,230 | 100% | — |
| Loading | 1,078 | 48.34% | 48.34% |
| Playing | 1,030 | 46.19% | 95.55% |
| One minute | 723 | 32.42% | 70.19% |
| Ten minutes | 89 | 3.99% | 12.31% |
| Thirty minutes | 9 | 0.40% | 10.11% |
| Sixty minutes | 1 | 0.04% | 11.11% |

The old 71K impressions and 3.2% CTR describe acquisition. Investigate the 1,152 visits without a recorded load start separately from the 48 lost during loading and the 307 starts that did not reach one minute. Of one-minute visits, 634 did not reach ten. The chart cannot identify the cause or exact exit time. The original 1,022 plays and 951 players use separate reporting bases. Historical average playtime was 3m47s, returning users 2.31%, D1 1.08%, rating 8.1 from 16 votes, loading 4.3s, load crashes 0.59% and gameplay crashes 0.25%. D7 was immature. No 4.3 retention, crash or portal-load comparison is available.

## Three experiments to run in order

1. **Show the first destination before the keys arrive.** The route test found that readiness came later than the last successful departure. Test anticipation and agency by showing a preview arrow to the drop-off the moment the guide finishes. “Run left now · Benny wants the next car.” The player can start crossing, then see the actual key marker take over. Use shifts.js, state.js, game.js and hud.js. Keep AI speed and job ownership unchanged. The arrow might imply a reservation. Predict at least a 5 percentage point increase in guide finishers completing an independent job within 30 active seconds. Roll back if this declines, wrong-car approaches increase or more players believe the car is reserved.
2. **Remove competing wave numbers.** The same frame can announce a lost car and a new timed goal. Test whether one consistent goal reduces confusion. Keep the score and combo labels stable. Show “Rush · 1 return or park · +50 score” in one compact strip, update the remaining jobs and show “+50 score · +1 duel job” on success. Use panic-wave.js, hud.js and index.html. Keep the actual route visible. A strip could obscure bays on small screens. Target a five percentage point increase in the share of first-wave participants who finish a job during the wave. Roll back for more missed guests, worse duel comprehension or any covered control.
3. **Make the next choice match the result.** Players can improve score while losing by jobs. Test competence feedback by changing the primary loss button to “Rematch Benny · win by 1 job” and keeping the personal score secondary. On a win keep the next venue and its new rule prominent. Preserve practice, series and exit. Use results.js and menus.js. This could bury alternate modes. Target a five percentage point increase in the share of eligible players who voluntarily complete a job in a second attempt. Roll back if this falls or next-venue participation drops by more than 3 points.

Use one intervention at a time with persistent player assignment, comparable covers and traffic, predeclared outcomes and device splits. The proposed thresholds are decision targets, not measured lifts. Independently compare the opening strip, approach cue and score rematch against identical builds with each removed. Report counts and confidence intervals. Track first park per starter, handoff per first park, post-guide participation, 60s per starter, 600s per 60s, same-shift retries and meaningful second runs. Track repeated errors, crash rates, slower successful parks, discomfort and missed bells. Separate eligible samples from all starters, and mark missing exits unknown.

analytics.js retains only 300 local events. Active milestones are session-wide. Use the session and attempt fields and subtract the relevant shift_start time. Count park_success and handoff, not guide-step exposure, rival activity or a retry click. The wave events show timing and payout. A personal score crossing may precede a penalty, so use the final score. Cohort measurement needs a separate data source and mature D1/D7 windows.

## Decision and five-minute test

**Iterate, then run a private playtest.** The best argument for launching now is that both controls completed the guide quickly and the campaign now changes decisions across venues. The strongest reason to wait is that a player who responds immediately to a visible instruction can still lose the first race. One prompt is cheaper to validate than another feature.

Give each fresh player a clean profile and say “Play for as long as you like. You can stop whenever you want.” Ask permission before recording. Stay silent. Record when they start toward the next car relative to the key icon, what they do when Benny wins, whether they complete an independent job and whether they voluntarily complete another job after results. At five minutes or their own stopping point ask “What won the duel?”, “What did +50 change?”, “When did you first want to stop?” and “What would you do differently?” Finally offer “Stop or play another?” Record what they actually choose separately from what they say.
