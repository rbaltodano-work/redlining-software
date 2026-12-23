import { expect, it } from 'vitest';
import { toMs } from '../src/motion.ts';

it('reads a duration as written, and as the build shortens it', () => {
  expect(toMs('560ms')).toBe(560);
  expect(toMs(' 560ms ')).toBe(560);
  expect(toMs('.56s')).toBeCloseTo(560);
  expect(toMs('0.2s')).toBeCloseTo(200);
  expect(toMs('2.4s')).toBeCloseTo(2400);
});

it('is 0 with motion reduced, or no token', () => {
  expect(toMs('0ms')).toBe(0);
  expect(toMs('0s')).toBe(0);
  expect(toMs('')).toBe(0);
});
