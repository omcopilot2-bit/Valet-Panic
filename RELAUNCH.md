# Valet Panic | CrazyGames relaunch plan

**Decision — hold resubmission until the opening duel and replay loop prove themselves.** The strongest idea is racing another valet for the same car. Let a new player experience that race, bank a reward and see a reason to take another job within the first minute.

This review uses the four supplied dashboard images (Dec 9–16, 2026 labels) and the current working tree. The seven-day test spans eight date labels, so compare complete days and check time zones. The local build has uncommitted changes. Match the uploaded archive and release dates before attributing historical behavior to this code. No player recordings, device breakdowns or crash traces were supplied.

## 1. Scorecard for all 14 charts

The pink and green lines below are approximate readings from this dashboard. They are relative comparisons and can move. The middle column of goals is a proposed first improvement milestone. The last column is an ambitious operating target, never a guaranteed acceptance threshold.

| Chart | Evidence and interpretation | First milestone | Stretch goal |
|---|---|---|---|
| 1 · Plays | 1,022, bottom fifth. Early high then roughly flat. Both desktop and mobile contribute. 1.07 plays per reported player suggests limited repeat volume. | Track plays/player above 1.15 at equal cohort age | 1.3+ and rising daily plays at comparable exposure |
| 1 · Players | 951, bottom fifth. Almost every bar is new users. The test kept bringing in new people with little accumulated returning audience. | Grow players per 1,000 impressions over matched days | Grow new and returning counts together as reach expands |
| 1 · Impressions | 71K, bottom fifth. Gamepage dominates, with smaller homepage and tag exposure. Slight taper near the end. Distribution depends on the platform. | Track exposure by source and device daily | Higher matched-day reach with stable conversion |
| 1 · CTR | 3.2%, mid range. Homepage near 4%, several sources lower. The gray Other spikes need denominators. | 4% at matched placement mix | 4.5–5% and above live category green line |
| 2 · Average playtime | 3m47s, bottom fifth. Roughly 3–4¼ minutes daily, no lasting lift. Pink near 6m, green near 13½m. | 6m+ | 10m first, then 14m+ |
| 2 · Gameplay conversion | 32.42% of visits reach one minute, bottom fifth. About 28–36% daily, consistently below pink near 46% and green near 71%. | 50% | 72% then 80% |
| 3 · Gameplay funnel | 89 visitors reach ten minutes. Very few reach 30. See loss analysis below. | 10% of visits reach 10m | 20% reach 10m, 3% reach 30m, track 60m descriptively |
| 3 · Returning users | 2.31%, bottom fifth. Late rise toward 5% is encouraging but the pool of eligible returners also grows with time. Pink near 11%, green near 35%. | 11% at matched age | 35%+ over a comparable window |
| 3 · D1 | 1.08%, bottom fifth. Eligible days range from zero to about 2.5%, below pink near 4% and green near 16.5%. | 5% | 10–15% then 17% |
| 3 · D7 | Displayed 0.00%, no usable trend. Dashboard requires eight days of history. Check eligible cohort size before interpreting the label. | Establish mature baseline | Test for 5%+ with mature cohorts |
| 4 · Rating | 8.1 from 16 votes, apparently 13 likes and 3 dislikes. Seven votes on the first date alone. A small, self-selected sample. | Maintain 8+ over 50 votes | 9+ over 100 votes, track complaint themes |
| 4 · Average load | 4.3s with daily means near 4.0–4.6s. Relatively steady. Averages hide slow devices. | Mean ≤4s, p90 ≤8s | Mean ≤3s, p90 ≤5s |
| 4 · Load crashes | 0.59%. Spikes Dec 12–13, then about 3.2% Dec 16 with about 2.7% of players affected. | <0.3% | <0.1%, zero known reproducible blockers |
| 4 · Gameplay crashes | 0.25%. Dec 12–13 and 16 again, last day about 0.8% with 1% affected. Investigate shared causes. | <0.2% | <0.1%, zero known reproducible blockers |

The repeated +100% comparisons against zero provide no evidence of improvement. Do not compare totals to horizontal daily benchmark lines. For the volume charts, the green lines appear near 1,700 plays, 1,250 players and 65K impressions **per day**. Treat those as context for scale, outside direct product control.

