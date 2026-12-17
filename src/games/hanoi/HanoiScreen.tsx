'use client';

import { useState } from 'react';
import type { HanoiAction, HanoiPuzzle, HanoiState } from '@/lib/contract';
import { formatLimit } from '@/lib/format';
import { localHanoiReferee } from '@/local';
import { HANOI_INFO } from '../info';
import { createHanoiSession } from '../sessions';
import { GameShell, type GameView } from '../shell/GameShell';
import styles from './hanoi.module.css';
import { canMove, PEG_COUNT, stackOn, topDisk } from './rules';

type HanoiView = GameView<HanoiPuzzle, HanoiState, HanoiAction>;

export function HanoiScreen() {
  return (
    <GameShell
      info={HANOI_INFO}
      createSession={(options) => createHanoiSession(localHanoiReferee(options))}
      solvedLabel="Solved"
      board={(view) => <Board view={view} />}
      facts={(view) => <Facts view={view} />}
      skip={() => ({
        label: 'Skip puzzle',
        warning: `Counts as ${formatLimit(HANOI_INFO.limit_seconds)}. Click again to skip.`,
        action: { type: 'skip' },
      })}
      outcome={(view) => <Outcome view={view} />}
    />
  );
}

/** Disks are numbered from 1 for people, while the code counts from 0. */
function nameDisks(stack: readonly number[]): string {
  if (stack.length === 0) {
    return 'empty';
  }
  const names = stack.map((disk) => disk + 1);
  return `disks ${names.join(', ')} from the bottom up`;
}

function Disk({ disk, count }: { disk: number; count: number }) {
  // The smallest disk takes 34% of the peg's width and the largest 88%.
  const width = count > 1 ? 34 + (54 * disk) / (count - 1) : 60;
  return (
    <span className={styles.disk} data-disk={disk} style={{ width: `${width}%` }}>
      {disk + 1}
    </span>
  );
}

function Board({ view }: { view: HanoiView }) {
  const { session, live, playable } = view;
  const { disks } = live.snap.state;
  /** The peg whose top disk is lifted, if any. */
  const [held, setHeld] = useState<number | null>(null);
  /** The peg that just refused a disk, so it can shake once. */
  const [refused, setRefused] = useState<number | null>(null);
  const lifted = playable && held !== null ? topDisk(disks, held) : null;

  const click = (peg: number) => {
    if (!playable) {
      return;
    }
    if (held === null || lifted === null) {
      if (topDisk(disks, peg) !== null) {
        setHeld(peg);
      }
      return;
    }
    if (peg === held) {
      // Putting a disk back where it came from is not a move.
      setHeld(null);
      return;
    }
    if (!canMove(disks, held, peg)) {
      setRefused(peg);
      return;
    }
    setHeld(null);
    void session.send({ type: 'move', from: held, to: peg });
  };

  const pegs = [];
  for (let peg = 0; peg < PEG_COUNT; peg++) {
    const isHeld = lifted !== null && held === peg;
    const stack = stackOn(disks, peg).filter((disk) => !isHeld || disk !== lifted);
    const canLand = lifted !== null && held !== null && held !== peg && canMove(disks, held, peg);
    let hint = 'none';
    if (isHeld) {
      hint = 'held';
    } else if (lifted !== null) {
      hint = canLand ? 'open' : 'closed';
    }
    pegs.push(
      <button
        key={peg}
        type="button"
        className={styles.peg}
        data-testid={`peg-${peg}`}
        data-hint={hint}
        data-refused={refused === peg ? 'true' : undefined}
        aria-label={`Peg ${peg + 1}: ${nameDisks(stackOn(disks, peg))}${isHeld ? ', top disk lifted' : ''}`}
        aria-pressed={isHeld}
        disabled={!playable}
        onClick={() => click(peg)}
        onAnimationEnd={() => setRefused(null)}
      >
        <span className={styles.slot}>
          {isHeld && lifted !== null && <Disk disk={lifted} count={disks.length} />}
        </span>
        <span className={styles.tower}>
          <span className={styles.rod} />
          <span className={styles.stack}>
            {stack.map((disk) => (
              <Disk key={disk} disk={disk} count={disks.length} />
            ))}
          </span>
        </span>
        <span className={styles.foot}>{peg + 1}</span>
      </button>,
    );
  }

  return (
    <div className={styles.board} data-testid="hanoi-board" data-disks={disks.join(',')}>
      {pegs}
    </div>
  );
}

/** The target, drawn small. It is a picture, not something to click. */
function Target({ puzzle }: { puzzle: HanoiPuzzle }) {
  const pegs = [];
  const parts = [];
  for (let peg = 0; peg < PEG_COUNT; peg++) {
    const stack = stackOn(puzzle.target, peg);
    parts.push(`peg ${peg + 1} ${nameDisks(stack)}`);
    pegs.push(
      <span key={peg} className={styles.peg}>
        <span className={styles.tower}>
          <span className={styles.rod} />
          <span className={styles.stack}>
            {stack.map((disk) => (
              <Disk key={disk} disk={disk} count={puzzle.target.length} />
            ))}
          </span>
        </span>
        <span className={styles.foot}>{peg + 1}</span>
      </span>,
    );
  }
  return (
    <div
      className={styles.target}
      role="img"
      aria-label={`Target: ${parts.join('; ')}`}
      data-testid="hanoi-target"
      data-disks={puzzle.target.join(',')}
    >
      {pegs}
    </div>
  );
}

function Facts({ view }: { view: HanoiView }) {
  const { puzzle, live } = view;
  const { moves } = live.snap.state;
  const extra = Math.max(0, moves - puzzle.minimum_moves);
  return (
    <div className={styles.facts}>
      <p className={styles.label}>Target</p>
      <Target puzzle={puzzle} />
      <dl className={styles.counts}>
        <dt>Minimum moves</dt>
        <dd data-testid="minimum-moves">{puzzle.minimum_moves}</dd>
        <dt>Your moves</dt>
        <dd data-testid="moves">{moves}</dd>
        <dt>Extra moves</dt>
        <dd data-testid="extra-moves" data-over={extra > 0 ? 'true' : undefined}>
          {extra}
        </dd>
      </dl>
    </div>
  );
}

function Outcome({ view }: { view: HanoiView }) {
  const { puzzle, live } = view;
  const { moves } = live.snap.state;
  if (live.snap.status !== 'solved') {
    return null;
  }
  if (moves === puzzle.minimum_moves) {
    return <p>Solved in the minimum {moves} moves.</p>;
  }
  return (
    <p>
      Solved in {moves} moves, {moves - puzzle.minimum_moves} over the minimum.
    </p>
  );
}
