import { secondsUsed } from '@/lib/anchored';
import { type Rng, randomInt, shuffled } from '@/lib/random';
import type { LocalGame } from '@/lib/referee';
import {
  applyMath,
  initialMath,
  MATH_RULES,
  questionElapsed,
  settleMath,
  wireMath,
} from './engine';
import type { MathAction, MathOp, MathPuzzle, MathQuestion, MathState } from './types';

/** How many questions of each kind a puzzle has. */
const MIX: Record<MathOp, number> = { '+': 3, '-': 3, '*': 2, '/': 2 };

function makeQuestion(rng: Rng, op: MathOp): MathQuestion {
  if (op === '+' || op === '-') {
    const first = randomInt(rng, 2, 100);
    const second = randomInt(rng, 2, 100);
    if (op === '+') {
      return { a: first, op, b: second };
    }
    // Subtraction is an addition in reverse, so the answer is always positive.
    return { a: first + second, op, b: first };
  }
  const small = randomInt(rng, 2, 12);
  const large = randomInt(rng, 2, 100);
  if (op === '*') {
    return rng() < 0.5 ? { a: small, op, b: large } : { a: large, op, b: small };
  }
  // Division is a multiplication in reverse, so the answer is always whole.
  return { a: small * large, op, b: small };
}

/** Ten questions in a random order: 3 additions, 3 subtractions, 2 multiplications and 2 divisions. */
export function generateMathPuzzle(rng: Rng): MathPuzzle {
  const questions: MathQuestion[] = [];
  const seen = new Set<string>();
  for (const op of Object.keys(MIX) as MathOp[]) {
    let made = 0;
    while (made < MIX[op]) {
      const question = makeQuestion(rng, op);
      const key = `${question.a}${question.op}${question.b}`;
      if (!seen.has(key)) {
        seen.add(key);
        questions.push(question);
        made += 1;
      }
    }
  }
  return { game: 'math', questions: shuffled(rng, questions) };
}

export function localMathGame(rng: Rng): LocalGame<MathPuzzle, MathState, MathAction> {
  const puzzle = generateMathPuzzle(rng);
  const rules = MATH_RULES;
  return {
    puzzle,
    // The mix of questions never changes, so neither does the estimate.
    estimate: { seconds: 45, spread: 0.35 },
    initial: initialMath(),
    settle: (live, now) => settleMath(puzzle, rules, live, now),
    apply: (live, action, now) => applyMath(puzzle, rules, live, action, now),
    view: (live, now) =>
      wireMath({
        ...live.snap,
        seconds: secondsUsed(live, now),
        state: { ...live.snap.state, question_elapsed: questionElapsed(live, now) },
      }),
  };
}
