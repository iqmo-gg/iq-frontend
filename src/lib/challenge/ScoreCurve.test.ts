import { describe, expect, it } from 'vitest';
import { curveShape } from './ScoreCurve';

const WIDTH = 120;
const HEIGHT = 48;

describe('curveShape', () => {
  it('puts the marker in the middle for 100 and to the left for 85', () => {
    expect(curveShape(100, WIDTH, HEIGHT).marker.x).toBe(WIDTH / 2);
    expect(curveShape(85, WIDTH, HEIGHT).marker.x).toBeLessThan(WIDTH / 2);
  });

  it('puts the marker on the curve', () => {
    for (const score of [70, 100, 130]) {
      const { marker, line } = curveShape(score, WIDTH, HEIGHT);
      expect(line).toContain(`${marker.x} ${marker.y}`);
    }
  });

  it('keeps the marker at the edge for a score off the scale', () => {
    expect(curveShape(20, WIDTH, HEIGHT).marker.x).toBe(0);
    expect(curveShape(200, WIDTH, HEIGHT).marker.x).toBe(WIDTH);
  });
});
