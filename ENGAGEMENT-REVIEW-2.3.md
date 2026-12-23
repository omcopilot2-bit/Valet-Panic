# Valet Panic • Rival routes • Build 2.3

**Verdict — private playtest.** The first guest is ready when the player arrives, and a choice of jobs can now change the race. The biggest improvement is being able to see the rival's plan, intercept it or direct the guide to a different guest. The strongest argument against relaunch is that the current evidence comes from automation and code review, with no new retention cohort or fresh-player interviews.

## Evidence and limits

I reviewed the game against ENGAGEMENT-REVIEW.md and the 2.2 scorecard. I knew the game's design and used automated Chrome sessions. The opening test used fresh profiles, a 1280×720 keyboard viewport and 390×844 emulated touch. It sends real keys, joystick drags and simultaneous pedal and steering touches. It reads game state to time actions, with the built-in beginner assist enabled. It does not position the car or inject points. The touch run included toggling sound. Separate checks used 844×390, 360×640, 1160×780 and other sizes, injected outcomes and forced states for coverage.

The first keyboard attempt missed the handoff after turning out of reverse too early. The car reached x=14.25, z=2.23 beyond the pickup. Releasing the turn closer to the correct heading worked. The first touch script also attempted to release a nonexistent touch. I corrected the script before recording the comparison. The successful paths below are examples, not averages. This is not a blind test.

| Milestone | Keyboard 2.2 | Keyboard 2.3 | Touch 2.2 | Touch 2.3 |
| --- | ---: | ---: | ---: | ---: |
| Controls ready from page navigation | 0.94 s | 1.07 s | 0.35 s | 0.24 s |
| First movement input | 3.34 s | 0.59 s | 2.94 s | 0.20 s |
| Enter first vehicle | 4.05 s | 1.28 s | 3.65 s | 0.89 s |
| First park | 6.34 s | 3.55 s | 6.08 s | 3.28 s |
| Return completed | 14.77 s | 11.99 s | 14.74 s | 11.82 s |
| Rival joins | 15.98 s | 13.19 s | 15.95 s | 13.02 s |
| Rival chooses first job | 22.02 s | 19.22 s | 21.95 s | 19.02 s |

All rows after controls ready are cumulative active seconds. The script deliberately waited for a claimable car before moving. Much of the gain comes from removing that wait. A human who ran toward the arriving car would see a different change. The opening tests lasted about 20 seconds per device. A separate minute-long keyboard observation let the rival play after the guided return.

## Exit-risk review

| Active time | What the test showed | Player question and risk |
| --- | --- | --- |
| 3 s | Driving toward the first gold bay | “When do I turn?” A late turn can still overshoot. |
| 10 s | Driving back to the green pickup | “Where do I straighten?” Reverse steering is still the hardest part of the guide. |
| 13–20 s | The player keeps the 2–0 lead. Blue enters and commits to the keys. | “Where do I go now?” The blue line shows a destination, not a guaranteed route around obstacles. |
| 26–30 s | In one unattended run the last keys and a return overlapped at 26.04 s. Blue took the bell at 27.65 s. At 30 s the player led 2–1. | “Which job can I reach?” The first choice window can be brief. A route switch does not reserve a car. |
| 60 s | Before the ending fix, Blue had scored the final return at 57.22 s, but the prompt still said “Hang tight…” at 60 s. | “Is there work left?” The closing beat now starts when only exit animations remain. |

### Follow-up fixes

In the repeat Chrome run the last job finished at 57.253 active seconds and the results appeared at 58.501 s. This removes empty waiting and can lower one-minute conversion for players who choose to stop on results. A meaningful second job is a better check than extending the timer. The same run showed only 0.983 s between the final two-job choice and the rival taking the bell. I subsequently added a 2.5 s minimum thinking window for an idle rival at this first-shift fork. It never stops an opponent already in motion. The new window was checked in simulation.

A separate unattended Opera test initially hung in 24 of 24 extended runs. The valet spawned close enough to enter a car without input. Moving the spawn back resolved all 24 repeats. The full ten-shift checks use three scripted behaviors and extend the timer to find stalls. The bot can reposition itself, so those wins and losses do not measure human difficulty. The phone views were emulated. No camera setting or system preference was changed.

