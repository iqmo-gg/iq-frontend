'use client';

import type { Square } from 'chess.js';
import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import { Chessboard, type ChessboardOptions } from 'react-chessboard';
import type { ChessAction, ChessPuzzle, ChessState } from '@/lib/contract';
import { formatLimit } from '@/lib/format';
import { localChessReferee } from '@/local';
import { CHESS_INFO } from '../info';
import { createChessSession } from '../sessions';
import { GameShell, type GameView } from '../shell/GameShell';
import styles from './chess.module.css';
import {
  isPromotion,
  movesBetween,
  movesFrom,
  parseUci,
  positionAfter,
  PROMOTION_NAMES,
  PROMOTION_PIECES,
  type PromotionPiece,
  toUci,
} from './position';

type ChessView = GameView<ChessPuzzle, ChessState, ChessAction>;

/** The pause before the opponent's reply appears, so it reads as a move of its own. */
const REPLY_DELAY_MS = 350;
/** How long a wrong move stays on the board before it snaps back. */
const WRONG_SHOW_MS = 450;
const ANIMATION_MS = 200;

const LAST_MOVE: CSSProperties = { backgroundColor: 'rgba(255, 213, 79, 0.5)' };
const SELECTED: CSSProperties = { backgroundColor: 'rgba(31, 95, 208, 0.45)' };
const WRONG: CSSProperties = { backgroundColor: 'rgba(198, 40, 40, 0.6)' };
const QUIET_TARGET = 'radial-gradient(circle, rgba(27, 31, 36, 0.35) 21%, transparent 23%)';
const CAPTURE_TARGET = 'radial-gradient(circle, transparent 76%, rgba(27, 31, 36, 0.35) 78%)';

export function ChessScreen() {
  return (
    <GameShell
      info={CHESS_INFO}
      createSession={(options) => createChessSession(localChessReferee(options))}
      solvedLabel="Solved"
      board={(view) => <Board view={view} />}
      facts={(view) => <Facts view={view} />}
      skip={() => ({
        label: 'Skip puzzle',
        warning: `Counts as ${formatLimit(CHESS_INFO.limit_seconds)}. Click again to skip.`,
        action: { type: 'skip' },
      })}
      outcome={(view) => <Outcome view={view} />}
    />
  );
}

/** A move the player made that the referee has not confirmed, or has refused. */
interface Attempt {
  uci: string;
  wrong: boolean;
}

