# Adding a game

A game is one folder in here, plus one line in `index.ts` and one browser test.
`_template` is a small working game to start from: "Double it", with a 30 second limit.
Agents adding a game also follow the `add-game` skill, which gives the order of work and the checks.

## The steps

1. Copy `_template` to `src/games/<id>`.
   The id is lower case letters, digits and `-`, starts with a letter, and is also the page address.
2. Fill in `game.ts`: the id, the name, a one-line rule, the time limit and the status.
3. Describe the puzzle, the state and the actions in `types.ts`.
4. Write how the game works in `rules.ts`, with its unit tests next to it in `rules.test.ts`.
5. Give each puzzle an `estimate`, as described below.
6. Draw the game in `Screen.tsx`.
7. Add one line to `GAMES` in `src/games/index.ts`.
8. Add one browser test, `e2e/<id>.spec.ts`.
   It starts the game with `?seed=`, plays it to a solved result, and skips it to an unsolved one.
   Start it with `skipUnlessLive`, so it is skipped and not failed while the game is under maintenance.
   `e2e/support.ts` has the helpers, such as `startGame` and `shown`.
9. Run `npm run check` and `npm run test:e2e`, then play it with `npm run dev` at `/games/<id>`.

Question banks and images go in the game's folder too.

## Where a new game appears

- It is listed under single games, and can be played there, as soon as its status is `live`.
- `maintenance` greys it out, and nobody can start it.
- It is not part of the daily challenge.
  That list is `CHALLENGE_GAMES` in `src/lib/challenge/lineup.ts`, and only the maintainers change it.

## What the site does with a game

- The same seed must always give the same puzzle.
  That is how everyone gets the same puzzle on the same day.
- A finished game is saved as three things: its time with penalties, whether it was solved, and its penalty seconds.
  An unsolved game counts as its full time limit.
- The estimate is what scores are measured against until real players have played, so make it a real guess.
  `seconds` is the time an average player needs, and `spread` is how far apart players' times are, as a ratio.
  The existing games use Math 45 seconds and 0.35, Chess 40 seconds at a rating of 1000 and 0.90, and Hanoi 4.5 seconds per move and 0.50.
  A puzzle whose difficulty varies can work its estimate out from the puzzle, as Chess and Hanoi do.
- The backend accepts an id of at most 30 characters, a limit of at most 3600 seconds, and a spread from 0.05 to 3.
  `games.test.ts` checks these, because the backend would refuse the result without the player seeing why.

## The rules

- Never read a clock or call `Math.random`.
  Use the `now` and `rng` you are given, so the same seed always gives the same puzzle.
- A game ends as solved or unsolved, and its score is its time.
- Mistakes add seconds, and they never end the game by themselves.
- Giving up must never beat playing.
  A skip costs its part's full share of the time limit, so skipping the whole game costs the whole limit.
  Math skips a question for 15 of its 150 seconds, and Chess skips its one puzzle for all 120.
  `games.test.ts` checks this for every game.
- Guessing must not beat thinking either.
  If a player could reach the answer by trying every choice, a wrong try has to cost seconds.
- Every puzzle has exactly one right answer.
  A generator that can make a puzzle with two fair answers must find and drop it.
  Test that over many seeds, because one seed proves nothing.
- Stay inside your folder.
  Outside it, only your line in `src/games/index.ts` and your `e2e/<id>.spec.ts`.
  Anything else in `src/lib`, another game, or the backend needs a maintainer, so ask.
- A page stays in the document, hidden, when the player leaves it.
  So element ids come from React's `useId`, never a fixed string.
- A clock or countdown on screen is drawn with `useFrame` from `src/lib/shell/useFrame.ts`.
  Short timers for an animation are fine, but never keep time with one.
- Nothing in a game may block the browser: puzzles are made at once, with no network calls.

## Testing tips

- `?seed=7` at the end of the address fixes the puzzle.
- `?latency=300` delays every reply, to see the screen cope with a slow connection.
- `games.test.ts` checks every game in the list, so a new game gets the basic tests for free.
