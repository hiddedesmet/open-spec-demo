const EUR_AMOUNT_PATTERN = /^-?\d+(\.\d{1,2})?$/;
const MAX_SAFE_CENTS = BigInt(Number.MAX_SAFE_INTEGER);

export type EurParseResult =
  | { ok: true; cents: number }
  | { ok: false; error: 'format' | 'range' };

/**
 * Converts an EUR amount, given as a JSON number or a decimal string with at
 * most two decimal places, to integer cents. The conversion works on the
 * decimal text, so no floating-point arithmetic is involved. Numbers are read
 * through `String(n)`, which means exponent notation (e.g. `1e21`) is rejected.
 */
export function parseEurToCents(value: unknown): EurParseResult {
  let text: string;
  if (typeof value === 'number') {
    text = String(value);
  } else if (typeof value === 'string') {
    text = value;
  } else {
    return { ok: false, error: 'format' };
  }

  if (!EUR_AMOUNT_PATTERN.test(text)) {
    return { ok: false, error: 'format' };
  }

  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;
  const [whole = '', fraction = ''] = unsigned.split('.');
  const magnitude = BigInt(whole + fraction.padEnd(2, '0'));

  if (magnitude > MAX_SAFE_CENTS) {
    return { ok: false, error: 'range' };
  }
  if (magnitude === 0n) {
    return { ok: true, cents: 0 };
  }
  const cents = Number(magnitude);
  return { ok: true, cents: negative ? -cents : cents };
}
