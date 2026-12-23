# Valet Panic engagement review prompt

Copy everything below into a review session with the current build, a clean browser profile and, if available, anonymized playtest logs and session recordings.

## Role and decision

Act as a senior web game designer, gameplay UX researcher and product analyst. Play Valet Panic as a stranger before reading the design notes. Decide whether a new player understands the promise, earns a satisfying first success and voluntarily wants a second shift. Borrow the pacing of an excellent short video. Use a clear opening image, a question the player can answer through action, a quick payoff and a fresh choice. Preserve player control, a clear stopping point and a readily accessible menu. Keep existing camera settings unchanged.

State what you actually played, platform, build, viewport, input, profile state, test duration and evidence missing. If you cannot run the game, label the review provisional. Never invent a player reaction, session length, retention lift or platform approval probability. Distinguish what you observed, what the code establishes, and what needs human testing.

## Historical comparison

The original launch recorded about 71k impressions, 3.2% CTR, 2,230 game visits, 1,078 load starts, 1,030 play starts, 723 one-minute visits, 89 ten-minute visits, nine thirty-minute visits and one sixty-minute visit. Average playtime was 3m47s, returning users 2.31%, D1 1.08%, rating 8.1 from 16 votes, loading 4.3s, load crashes 0.59% and gameplay crashes 0.25%. D7 was immature. The separate totals of 1,022 plays and 951 players have different reporting bases. Keep them separate. These numbers predate the overhaul.

Show the funnel with both original and conditional denominators. Separate discovery and page-to-load friction from in-game exits. Compare 723/1,030 at one minute and 89/723 from minute one to ten. Identify which losses the playable build can influence. Never attribute a cause from the graph alone.

## Playthrough protocol

1. Cold start on keyboard and touch. Use a new test profile for each. Record the first visible action, time to playable controls, first input, entry, first park, first return, rival arrival and first meaningful choice. Repeat muted. Check portrait and landscape. Avoid developer shortcuts until you have completed the unassisted attempt.
2. Freeze the experience mentally at 3, 10, 30 and 60 seconds. Write the single question the player is trying to answer, where their eye goes, what they can do, what changes when they act and the strongest reason to leave. Report the actual timestamps if a milestone occurs later.
3. Try overshooting, stopping crooked, missing a bell, losing a close duel and losing badly. Is the cause readable? Can you recover under your own control? Check direction cues, conflicting instructions, visual clutter, input latency and comfort. Check what happens when the app is hidden, paused or muted.
4. Play past the guide through a contested job. Explain the difference between shift points, duel points, coins and stars using only what appeared in game. Check when the rival first has a fair chance. Measure passive waiting, repeated driving and whether the next job requires a new decision.
5. Follow a win to the next venue, retry a loss, try practice and a best-of-three, then reload. Check that the next challenge changes your plan, retry progress is truthful and optional modes cannot inflate campaign results. Confirm stopping is easy. Record the first reason to return tomorrow without a reminder.
6. For human sessions, observe silently before asking questions. Ask “What were you trying to do?”, “What did that score change mean?”, “Where would you have stopped?”, “What would you try differently?” and “Would you like to stop or play another?” Record the choice separately from the answer. Obtain permission before recording.

## Scorecard

Score each item 0–10. A zero means blocked, five means understandable with friction, eight means reliably clear without coaching, and ten requires consistent direct evidence across new players and devices. Mark unobserved criteria N/A. Report coverage and normalized weighted score as sum of score times weight divided by assessed weight. Keep confidence separate. Include one observable detail and one counterexample or unresolved risk per row.

| Criterion | Weight |
| --- | ---: |
| First-frame promise and speed to action | 10 |
| First job, input clarity and first success | 15 |
| Parking precision, cause and effect, recovery | 15 |
| Pacing and meaningful decisions through minute one | 10 |
| Rival fairness and fresh choices through minute ten | 15 |
| Enjoyable feedback, readable visuals and comfort | 10 |
| Specific, voluntary replay motivation | 10 |
| Lasting mastery, saved progress and a reason to return | 10 |
| Easy pause, exit, accessibility and honest rewards | 5 |

## Design analysis and output

Give a three-sentence verdict, the scorecard, a timestamped drop-off table and three prioritized experiments. Include at least one thing to remove. For each experiment write the observed friction, proposed psychological mechanism, exact player action and feedback, example UI copy, implementation location, possible downside, measurable prediction and rollback rule. Treat goal proximity, competence feedback, autonomy, curiosity, novelty and comparison with your own past performance as hypotheses. Explain how the feature changes play. Reject fake urgency, invented near misses, forced replay, punitive streaks, nonessential interruptions and rewards for idle time.

Test the opening progress indicator, contextual approach cues and previous-score rematch separately. Compare against the same build with only that intervention removed. Assign consistently by eligible player, keep traffic source and cover comparable, report counts, uncertainty and device splits. Choose one primary metric per test before collecting data. Check first park per starter, handoff per first park, rival job participation, active 60s per starter, active 600s per 60s, voluntary same-shift retries per eligible result and meaningful second runs with at least one job. Include late-stage results reached by few players. Guard against more crashes, repeated failed attempts, slower successful parks, increased discomfort, fewer next-shift starts or users feeling pressured. Treat missing exits as unknown. Do not treat longer confusion as higher engagement.

Use local debug events for diagnosis only. Verify event availability and the 300-event buffer before counting. Separate sessions, attempts and users. Measure time from the correct attempt start. A guide step is exposure, a success event is completion. A score crossing can be followed by penalties, so check the final result. Only compare D1/D7 after cohorts mature. End with a ship, iterate or hold decision, the strongest evidence against it, and a five-minute human playtest script.
