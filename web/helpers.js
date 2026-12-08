// Pure UI helpers (no DOM access) so they can be unit-tested with vitest.

export const STATUS_LABELS = Object.freeze({
  approved: 'Approved',
  rejected: 'Rejected',
  pending_manager_approval: 'Pending manager approval',
});

const eurFormatter = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

/** Formats a EUR amount (number of euros) as e.g. "€1,234.50". */
export function formatMoney(amountEur) {
  return eurFormatter.format(Number(amountEur));
}

/** Human-readable label for a claim status; unknown statuses are returned as-is. */
export function formatStatus(status) {
  return Object.hasOwn(STATUS_LABELS, status) ? STATUS_LABELS[status] : String(status);
}

/** Formats an ISO timestamp for display; invalid input is returned unchanged. */
export function formatTimestamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return String(iso);
  }
  return date.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

/** True when any employee in the directory reports to `employeeId`. */
export function isManager(employees, employeeId) {
  return Boolean(employeeId) && employees.some((employee) => employee.managerId === employeeId);
}

/** Returns a copy of the claims sorted newest first (by createdAt, then id). */
export function sortNewestFirst(claims) {
  return [...claims].sort((a, b) => {
    const byTime = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return byTime !== 0 && !Number.isNaN(byTime) ? byTime : b.id - a.id;
  });
}

/** Picks the message to show for a failed API response body. */
export function errorMessage(body, status) {
  if (body && typeof body === 'object' && typeof body.error === 'string' && body.error !== '') {
    return body.error;
  }
  return `Request failed (HTTP ${status})`;
}
