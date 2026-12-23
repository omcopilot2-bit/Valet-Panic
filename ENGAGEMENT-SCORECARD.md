# Valet Panic • Engagement review • week 2.2

**Provisional design score 7.3/10. Ready for a private playtest.** One guest teaches both halves of the job and gives the player a real 2–0 lead. The main risk is the transition from the protected lesson to the race. Watch what players chase after the first return.

This judgment draws on code, automated Chrome runs, screenshots and simulations. Desktop and touch-emulated tests positioned cars and injected scores for repeatable cases. The opening simulation also drove the first job with keyboard commands. We have no fresh human ratings, physical phone tests or retention cohort for this version.

| Area | Weight | Rating | Evidence and uncertainty |
| --- | ---: | ---: | --- |
| Opening promise | 10 | 7 | One prominent play action and a three-car duel. Can a visitor explain the race before pressing Play? |
| First success | 15 | 8 | Four actions earn two real duel points. Re-entering the same car may still surprise players. |
| Control and recovery | 15 | 8 | The brief distinguishes speed, position and angle. Check the first unassisted park after the guide. |
| First-minute pacing | 10 | 7 | Key, park, bell and return form a sequence. Measure waiting and reversing time with novices. |
| Rival and variety | 15 | 6 | Shift two offers competing jobs and shift three teaches reversing. We do not know how many players get that far or find the rival fair. |
| Readability and comfort | 10 | 7 | The progress strip fits the tested phone view. Score, combo and duel totals may still be confused. |
| Replay | 10 | 8 | A retry has a specific personal target. Check that players still understand that duel points decide victory. |
| Lasting motivation | 10 | N/A | Saved stars and companions exist. No mature cohort on this version. |
| Player control | 5 | 8 | Pause, menu, practice and skip are available. Test discovery of these controls on touch. |

Weighted subtotal 660/90 across 90% of the rubric. Confidence in behavioral predictions is low.

## Where to look

The old launch lost 1,152 of 2,230 visits before a recorded load start. Investigate page behavior and measurement separately. Of 1,078 load starts, 1,030 reached play. Among those starters 723 reached a minute (70.2%). Only 89 of those 723 reached ten minutes (12.3%). That nine-minute gap cannot pinpoint whether users left during the tutorial, duel or results. The dashboard's 32.42% used visits as the denominator. Local events cannot measure portal visits.

| Observation window | Question | If the player struggles |
| --- | --- | --- |
| 0–10 s | Do they head to the key car without help? | Remove the lead promise if it distracts from movement. |
| 10–30 s | Can they explain why the car has or has not parked? | Keep only the most useful approach cue. |
| 30–60 s | Do they notice the bell and understand the 2–0 lead? | Remove overlapping instructions if they hesitate at the bell. |
| 1–3 min | Do they make an independent decision once the rival arrives? | Inspect contested entries, failed parks and waiting before adjusting difficulty. |
| Results to 10 min | Do they start another job or merely press Retry? | Count second-run participation across next shift, retry and practice. |

These are observation windows. Actual player timings remain unknown.

## Three changes to test

1. **Visible first job.** A four-part strip in the existing brief shows earned progress. Test goal proximity by comparing handoffs per first-time starter. Watch for slower first input or fewer first parks.
2. **Feedback near the ring.** One instruction changes with speed, position and alignment. The brief turns mint when the automatic finish condition is met. Compare park successes per parking entry, split assisted and unassisted. Reconsider cues if repeated failures or time to park increase.
3. **Personal rematch.** Retry carries the previous attempt's score into the HUD. Compare voluntary second attempts with a completed job per eligible result. Reconsider if players confuse the score target with winning the duel or progression drops.

The build includes all three changes together. For causal comparisons isolate one change at a time, randomize consistently by player and keep traffic sources comparable. Local diagnostics support individual playtests only. The guide_step events record entry into a state. They cannot show whether someone read it. score_challenge_start marks a retry with a positive previous score. score_challenge_beat marks the first crossing, including closing bonuses. A later penalty can erase that lead. Compare the final logged score.

## Five-minute playtest

Use a fresh profile. Say “Try this for as long as you want.” Observe the first action, the first recovery and the next choice. Let the player stop at any time. Afterward ask what won the duel, which moment felt most satisfying, when they first wanted to leave and what they would try differently. Record device, first point of confusion, chosen next action and the player's own words.