## 2. Where the audience goes

Use the funnel's own counts throughout. Its 1,030 starts differ from the summary's 1,022 plays and 951 players. Check unique-user rules, repeat visits, filters and reporting cutoffs before combining them. 71K × 3.2% implies roughly 2,272 clicks, plausible alongside 2,230 visits given rounding and attribution.

| Stage | Count | Share of visits | From prior stage | Lost since prior |
|---|---:|---:|---:|---:|
| Visit | 2,230 | 100% | — | — |
| Loading started | 1,078 | 48.34% | 48.3% | 1,152 |
| Playing started | 1,030 | 46.19% | 95.5% | 48 |
| One minute | 723 | 32.42% | 70.2% | 307 |
| Ten minutes | 89 | 3.99% | 12.3% | 634 |
| Thirty minutes | 9 | 0.40% | 10.1% | 80 |
| Sixty minutes | 1 | 0.04% | 11.1% | 8 |

**The conversion ceiling is 48.34% if the loading-start rate stays fixed.** Even perfect onboarding cannot exceed it. At today's downstream rates, raising visit-to-load from 48.3% to 70% adds about 324 one-minute visitors at equal traffic. Fixing every load-to-start loss alone adds about 34. Raising one-to-ten-minute continuation from 12.3% to 25% gives about 181 ten-minute visitors instead of 89. These are isolated scenarios, not forecasts.

| Scenario | Visit → load | Load → start | Start → 1m | Visit → 1m | 1m → 10m | Visit → 10m |
|---|---:|---:|---:|---:|---:|---:|
| First recovery | 70% | 97% | 75% | 50.9% | 25% | 12.7% |
| Green-line attempt | 85% | 98% | 87% | 72.5% | 30% | 21.7% |
| Exceptional | 91% | 98% | 90% | 80.3% | 35% | 28.1% |

Track one-minute visits per 1,000 impressions alongside CTR. The current rough proxy is 723 / 71,000 × 1,000 ≈ 10.2. Aim for 20 at recovery and 32+ at stretch. Use matched source cohorts where available. This catches covers that win clicks from people who immediately leave.

## 3. Four-week overhaul

### Days 1–3 · Establish the baseline and investigate failures

**Analytics and engineering**

1. Archive the actual submission, current save schema, covers, trailer and rejection feedback. Compare dashboard filters for mobile vs desktop, traffic source where available, and complete days. Ask CrazyGames what triggers each funnel event if undocumented. A visit can end before the game executes any code. Internal telemetry cannot observe that audience.
2. Reproduce the public journey in portal preview on a cold cache. Record page CTA, iframe start, first script, SDK init, first rendered frame, controls enabled, first input and first car separately. Check for a redundant second Play prompt, unsupported browsers, embed failures or first-frame stalls. Compare native portal behavior against standalone. Do not assume a page bounce is a crash.
3. In game.js the title requires both assetsReady and saveReady, while loadingComplete follows assets and also runs on failure. In cars.js all five models and font settle together. The models total only about 0.98 MB. Profile font, parsing, shader compilation, save and SDK waits before changing asset delivery. If a straggler matters, start with one usable car and stream the rest. Preserve recognizable cars and saved progress. Offer an in-place retry for total failure.
4. Audit platform.js and shifts.js against SDK semantics. Later shifts currently start then stop gameplay around boon selection. Verify ordering on slow SDK init, pause, resume, results and tab changes. Report real interactive gameplay only. Keep separate internal timestamps for measured readiness and failures.
5. For Dec 12, 13 and 16 compare build hashes, raw counts, browser, device memory class where available, asset errors and WebGL context loss. Capture uncaught errors and rejected promises with build and stage. Test network interruption, denied storage, background/resume, orientation changes, 20 restarts and a 30-minute run on a low-end phone. Check memory growth and stuck input. A shared spike is a lead, not proof of a shared bug.

**Exit check** — Reconcile test journeys against event logs. Zero repeatable boot or input failures in the test matrix. Record p50/p90 time to control and frame times by device. Keep a rollback build.

### Days 4–10 · Make the first car count

