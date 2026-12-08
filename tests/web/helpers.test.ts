import { describe, expect, it } from 'vitest';
import {
  errorMessage,
  formatMoney,
  formatStatus,
  isManager,
  sortNewestFirst,
} from '../../web/helpers.js';

const employees = [
  { id: 'carol', managerId: null },
  { id: 'alice', managerId: 'carol' },
  { id: 'bob', managerId: 'alice' },
];

describe('web helpers', () => {
  it('formats EUR amounts with two decimals', () => {
    expect(formatMoney(30)).toBe('€30.00');
    expect(formatMoney(1234.5)).toBe('€1,234.50');
  });

  it('maps claim statuses to labels and passes unknown statuses through', () => {
    expect(formatStatus('approved')).toBe('Approved');
    expect(formatStatus('rejected')).toBe('Rejected');
    expect(formatStatus('pending_manager_approval')).toBe('Pending manager approval');
    expect(formatStatus('mystery')).toBe('mystery');
  });

  it('detects managers from the employee directory', () => {
    expect(isManager(employees, 'alice')).toBe(true);
    expect(isManager(employees, 'carol')).toBe(true);
    expect(isManager(employees, 'bob')).toBe(false);
    expect(isManager(employees, null)).toBe(false);
  });

  it('sorts claims newest first, falling back to id for equal timestamps', () => {
    const sorted = sortNewestFirst([
      { id: 1, createdAt: '2026-01-01T10:00:00.000Z' },
      { id: 3, createdAt: '2026-01-02T10:00:00.000Z' },
      { id: 2, createdAt: '2026-01-02T10:00:00.000Z' },
    ]);
    expect(sorted.map((claim) => claim.id)).toEqual([3, 2, 1]);
  });

  it('uses the API error message when present', () => {
    expect(errorMessage({ error: 'amountEur is required' }, 400)).toBe('amountEur is required');
    expect(errorMessage(null, 502)).toBe('Request failed (HTTP 502)');
  });
});
