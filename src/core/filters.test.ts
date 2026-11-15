import { describe, expect, it } from 'vitest';
import { CONDITION_LABELS, conditionGroup, matchesFilters, NO_FILTERS, parseKeywords } from './filters';
import { sale } from './testing';

describe('conditionGroup', () => {
  it.each([
    ['Brand New', 'new'],
    ['New with tags', 'new'],
    ['New (Other)', 'openBox'],
    ['Open Box', 'openBox'],
    ['Certified - Refurbished', 'refurbished'],
    ['Seller refurbished', 'refurbished'],
    ['Pre-Owned', 'used'],
    ['Used', 'used'],
    ['Parts Only', 'parts'],
    ['For parts or not working', 'parts'],
    ['Graded', 'unknown'],
    [null, 'unknown'],
  ] as const)('puts %s in the %s group', (text, group) => {
    expect(conditionGroup(text)).toBe(group);
  });
});

describe('parseKeywords', () => {
  it('splits on commas and drops blanks and case', () => {
    expect(parseKeywords(' Box, ,PARTS only ,')).toEqual(['box', 'parts only']);
  });
});

describe('matchesFilters', () => {
  it('drops a title that contains an excluded word', () => {
    const filters = { ...NO_FILTERS, excludeKeywords: ['box'] };
    expect(matchesFilters(sale({ title: 'RTX 3080 BOX only' }), 100, filters)).toBe(false);
  });
  it('does not treat an excluded word as matching inside a longer word', () => {
    const filters = { ...NO_FILTERS, excludeKeywords: ['box'] };
    expect(matchesFilters(sale({ title: 'Xbox Series X console' }), 100, filters)).toBe(true);
  });
  it('requires every include keyword', () => {
    const filters = { ...NO_FILTERS, includeKeywords: ['founders', '10gb'] };
    expect(matchesFilters(sale({ title: 'RTX 3080 Founders Edition 10GB' }), 100, filters)).toBe(true);
    expect(matchesFilters(sale({ title: 'RTX 3080 Founders Edition 12GB' }), 100, filters)).toBe(false);
  });
  it('keeps prices on the range boundaries and drops those outside', () => {
    const filters = { ...NO_FILTERS, minPrice: 150, maxPrice: 900 };
    expect(matchesFilters(sale(), 150, filters)).toBe(true);
    expect(matchesFilters(sale(), 900, filters)).toBe(true);
    expect(matchesFilters(sale(), 149.99, filters)).toBe(false);
    expect(matchesFilters(sale(), 900.01, filters)).toBe(false);
  });
  it('filters by condition group, not exact wording', () => {
    const filters = { ...NO_FILTERS, condition: 'used' as const };
    expect(matchesFilters(sale({ condition: 'Pre-Owned' }), 100, filters)).toBe(true);
    expect(matchesFilters(sale({ condition: 'Brand New' }), 100, filters)).toBe(false);
  });
  it('filters by sale format', () => {
    const filters = { ...NO_FILTERS, format: 'auction' as const };
    expect(matchesFilters(sale({ format: 'auction' }), 100, filters)).toBe(true);
    expect(matchesFilters(sale({ format: 'bestOffer' }), 100, filters)).toBe(false);
  });
});

describe('CONDITION_LABELS', () => {
  it('names every condition group for display', () => {
    expect(CONDITION_LABELS.parts).toBe('For parts');
    expect(CONDITION_LABELS.openBox).toBe('Open box');
  });
});
