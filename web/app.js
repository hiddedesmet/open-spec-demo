import * as api from './api.js';
import {
  formatMoney,
  formatStatus,
  formatTimestamp,
  isManager,
  sortNewestFirst,
} from './helpers.js';

const STORAGE_KEY = 'expense-claims.employeeId';

const state = {
  employees: [],
  actorId: null,
  // Incremented on employee change so responses for a previous employee are ignored.
  generation: 0,
};

const $ = (id) => document.getElementById(id);

function showMessage(element, text, { error = false } = {}) {
  element.textContent = text;
  element.classList.toggle('error', error);
  element.hidden = text === '';
}

function cell(content) {
  const td = document.createElement('td');
  if (content instanceof Node) {
    td.append(content);
  } else {
    td.textContent = content;
  }
  return td;
}

function statusBadge(status) {
  const span = document.createElement('span');
  span.className = `badge ${status}`;
  span.textContent = formatStatus(status);
  return span;
}

function employeeName(id) {
  return state.employees.find((employee) => employee.id === id)?.name ?? id;
}

function readStoredEmployee() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeEmployee(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage may be unavailable (e.g. private mode); selection then lasts for this page only.
  }
}

// --- Employee selection ---------------------------------------------------

function renderEmployeeSelect() {
  const select = $('employee-select');
  select.replaceChildren(
    ...state.employees.map((employee) => {
      const option = document.createElement('option');
      option.value = employee.id;
      option.textContent = employee.name;
      return option;
    }),
  );
  select.value = state.actorId ?? '';
  select.disabled = state.employees.length === 0;
}

function selectEmployee(id) {
  state.actorId = id;
  state.generation += 1;
  storeEmployee(id);
  showMessage($('submit-message'), '');
  showMessage($('approvals-message'), '');
  void refreshOwnClaims();
  void refreshApprovals();
}

// --- Submission -----------------------------------------------------------

async function handleSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const message = $('submit-message');
  const actorId = state.actorId;

  const claim = {
    amountEur: $('claim-amount').value.trim(),
    description: $('claim-description').value,
    receiptAttached: $('claim-receipt').checked,
  };

  button.disabled = true;
  try {
    const created = await api.submitClaim(actorId, claim);
    let text = `Claim #${created.id} (${formatMoney(created.amountEur)}): ${formatStatus(created.status)}`;
    if (created.rejectionReason) {
      text += ` — ${created.rejectionReason}`;
    }
    showMessage(message, text, { error: created.status === 'rejected' });
    form.reset();
  } catch (error) {
    // Inputs are intentionally left untouched so the user can correct them.
    showMessage(message, error.message, { error: true });
  } finally {
    button.disabled = false;
    if (actorId === state.actorId) {
      void refreshOwnClaims();
    }
  }
}

// --- My claims ------------------------------------------------------------

async function refreshOwnClaims() {
  const generation = state.generation;
  const body = $('my-claims-body');
  const empty = $('my-claims-empty');
  const message = $('my-claims-message');
  if (!state.actorId) {
    body.replaceChildren();
    empty.hidden = false;
    return;
  }
  try {
    const claims = await api.listOwnClaims(state.actorId);
    if (generation !== state.generation) return;
    showMessage(message, '');
    body.replaceChildren(
      ...sortNewestFirst(claims).map((claim) => {
        const row = document.createElement('tr');
        row.append(
          cell(formatTimestamp(claim.createdAt)),
          cell(formatMoney(claim.amountEur)),
          cell(claim.description),
          cell(claim.receiptAttached ? 'Yes' : 'No'),
          cell(statusBadge(claim.status)),
          cell(claim.rejectionReason ?? '—'),
        );
        return row;
      }),
    );
    empty.hidden = claims.length > 0;
  } catch (error) {
    if (generation !== state.generation) return;
    showMessage(message, error.message, { error: true });
  }
}

// --- Manager approvals ----------------------------------------------------

function decisionControls(claim) {
  const wrapper = document.createElement('div');
  wrapper.className = 'decision';

  const reason = document.createElement('input');
  reason.type = 'text';
  reason.placeholder = 'Reason (optional)';
  reason.setAttribute('aria-label', `Reason for claim #${claim.id}`);

  const approve = document.createElement('button');
  approve.type = 'button';
  approve.textContent = 'Approve';

  const reject = document.createElement('button');
  reject.type = 'button';
  reject.className = 'secondary';
  reject.textContent = 'Reject';

  const decide = async (decision) => {
    approve.disabled = true;
    reject.disabled = true;
    await handleDecision(claim, decision, reason.value.trim());
  };
  approve.addEventListener('click', () => void decide('approve'));
  reject.addEventListener('click', () => void decide('reject'));

  wrapper.append(reason, approve, reject);
  return wrapper;
}

async function handleDecision(claim, decision, reason) {
  const message = $('approvals-message');
  const actorId = state.actorId;
  try {
    const decided = await api.decideClaim(actorId, claim.id, decision, reason);
    let text = `Claim #${decided.id} by ${employeeName(decided.employeeId)}: ${formatStatus(decided.status)}`;
    if (decided.rejectionReason) {
      text += ` — ${decided.rejectionReason}`;
    }
    showMessage(message, text);
  } catch (error) {
    showMessage(message, error.message, { error: true });
  } finally {
    if (actorId === state.actorId) {
      void refreshApprovals();
    }
  }
}

async function refreshApprovals() {
  const generation = state.generation;
  const section = $('approvals');
  const managerId = state.actorId;
  if (!isManager(state.employees, managerId)) {
    section.hidden = true;
    $('approvals-body').replaceChildren();
    return;
  }
  section.hidden = false;
  try {
    const claims = await api.listPendingForManager(managerId);
    if (generation !== state.generation) return;
    $('approvals-body').replaceChildren(
      ...sortNewestFirst(claims).map((claim) => {
        const row = document.createElement('tr');
        row.append(
          cell(formatTimestamp(claim.createdAt)),
          cell(employeeName(claim.employeeId)),
          cell(formatMoney(claim.amountEur)),
          cell(claim.description),
          cell(claim.receiptAttached ? 'Yes' : 'No'),
          cell(decisionControls(claim)),
        );
        return row;
      }),
    );
    $('approvals-empty').hidden = claims.length > 0;
  } catch (error) {
    if (generation !== state.generation) return;
    showMessage($('approvals-message'), error.message, { error: true });
  }
}

// --- Startup --------------------------------------------------------------

async function init() {
  $('claim-form').addEventListener('submit', handleSubmit);
  $('employee-select').addEventListener('change', (event) => selectEmployee(event.target.value));

  try {
    state.employees = await api.listEmployees();
  } catch (error) {
    showMessage($('global-message'), `Could not load employees: ${error.message}`, { error: true });
    return;
  }

  const stored = readStoredEmployee();
  const initial = state.employees.some((employee) => employee.id === stored)
    ? stored
    : state.employees[0]?.id ?? null;
  state.actorId = initial;
  renderEmployeeSelect();
  if (initial) {
    selectEmployee(initial);
  }
}

void init();
