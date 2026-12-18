import type { Clock, Timers } from './clock';
import type { Referee } from './contract';
import type { GameDefinition } from './game';
import type { LocalOptions } from './options';
import { seededRng } from './random';
import { type Estimate, LocalReferee, withLatency } from './referee';
import { GameSession } from './session';

/** Lets tests swap in a clock they control. */
export interface SessionEnvironment {
  clock?: Clock;
  timers?: Timers;
}

export interface NewSession<P, S, A> {
  session: GameSession<P, S, A>;
  /** How long this puzzle is expected to take. */
  estimate: Estimate;
}

/** Sets up a new play of a game: a fresh puzzle, its referee and the session the screen follows. */
export function createSession<P, S, A>(
  game: GameDefinition<P, S, A>,
  options: LocalOptions,
  environment: SessionEnvironment = {},
): NewSession<P, S, A> {
  const play = game.create(seededRng(options.seed));
  const referee = new LocalReferee(play, environment.clock);
  const session = connectSession(
    game,
    withLatency(referee, options.latencyMs, environment.timers),
    environment,
  );
  return { session, estimate: play.estimate };
}

/** Connects a game to a referee that already exists. */
export function connectSession<P, S, A>(
  game: Pick<GameDefinition<P, S, A>, 'deadline' | 'optimism'>,
  referee: Referee<P, S, A>,
  environment: SessionEnvironment = {},
): GameSession<P, S, A> {
  return new GameSession({
    referee,
    deadline: game.deadline,
    optimism: game.optimism,
    ...environment,
  });
}
