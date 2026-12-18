# Adding a game

A game is one folder in here.
`_template` is a small working game to start from.

1. Copy `_template` to `src/games/<id>`, where `<id>` is a short lower-case name.
2. Fill in `game.ts`: the id, the name, a one-line rule, the time limit and the status.
3. Describe the puzzle, the state and the actions in `types.ts`, then write how they work in `rules.ts`.
   Give each puzzle an `estimate`: the seconds an average player needs, and how far apart times are.
4. Draw the game in `Screen.tsx`.
5. Add the game to the list in `src/games/index.ts`.
6. Run `npm run check`, then `npm run dev` and play it at `/games/<id>`.

Question banks, images and tests go in the same folder.

## Status

- `live`: the game can be played.
- `maintenance`: the game is greyed out on the games page and cannot be started.

## Four rules

- Never read a clock or call `Math.random`.
  Use the `now` and `rng` you are given, so the same seed always gives the same puzzle.
- A game ends as solved or unsolved, and its score is its time.
- Mistakes add seconds, and they never end the game by themselves.
- Stay inside your folder.
  Shared code lives in `src/lib`, so ask before changing it.

## Testing tips

- `?seed=7` at the end of the address fixes the puzzle.
- `games.test.ts` checks every game in the list, so a new game gets basic tests for free.
