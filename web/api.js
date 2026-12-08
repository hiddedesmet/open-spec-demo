import { errorMessage } from './helpers.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(method, path, { actorId, body } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    if (!actorId) {
      throw new ApiError(0, 'Select an employee first');
    }
    headers['X-Employee-Id'] = actorId;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the server');
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new ApiError(response.status, errorMessage(data, response.status));
  }
  return data;
}

export function listEmployees() {
  return request('GET', '/employees');
}

export function listOwnClaims(employeeId) {
  return request('GET', `/claims?employeeId=${encodeURIComponent(employeeId)}`);
}

export function listPendingForManager(managerId) {
  return request(
    'GET',
    `/claims?managerId=${encodeURIComponent(managerId)}&status=pending_manager_approval`,
  );
}

export function submitClaim(actorId, claim) {
  return request('POST', '/claims', { actorId, body: claim });
}

export function decideClaim(actorId, claimId, decision, reason) {
  return request('POST', `/claims/${encodeURIComponent(claimId)}/decision`, {
    actorId,
    body: { decision, reason: reason === '' ? null : reason },
  });
}
