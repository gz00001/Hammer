import { describe, expect, it } from 'vitest';
import { breakEvenPrice, profit } from './profit';

const inputs = { feeRate: 0.13, otherRate: 0, fixedFee: 0.4, shippingCost: 12, itemCost: 300 };

describe('profit', () => {
  it('is sale price less percentage costs, fixed fee, shipping and purchase cost', () => {
    // 400 * 0.87 - 0.4 - 12 - 300
    expect(profit(400, inputs)).toBeCloseTo(35.6, 10);
  });
  it('charges the second percentage on the sale price too', () => {
    // 400 * (1 - 0.13 - 0.07) - 312.4
    expect(profit(400, { ...inputs, otherRate: 0.07 })).toBeCloseTo(7.6, 10);
  });
});

describe('breakEvenPrice', () => {
  it('is the sale price at which profit is zero', () => {
    // 312.4 / 0.87
    expect(breakEvenPrice(inputs)).toBeCloseTo(359.0805, 4);
  });
  it('is null when percentage costs take the whole sale', () => {
    expect(breakEvenPrice({ ...inputs, feeRate: 0.6, otherRate: 0.4 })).toBeNull();
  });
});