**Gameplay and UX** — menus.js sends new players into a separate solo tutorial. shifts.js then starts Shift 1 from scratch. The tutorial earns no wallet coins and has no rival. Shift 1 allows 210 seconds and ten guests. The 3m47s average alone cannot locate exits at that boundary. Instrument it.

Prototype a single continuous opening sequence against the existing flow.

| Active time | Player experience | What to measure |
|---|---|---|
| 0–5s | Open on the hotel forecourt, one bright car, one nearby lit bay. Use one clear start action if required. Defer Locker, Companions and shift selection for new players. | Time to first input, idle exits |
| 5–15s | Start beside the door. Show only the active movement control. On entry, highlight the target with a path and matching symbol. | Time to enter, missed pickups |
| 15–30s | Use a wide first bay, gentle braking and forgiving alignment. Show the actual park key or touch button. Award a real point and coin immediately. | First park success, retries, collisions |
| 30–45s | Call that same car back. Animate the hotel destination and reward the handoff. Preserve the score and camera. | First delivery, wrong destination |
| 45–60s | Rival arrives and visibly targets the next car. Give a readable head start. Show the score and teach honking only when useful. | First contested job and 60s continuation |
| 60–100s | Finish a short three-car opening contest. Offer one-tap next shift or instant rematch with a specific tip. | Win rate, result exits, next start |

If stalled for five seconds, pulse the relevant control. After two failed approaches offer optional alignment assist. Keep full manual driving available. On mobile test the existing wheel against the existing buttons in input.js, with generous touch targets and no overlap. Select by completion and enjoyment, separately from keyboard results.

Tune config.js, shifts.js, rival.js and results.js together. Recalculate star margins, guest timing, calls and rewards for three cars. Protect the first handoff from theft. Prevent reward farming on restart. Preserve existing saves, offer repeatable practice, and leave experienced players a direct route to their next shift.

**Exit check** — In uncoached tests aim for 80% parking within 30 seconds, 70% delivering within 60 seconds, 65–80% winning the opening contest and 60% starting a second shift among opening finishers. Measure times from first control and count abandonments as failures.

### Days 11–17 · Give players ten minutes of changing decisions

**Game design** — The game already has ten venues, boons, stars, cosmetics and companions. Bring their value forward before building more levels.

- **Minutes 1–3** — Offer a short Lunch Rush with two simultaneous priorities. Let players choose between stealing the rival's next pickup and completing a safe return. Recommend one boon with a plain-language effect and keep selection to one tap.
- **Minutes 3–6** — Preview Casino Roundabout on the results screen. Teach reverse parking in one forgiving bay before applying it to a whole shift. Show the next venue and exact progress toward a first companion.
- **Minutes 6–10** — Offer a best-of-three rematch or the next venue. Keep a visible personal best and show one actionable comparison such as “One more return would have tied it.” After repeated losses offer practice or an easier introductory rival. Keep competitive records separate.
- **Beyond ten minutes** — Test the existing Endless mode and three-star mastery as opt-in goals. Remove dead time between guests. Avoid stretching timers, idle rewards or forced waiting.

**Exit check** — At least 25% of one-minute players reach ten minutes. Inspect survival at 2, 3, 5 and 10 minutes, median active time, result-to-next-start and losses by venue. If players leave before results, fix pacing or controls first. If exits cluster on results, test the next-shift offer.

### Days 18–21 · Build a reason to come back

**Progression** — In progress.js save the exact next shift, best margin and companion progress. In menus.js lead returning players with “Continue at Casino Roundabout” when applicable. Make the first companion attainable after roughly two good shifts and preview it before the first result. Tune against economy.js so it stays meaningful.

Add one daily 90-second hotel challenge using a deterministic layout and a rival target, with a fresh variation tomorrow. Show a concrete preview on results, allow replay and avoid missed-day penalties. Verify local and cloud progress after reload, account changes and date rollover. Keep the campaign available without a daily requirement.

**Exit check** — Measure next-day return among all eligible first-time players, then split by first park, first win, unlock and device for diagnosis. Compare randomized versions before crediting a feature with a lift. Players who unlock items are already more engaged.

### Days 22–28 · Test packaging and prepare submission

