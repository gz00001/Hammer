import { describe, expect, it } from 'vitest';
import { dateTicks, niceTicks } from './chartScale';

describe('niceTicks', () => {
  it('uses round steps that cover the whole range', () => {
    expect(niceTicks(0, 100, 5)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(385, 440, 5)).toEqual([380, 400, 420, 440]);
    expect(niceTicks(103, 187, 4)).toEqual([100, 150, 200]);
  });
  it('handles prices below one without floating-point noise', () => {
    expect(niceTicks(0.12, 0.47, 4)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
  });
  it('still gives a usable axis when every price is the same', () => {
    const ticks = niceTicks(50, 50, 5);
    expect(ticks[0]).toBeLessThan(50);
    expect(ticks[ticks.length - 1]).toBeGreaterThan(50);
  });
});

describe('dateTicks', () => {
  it('spaces ticks by whole weeks once days would crowd the axis', () => {
    expect(dateTicks(0, 90, 7)).toEqual([0, 14, 28, 42, 56, 70, 84]);
  });
  it('marks every day of a short range', () => {
    expect(dateTicks(10, 13, 7)).toEqual([10, 11, 12, 13]);
  });
});
