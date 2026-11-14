export interface ProfitInputs {
  /** eBay fee as a fraction of the sale price, for example 0.136. */
  feeRate: number;
  /** Any other percentage cost on the sale price (tax, promoted listing), as a fraction. */
  otherRate: number;
  /** Fixed per-order fee. */
  fixedFee: number;
  /** Shipping the seller pays. */
  shippingCost: number;
  /** What the seller paid for the item. */
  itemCost: number;
}

/** profit = P * (1 - f - t) - F - S - C */
export function profit(salePrice: number, inputs: ProfitInputs): number {
  return (
    salePrice * (1 - inputs.feeRate - inputs.otherRate) -
    inputs.fixedFee -
    inputs.shippingCost -
    inputs.itemCost
  );
}

/** The sale price at which profit is zero, or null when percentage costs reach 100 percent. */
export function breakEvenPrice(inputs: ProfitInputs): number | null {
  const kept = 1 - inputs.feeRate - inputs.otherRate;
  if (kept <= 0) return null;
  return (inputs.fixedFee + inputs.shippingCost + inputs.itemCost) / kept;
}