**Creative and QA** — Prepare two honest covers. A shows two valets racing to one bright car at the hotel. B shows the actual overhead parking angle, one highlighted bay and the rival closing in. Check both at thumbnail size. Open the preview with the contested pickup, precise park, handoff and score change. Suggested listing line — “Race a rival valet to the keys, squeeze into a bay and return the car before they do.”

Evaluate covers at comparable placements, primarily Gamepage. Prefer randomized exposure if supported. Otherwise use matched windows, report mix changes and treat findings as directional. Reject a CTR gain if qualified visits per impression fall. Review negative feedback by theme without gating or incentivizing votes.

## 4. Measurement and release decisions

**Implement before redesign.** Extend the current end-of-run log in progress.js with events that survive early exits. Use a permitted analytics destination, minimize data and keep platform reporting separate. For each event capture build, stable experiment variant, anonymous session, sequence, elapsed active time, input type, device class, venue, attempt and tutorial status. Use consent-aware pseudonymous cohort tracking where permitted. Never include account names or raw sensitive data.

| Events | Primary question |
|---|---|
| boot, sdk_ready, save_ready, assets_ready, first_frame, controls_ready, boot_failed | Which wait blocks interaction? |
| first_input, car_enter, park_attempt, park_success, call_seen, handoff, assist_used | Where do controls or objectives fail? |
| rival_job, shift_start, shift_end, results_shown, retry, next_shift, boon_chosen | Is competition engaging or discouraging? |
| reward_earned, companion_equipped, daily_start, daily_finish, resume | Does progress survive and encourage return? |
| active_60s, active_120s, active_300s, active_600s, visibility_change, error, context_lost | Where do sessions end and on which devices? |

Deduplicate milestones per session. Exclude pauses, hidden tabs and menus from internal active time. Flush on visibility changes where supported and treat missing exit events as unknown. Do not silently substitute internal active time for portal playtime. Report counts alongside rates and 95% intervals. Monitor p90 frame time, load errors, crashes and frustration alongside every experiment.

1. **Observe** 12–16 fresh players split across touch and keyboard. Give no instructions. Ask what they think the goal is, where they got stuck and whether they would play another shift. Repeat with fresh players after fixes.
2. **Compare** the uploaded version with the new opening in a private test. Assign by player, hold the cover fixed and use start-to-one-minute as primary. Around 300 starters per arm can detect roughly 70% to 80% with 80% power at two-sided 5% significance under independent sampling. Smaller tests are directional. Check ten-minute continuation as a guardrail. Test replay changes next, then daily content. Avoid splitting a small audience across many variants.
3. **Wait for mature cohorts.** Record eligible counts for D1 and D7. Allow at least eight days after the last relevant cohort for D7 reporting. Extend the schedule if needed. Private testers cannot establish page-to-load rates or predict platform distribution.
4. **Release gate** — No reproducible blockers or save regressions. Target ≥80% start-to-one-minute, ≥25% one-to-ten-minute, ≥6m average playtime and ≥5% mature D1 as minimum internal recovery signals. Aim for 10m+ and 10% D1 before spending another launch opportunity. If engagement is weak, iterate. If only page conversion is weak, review the listing and portal journey with CrazyGames before retuning the rival.
5. **Resubmit** — Check the decision email for a specific invitation. The one-time restart is available only during the first seven days. For an ended unsuccessful test, follow the portal's invitation or submit the substantially improved game as a new submission per the FAQ. Include before/after footage, the build changelog, device QA and cohort results. Complete portal QA and verify the current requirements. Keep a stable version during evaluation.
6. **During retest** — Check errors and stage counts immediately, then review a daily matched-device scorecard. At 48 hours inspect early D1 cohorts. At day seven review all four selection metrics and the official decision. Track D7 as cohorts mature. Use the current live comparison lines. A seven-day sample cannot guarantee top-quintile placement or Full Launch.

## Platform references

CrazyGames identifies playtime, retention, conversion and CTR as selection metrics and describes the limited test period in its [launch overview](https://docs.crazygames.com/). Its [Basic Launch guide](https://docs.crazygames.com/resources/basic-launch-metrics/) describes strong outcomes around 10+ minutes, 10–15% D1, 80%+ conversion and category-relative CTR. The [FAQ](https://docs.crazygames.com/faq/) explains restart timing and resubmission after significant improvements. All other proposed milestones here are internal planning choices.
