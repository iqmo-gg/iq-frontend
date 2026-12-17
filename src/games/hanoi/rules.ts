/**
 * Tower of Hanoi positions.
 * A position lists the peg (0, 1 or 2) of each disk, from smallest to largest.
 * Disk 0 is the smallest.
 */

export const PEG_COUNT = 3;

export interface HanoiMove {
  from: number;
  to: number;
}

function isPeg(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < PEG_COUNT;
}

/** The smallest disk on a peg, which is the only one that can move. Null when the peg is empty. */
export function topDisk(disks: readonly number[], peg: number): number | null {
  const index = disks.indexOf(peg);
  return index === -1 ? null : index;
}

/** The disks on a peg from the bottom up, so largest first. */
export function stackOn(disks: readonly number[], peg: number): number[] {
  const stack: number[] = [];
  for (let disk = disks.length - 1; disk >= 0; disk--) {
    if (disks[disk] === peg) {
      stack.push(disk);
    }
  }
  return stack;
}

/** A move is legal when the source peg has a disk and it would not land on a smaller one. */
export function canMove(disks: readonly number[], from: number, to: number): boolean {
  if (!isPeg(from) || !isPeg(to) || from === to) {
    return false;
  }
  const moving = topDisk(disks, from);
  if (moving === null) {
    return false;
  }
  const landing = topDisk(disks, to);
  return landing === null || landing > moving;
}

/** Returns the position after a legal move. */
export function moveDisk(disks: readonly number[], from: number, to: number): number[] {
  const moving = topDisk(disks, from);
  if (moving === null || !canMove(disks, from, to)) {
    throw new Error(`Illegal Hanoi move from peg ${from} to peg ${to}`);
  }
  const next = [...disks];
  next[moving] = to;
  return next;
}

export function samePosition(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

export function legalMoves(disks: readonly number[]): HanoiMove[] {
  const moves: HanoiMove[] = [];
  for (let from = 0; from < PEG_COUNT; from++) {
    for (let to = 0; to < PEG_COUNT; to++) {
      if (canMove(disks, from, to)) {
        moves.push({ from, to });
      }
    }
  }
  return moves;
}

function keyOf(disks: readonly number[]): string {
  return disks.join('');
}

/**
 * The fewest moves from every reachable position to `start`, by breadth-first search.
 * With 4 disks there are only 81 positions, so this is instant.
 */
export function distancesFrom(start: readonly number[]): Map<string, number> {
  const distances = new Map<string, number>([[keyOf(start), 0]]);
  const queue: number[][] = [[...start]];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head] as number[];
    const distance = distances.get(keyOf(current)) as number;
    for (const move of legalMoves(current)) {
      const next = moveDisk(current, move.from, move.to);
      const key = keyOf(next);
      if (!distances.has(key)) {
        distances.set(key, distance + 1);
        queue.push(next);
      }
    }
  }
  return distances;
}

/** The fewest moves that turn `start` into `target`. */
export function minimumMoves(start: readonly number[], target: readonly number[]): number {
  const distance = distancesFrom(start).get(keyOf(target));
  if (distance === undefined) {
    throw new Error('The target cannot be reached from the start');
  }
  return distance;
}

/** One shortest list of moves from `start` to `target`. */
export function shortestPath(start: readonly number[], target: readonly number[]): HanoiMove[] {
  const toTarget = distancesFrom(target);
  const path: HanoiMove[] = [];
  let current = [...start];
  let remaining = toTarget.get(keyOf(current));
  if (remaining === undefined) {
    throw new Error('The target cannot be reached from the start');
  }
  while (remaining > 0) {
    let advanced = false;
    for (const move of legalMoves(current)) {
      const next = moveDisk(current, move.from, move.to);
      if (toTarget.get(keyOf(next)) === remaining - 1) {
        path.push(move);
        current = next;
        remaining -= 1;
        advanced = true;
        break;
      }
    }
    if (!advanced) {
      throw new Error('No shorter position found, which should be impossible');
    }
  }
  return path;
}

/** Every position of `diskCount` disks. */
export function allPositions(diskCount: number): number[][] {
  let positions: number[][] = [[]];
  for (let disk = 0; disk < diskCount; disk++) {
    const grown: number[][] = [];
    for (const position of positions) {
      for (let peg = 0; peg < PEG_COUNT; peg++) {
        grown.push([...position, peg]);
      }
    }
    positions = grown;
  }
  return positions;
}
