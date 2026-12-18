import styles from './challenge.module.css';

/**
 * A picture of where a score sits on the scale: an ideal bell curve, 100 in the middle, 15 points a step.
 * It is not drawn from the day's real results.
 */

const LOWEST = 40;
const HIGHEST = 160;
const MIDDLE = 100;
const STEP = 15;
const POINTS = 61;

export interface CurveShape {
  /** The outline of the curve, as an SVG path. */
  line: string;
  /** The filled area left of the score, as an SVG path. */
  below: string;
  /** Where the marker stands. */
  marker: { x: number; y: number };
  /** Where the ticks on the baseline go, every 15 points. */
  ticks: number[];
  /** Where the middle, 100, is. */
  middle: number;
}

/** Everything that places the curve and the marker, in a box `width` by `height`. */
export function curveShape(score: number, width: number, height: number): CurveShape {
  const top = 4;
  const base = height - 1;
  const x = (value: number) => ((value - LOWEST) / (HIGHEST - LOWEST)) * width;
  const y = (value: number) => {
    const z = (value - MIDDLE) / STEP;
    return base - Math.exp(-(z * z) / 2) * (base - top);
  };
  const at = Math.min(HIGHEST, Math.max(LOWEST, score));

  const line: string[] = [];
  const below: string[] = [`M0 ${base}`];
  for (let index = 0; index < POINTS; index++) {
    const value = LOWEST + ((HIGHEST - LOWEST) * index) / (POINTS - 1);
    line.push(`${index === 0 ? 'M' : 'L'}${round(x(value))} ${round(y(value))}`);
    if (value < at) {
      below.push(`L${round(x(value))} ${round(y(value))}`);
    }
  }
  below.push(`L${round(x(at))} ${round(y(at))}`, `L${round(x(at))} ${base}`, 'Z');

  const ticks: number[] = [];
  for (let value = MIDDLE - 4 * STEP; value <= HIGHEST; value += STEP) {
    if (value >= LOWEST) {
      ticks.push(round(x(value)));
    }
  }
  return {
    line: line.join(' '),
    below: below.join(' '),
    marker: { x: round(x(at)), y: round(y(at)) },
    ticks,
    middle: round(x(MIDDLE)),
  };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

interface ScoreCurveProps {
  score: number;
  width: number;
  height: number;
  /** Shows "100" under the middle, for the larger curve. */
  labelled?: boolean;
  testId: string;
}

export function ScoreCurve({ score, width, height, labelled = false, testId }: ScoreCurveProps) {
  const shape = curveShape(score, width, height);
  const labelRoom = labelled ? 16 : 0;
  return (
    <svg
      className={styles.curve}
      width={width}
      height={height + labelRoom}
      viewBox={`0 0 ${width} ${height + labelRoom}`}
      role="img"
      aria-label={`Score ${score} on a bell curve where 100 is average`}
      data-testid={testId}
    >
      <path className={styles.curveBelow} d={shape.below} />
      <path className={styles.curveLine} d={shape.line} />
      <line className={styles.curveBase} x1={0} x2={width} y1={height - 0.5} y2={height - 0.5} />
      {shape.ticks.map((tick) => (
        <line
          key={tick}
          className={styles.curveBase}
          x1={tick}
          x2={tick}
          y1={height - 4}
          y2={height}
        />
      ))}
      <line
        className={styles.curveMarker}
        x1={shape.marker.x}
        x2={shape.marker.x}
        y1={shape.marker.y}
        y2={height}
      />
      <circle className={styles.curveDot} cx={shape.marker.x} cy={shape.marker.y} r={3.5} />
      {labelled && (
        <text className={styles.curveLabel} x={shape.middle} y={height + 13} textAnchor="middle">
          100
        </text>
      )}
    </svg>
  );
}