function Board({ view }: { view: ChessView }) {
  const { session, puzzle, live, playable, finished } = view;
  const confirmed = live.snap.state.moves;

  /** How many confirmed moves are on the board. It trails behind so each move is seen on its own. */
  const [shownCount, setShownCount] = useState(confirmed.length);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [lastWasWrong, setLastWasWrong] = useState(false);

  const shown = Math.min(shownCount, confirmed.length);
  const catchingUp = shown < confirmed.length;

  useEffect(() => {
    if (!catchingUp) {
      return;
    }
    const timer = setTimeout(() => setShownCount((count) => count + 1), REPLY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [catchingUp, shown]);

  useEffect(() => {
    if (attempt === null || !attempt.wrong) {
      return;
    }
    const timer = setTimeout(() => setAttempt(null), WRONG_SHOW_MS);
    return () => clearTimeout(timer);
  }, [attempt]);

  /** The position the referee has confirmed and the board has caught up with. Moves are generated from it. */
  const settled = useMemo(
    () => positionAfter(puzzle.fen, confirmed.slice(0, shown)),
    [puzzle.fen, confirmed, shown],
  );
  /** What is drawn: the settled position, plus the player's own move while it is being judged. */
  const drawnFen = useMemo(() => {
    if (attempt === null) {
      return settled.fen();
    }
    return positionAfter(settled.fen(), [attempt.uci]).fen();
  }, [settled, attempt]);

  const locked = !playable || attempt !== null || catchingUp || promotion !== null;
  const targets = selected === null || locked ? [] : movesFrom(settled, selected);

  const play = async (from: Square, to: Square, piece?: PromotionPiece) => {
    const uci = toUci(from, to, piece);
    const wrongBefore = live.snap.state.wrong_moves;
    setSelected(null);
    setPromotion(null);
    setLastWasWrong(false);
    setAttempt({ uci, wrong: false });
    const reply = await session.send({ type: 'move', move: uci });
    if (reply !== null && reply.accepted) {
      setShownCount((count) => count + 1);
      setAttempt(null);
      return;
    }
    if (reply !== null && reply.state.wrong_moves > wrongBefore) {
      // Keep the wrong move on the board for a moment. An effect above takes it back.
      setLastWasWrong(true);
      setAttempt({ uci, wrong: true });
      return;
    }
    // The move was not sent, or it arrived after the game had ended.
    setAttempt(null);
  };

  const select = (square: Square) => {
    // Clicking one of your own pieces shows where it can go. Clicking anything else clears that.
    const piece = settled.get(square);
    setSelected(piece !== undefined && piece.color === settled.turn() ? square : null);
  };

  /** Starts a move between two squares, asking for the promotion piece first when there is a choice. */
  const tryMove = (from: Square, to: Square): 'played' | 'asked' | 'none' => {
    const options = movesBetween(settled, from, to);
    if (options.length === 0) {
      return 'none';
    }
    if (isPromotion(options)) {
      setSelected(null);
      setPromotion({ from, to });
      return 'asked';
    }
    void play(from, to);
    return 'played';
  };

  const clickSquare = (square: Square) => {
    if (locked) {
      return;
    }
    if (selected !== null && selected !== square && tryMove(selected, square) !== 'none') {
      return;
    }
    select(square);
  };

  const dropPiece = (from: Square, to: Square | null): boolean => {
    if (locked || to === null) {
      return false;
    }
    if (from === to) {
      // A press that barely moved is a click.
      select(from);
      return false;
    }
    return tryMove(from, to) === 'played';
  };

  const squareStyles: Record<string, CSSProperties> = {};
  const lastUci = attempt !== null ? attempt.uci : confirmed[shown - 1];
  if (lastUci !== undefined) {
    const last = parseUci(lastUci);
    const mark = attempt !== null && attempt.wrong ? WRONG : LAST_MOVE;
    squareStyles[last.from] = mark;
    squareStyles[last.to] = mark;
  }
  if (selected !== null && !locked) {
    squareStyles[selected] = SELECTED;
    for (const move of targets) {
      const occupied = settled.get(move.to) !== undefined;
      squareStyles[move.to] = {
        ...squareStyles[move.to],
        backgroundImage: occupied ? CAPTURE_TARGET : QUIET_TARGET,
      };
    }
  }

  const playerColor = puzzle.player === 'white' ? 'w' : 'b';
  const options: ChessboardOptions = {
    id: 'iqmo-chess',
    position: drawnFen,
    boardOrientation: puzzle.player,
    squareStyles,
    animationDurationInMs: ANIMATION_MS,
    allowDragging: !locked,
    allowDrawingArrows: false,
    // A press has to travel a little before it counts as a drag, so a slightly shaky click stays a click.
    dragActivationDistance: 4,
    canDragPiece: ({ piece }) => !locked && piece.pieceType.startsWith(playerColor),
    onSquareClick: ({ square }) => clickSquare(square as Square),
    onPieceDrop: ({ sourceSquare, targetSquare }) =>
      dropPiece(sourceSquare as Square, targetSquare as Square | null),
  };

  const movesLeft = puzzle.mate_in - Math.floor(confirmed.length / 2);
  let message = '';
  if (live.snap.status === 'solved') {
    message = 'Checkmate.';
  } else if (finished) {
    message = 'Not solved.';
  } else if (lastWasWrong) {
    message = `Not that move. +${CHESS_INFO.wrong_move_penalty_seconds}s.`;
  } else if (playable) {
    const side = puzzle.player === 'white' ? 'White' : 'Black';
    message = `${side} to move. Mate in ${movesLeft}.`;
  }

  return (
    <div className={styles.wrap}>
      <div
        className={styles.board}
        data-testid="chess-board"
        data-fen={drawnFen}
        data-start-fen={puzzle.fen}
        data-locked={locked ? 'true' : 'false'}
      >
        <Chessboard options={options} />
      </div>
      <div className={styles.under}>
        {promotion !== null ? (
          <div className={styles.promotion} role="group" aria-label="Choose what the pawn becomes">
            <span>Promote to</span>
            {PROMOTION_PIECES.map((piece) => (
              <button
                key={piece}
                type="button"
                onClick={() => void play(promotion.from, promotion.to, piece)}
              >
                {PROMOTION_NAMES[piece]}
              </button>
            ))}
            <button type="button" className={styles.cancel} onClick={() => setPromotion(null)}>
              Cancel
            </button>
          </div>
        ) : (
          <p
            className={lastWasWrong && !finished ? styles.wrong : styles.message}
            role="status"
            data-testid="chess-message"
          >
            {message}
          </p>
        )}
      </div>
    </div>
  );
}

function Facts({ view }: { view: ChessView }) {
  const { puzzle, live } = view;
  const wrong = live.snap.state.wrong_moves;
  return (
    <dl className={styles.facts}>
      <dt>You play</dt>
      <dd data-testid="chess-side">{puzzle.player === 'white' ? 'White' : 'Black'}</dd>
      <dt>Goal</dt>
      <dd data-testid="chess-goal">Mate in {puzzle.mate_in}</dd>
      <dt>Wrong moves</dt>
      <dd data-testid="wrong-moves" data-over={wrong > 0 ? 'true' : undefined}>
        {wrong}
      </dd>
    </dl>
  );
}

function Outcome({ view }: { view: ChessView }) {
  const wrong = view.live.snap.state.wrong_moves;
  if (view.live.snap.status !== 'solved' || wrong === 0) {
    return null;
  }
  return (
    <p>
      {wrong} wrong {wrong === 1 ? 'move' : 'moves'} along the way.
    </p>
  );
}
