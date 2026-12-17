import type { MathOp, MathQuestion } from '@/lib/contract';

/** Every generated question has a positive whole-number answer. */
export function answerOf(question: MathQuestion): number {
  switch (question.op) {
    case '+':
      return question.a + question.b;
    case '-':
      return question.a - question.b;
    case '*':
      return question.a * question.b;
    case '/':
      return question.a / question.b;
  }
}

const SYMBOLS: Record<MathOp, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
};

/** The question as shown to the player, such as `47 + 38`. */
export function formatQuestion(question: MathQuestion): string {
  return `${question.a} ${SYMBOLS[question.op]} ${question.b}`;
}

const SPOKEN: Record<MathOp, string> = {
  '+': 'plus',
  '-': 'minus',
  '*': 'times',
  '/': 'divided by',
};

/** The question in words, for screen readers. */
export function speakQuestion(question: MathQuestion): string {
  return `${question.a} ${SPOKEN[question.op]} ${question.b}`;
}