## Provisional scores

| Dimension | Weight | 2.2 → 2.3 | Reason and remaining risk |
| --- | ---: | ---: | --- |
| First action | 10 | 7 → 8 | The protected car starts at the curb. Portal visits and cold loading still need separate work. |
| First success | 15 | 8 → 8 | Both input paths completed all four actions. The script knew the route. |
| Recovery | 15 | 8 → 8 | Speed and angle cues passed. The off-course keyboard attempt is evidence of remaining difficulty. |
| Pacing | 10 | 7 → 8 | Less initial waiting and a shorter ending. A rival with the only active car can still leave quiet intervals. |
| Competition and variety | 15 | 6 → 8 | Same automatic pickup threshold and delay for both sides, visible rival intent, venue priorities, double bells and round-specific scoring. Player perceptions of fairness are unknown. |
| Readability | 10 | 7 → 8 | One job selector replaces simultaneous instructions, with a blue opponent marker. Test the visibility of the small map on a real phone. |
| Voluntary replay | 10 | 8 → 8 | A series changes job values. Verify that players understand the rule and actually want another round. |
| Lasting motivation | 10 | N/A | No new mature D1 or D7 sample. |
| Player control | 5 | 8 → 8 | Pause, menu, skip, saved camera, practice and manual entry remain available. Physical accessibility is untested. |

Weighted assessment 720/90 = **8.0/10**, covering 90% of the rubric. These are design judgments. An increase in the score is not a measured increase in retention.

## Launch funnel for comparison

| Original stage | Count | Of visits | Of previous stage |
| --- | ---: | ---: | ---: |
| Visits | 2,230 | 100% | — |
| Load start | 1,078 | 48.34% | 48.34% |
| Play start | 1,030 | 46.19% | 95.55% |
| One minute | 723 | 32.42% | 70.19% |
| Ten minutes | 89 | 3.99% | 12.31% |
| Thirty minutes | 9 | 0.40% | 10.11% |
| Sixty minutes | 1 | 0.04% | 11.11% |

The original 71K impressions, 3.2% CTR and 1,152 visits without a recorded load start are separate acquisition questions. Neither the old 1,022 plays nor 951 players is the denominator here. The 634 exits between minutes one and ten lack exact timestamps. The portal's old playtime and retention metrics cannot establish outcomes for this build.

## Next experiments in priority order

1. **First independent decision.** Compare the optional final bell alongside keys against the original timing. The autonomy hypothesis is that players will use “F to switch” or “Tap to switch” to find an uncontested job. In shifts.js, hud.js and input.js, measure a completed independent job per guide finisher. Roll back if players miss more guests or participate less. Remove the switch hint if people mistake navigation for a claim.
2. **Readable opponent.** Compare the visible blue target and “Rival → Keys” against an identical AI with intent hidden. Test whether anticipating the rival helps people recover after losing a race. Measure a player job within the next two available jobs after a rival claim. Roll back if pursuit falls or players report excessive clutter. Keep reach and scoring fixes in both versions.
3. **Varied rematches.** Compare rounds with double returns and double parks against equal job values using the same opening layouts. Test whether mastery transfers to a different strategy. Measure second-round job completion per eligible first result, alongside campaign continuation. Revert if players regularly misunderstand wins or fewer players reach the next venue.

Use stable random assignment per player, hold traffic source and cover constant and test one change at a time. Report eligible counts, rates and confidence intervals by input. Also isolate the original progress strip, approach cue and previous-score challenge in separate comparisons. Track crashes, repeated failed parks, discomfort, active 60 s per starter, active 600 s per 60 s and mature D1/D7. The build includes local diagnostics only. The 300-event buffer is not a cohort data pipeline. Missing exits are unknown. Do not infer enjoyment from idle time.

## Five-minute playtest

Give a new player a fresh profile and permission to stop whenever they want. Observe the first action and first error without coaching. At the first fork note which car they choose, whether they notice the blue route, and whether they complete a job after losing one. Let them choose what to do on results. Then ask what won the duel, what the arrow meant, which moment felt most satisfying, when they first wanted to leave and what they would try differently. In a separate directed test try both sides of the two-bell opening and explain round two's scoring before moving.
