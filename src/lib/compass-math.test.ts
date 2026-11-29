import { describe, expect, it } from 'vitest';
import { headingFromOrientation } from './compass-math';

const close = (a: number, b: number) => {
  const d = Math.abs(((a - b + 540) % 360) - 180);
  expect(d).toBeLessThan(0.5);
};

describe('headingFromOrientation (W3C DeviceOrientation, alpha counter-clockwise)', () => {
  it('flat phone: top edge to north gives 0, alpha 90 gives west (270), alpha 270 gives east (90)', () => {
    close(headingFromOrientation(0, 0, 0), 0);
    close(headingFromOrientation(90, 0, 0), 270);
    close(headingFromOrientation(180, 0, 0), 180);
    close(headingFromOrientation(270, 0, 0), 90);
  });
  it('upright phone (beta 90): follows the back of the phone', () => {
    close(headingFromOrientation(0, 90, 0), 0);
    close(headingFromOrientation(90, 90, 0), 270);
    close(headingFromOrientation(270, 90, 0), 90);
  });
  it('small tilt while flat does not shift the heading', () => {
    close(headingFromOrientation(90, 10, -8), 270);
    close(headingFromOrientation(30, -12, 6), 330);
  });
});
