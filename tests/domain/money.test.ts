import { describe, expect, it } from 'vitest';
import { parseEurToCents } from '../../src/domain/money.ts';

describe('parseEurToCents', () => {
  it.each([
    [25, 2500],
    [25.5, 2550],
    ['25.10', 2510],
    ['25', 2500],
    [0.01, 1],
    [0.1, 10],
    [19.99, 1999],
    [50.01, 5001],
    [-5, -500],
    ['-0.01', -1],
    [0, 0],
  ])('converts %j to %i cents', (input, cents) => {
    expect(parseEurToCents(input)).toEqual({ ok: true, cents });
  });

  it('normalizes negative zero to zero', () => {
    expect(parseEurToCents(-0)).toEqual({ ok: true, cents: 0 });
    expect(parseEurToCents('-0.00')).toEqual({ ok: true, cents: 0 });
    expect(Object.is((parseEurToCents('-0') as { cents: number }).cents, 0)).toBe(true);
  });

  it.each([
    ['more than two decimals (number)', 10.123],
    ['more than two decimals (string)', '10.123'],
    ['exponent notation (large)', 1e21],
    ['exponent notation (small)', 1e-7],
    ['exponent notation (string)', '1e3'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['non-numeric string', 'abc'],
    ['empty string', ''],
    ['padded string', ' 25'],
    ['trailing dot', '25.'],
    ['leading dot', '.5'],
    ['plus sign', '+5'],
    ['comma decimal separator', '25,50'],
    ['boolean', true],
    ['null', null],
    ['undefined', undefined],
    ['object', { amount: 25 }],
  ])('rejects %s', (_label, input) => {
    expect(parseEurToCents(input)).toEqual({ ok: false, error: 'format' });
  });

  it('rejects amounts whose cents are not a safe integer', () => {
    expect(parseEurToCents('90071992547409.92')).toEqual({ ok: false, error: 'range' });
    expect(parseEurToCents('-90071992547409.92')).toEqual({ ok: false, error: 'range' });
    expect(parseEurToCents(123456789012345680000)).toEqual({ ok: false, error: 'range' });
    expect(parseEurToCents('90071992547409.91')).toEqual({
      ok: true,
      cents: Number.MAX_SAFE_INTEGER,
    });
  });
});
