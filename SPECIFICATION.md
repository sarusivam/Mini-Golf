# Meadow Putt release specification

## 1. Gameplay and the signature shot

**Design goal.** Make a top-down trick-shot mini golf game where a new player can putt immediately and an experienced player can turn a safe par into a hole-in-one. The current prototype supplies the pull-and-release shot, three holes, walls, sand, water, and a viewport-filling canvas.

1. **Polish the putt.** Begin on the first tee with a one-line drag hint. Show the launch direction and power during the pull. Tune slow putts, bank angles, sand braking, and cup capture together. Give walls, sand, water, and the cup distinct feedback. Make restarting immediate.
2. **Prototype a placeable bumper.** Give players one bumper on designated holes. Let them drag it onto a highlighted area before a shot and show its bounce direction. Placement is reversible until release. A valid launch spends the bumper for that hole, and the bumper leaves the green when the ball stops. Use the same rules in solo and party play.
3. **Design three holes around one mechanic.** Start with an open green that teaches speed. Follow with a bank around a bend. Use a pond on the third to create a safe route around water and a bumper-assisted shortcut across playable ground. Each hole should have a line a first-time player can read from the tee.
4. **Watch new players use it.** Give the same build to eight people without explaining the controls. Record who putts within ten seconds, who finishes three holes, whether players can predict their bank shots, and who chooses to retry. As an internal target, aim for six to putt unaided and at least four to retry a hole voluntarily. Redesign the mechanic or the opening holes if players consistently miss those targets.

## 2. Build the solo campaign

- Turn the current hole definitions into reusable level data with a stable ID, par, tee and cup locations, boundaries, hazards, and optional item placement zones. Keep ball physics independent of the camera and frame rate so a hole plays the same on desktop and mobile.
- Build a six-hole vertical slice before expanding to a proposed launch scope of 18 holes across three courses. Introduce bank shots, sand, water, and bumper placement in that order. Give each new hole a distinct shot decision and combine mechanics only after teaching them.
- Save unlocked holes and personal bests locally. Support a clean first visit, refreshing mid-round, and resuming on the last unlocked hole. Add end-of-hole feedback for the score, a personal best, and immediate access to retry or advance.
- Test every hole for a repeatable par route, a reachable cup after ordinary misses, and enough screen room to pull backward from every valid lie. Record the intended par and trick-shot route alongside the level data.

## 3. Add competitive party rounds

- Add local pass-and-play for two to four players. Reuse three holes from the solo campaign that create visibly different shots. Give players a clear turn indicator and their own colored ball, lie, stroke count, and item state.
- Play one stroke per turn and skip players who have holed out. Cap each hole at par plus four strokes to keep rounds moving. Lowest total wins, tied players share the win, and the same group can start a rematch from the results.
- Playtest with two and four people. Check that turns and final scores stay clear, misses resolve quickly, and players voluntarily ask for a rematch. Use what players watch and talk about to decide which holes and items belong in party play.
- If players want remote play, ship private rooms first. Add authoritative turn and score state, reconnection to the current round, room cleanup, and rematches. For CrazyGames’ Full Launch online-with-friends integration, support room status and the instant private-room flow, display CrazyGames usernames, declare supported lobby sizes, and retain the group for the next round. [CrazyGames multiplayer requirements](https://docs.crazygames.com/requirements/multiplayer/)

## 4. Polish and prepare the submission

- Keep the canvas edge to edge with an unobtrusive HUD. Check readability and input at the documented desktop embed sizes, especially 907 × 510 and 821 × 462, and at 800 × 450 if targeting mobile. Check high-refresh monitors, orientation changes, touch cancellation, and safe areas for the CrazyGames app. Keep fullscreen under the platform’s control. [Gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) · [Technical requirements](https://docs.crazygames.com/requirements/technical/)
- Verify Chrome and Edge, plus Safari if targeting it. Check smooth play on a low-spec Chromebook and test a full round on a real touch device. Include English instructions and keep the content PEGI 12 compliant. Use original course art and sounds and add a mute option. [Gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) · [Technical requirements](https://docs.crazygames.com/requirements/technical/) · [Requirements overview](https://docs.crazygames.com/requirements/intro/)
- Package the web build and start with a playable first hole. Keep the initial download within 50 MB, or within 20 MB for mobile homepage eligibility. Check the total build size and file count against the current limits for the chosen SDK setup. [Technical requirements](https://docs.crazygames.com/requirements/technical/)
- Prepare the required landscape, portrait, and square covers and the preview video. Make the key image legible at thumbnail size and show an actual bumper bank shot in the preview. [Game cover requirements](https://docs.crazygames.com/requirements/game-covers/)

## 5. Use Basic Launch to decide what to build next

1. **Submit after the vertical slice has passed playtests and the launch build has passed device QA.** Basic Launch is the platform’s limited release. The SDK is optional at this stage and ads are disabled. [Requirements overview](https://docs.crazygames.com/requirements/intro/)
2. **Watch the four platform metrics.** Track cover click-through rate, conversion to a meaningful play, average playtime, and Day 1 retention. Pair those with first-putt completion, early hole exits, voluntary retries, and party rematches when those signals are available. Use first-hole friction to prioritize onboarding changes and replay behavior to decide which holes deserve expansion. [Basic Launch guide](https://docs.crazygames.com/resources/basic-launch-metrics/)
3. **Prepare Full Launch if invited.** Finish the CrazyGames SDK integration, verify gameplay lifecycle events and sound controls, and validate any ad or online features that ship. Run the Developer Portal’s QA tool on the submission build. [Requirements overview](https://docs.crazygames.com/requirements/intro/) · [Technical requirements](https://docs.crazygames.com/requirements/technical/)
