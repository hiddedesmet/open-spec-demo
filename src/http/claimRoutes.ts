import { Router } from 'express';
import { submitClaim } from '../domain/claimSubmission.ts';
import { parseEurToCents } from '../domain/money.ts';
import type { AppDependencies } from './app.ts';
import { requireActor } from './actor.ts';
import { toClaimResponse } from './claimResponse.ts';
import { HttpError } from './errors.ts';

const CLAIM_ID_PATTERN = /^[1-9]\d*$/;

interface SubmissionFields {
  amountCents: number;
  description: string;
  receiptAttached: boolean;
}

function badRequest(message: string): HttpError {
  return new HttpError(400, message);
}

function parseSubmissionBody(body: unknown): SubmissionFields {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Request body must be a JSON object');
  }
  const fields = body as Record<string, unknown>;

  if (fields.amountEur === undefined) {
    throw badRequest('amountEur is required');
  }
  const amount = parseEurToCents(fields.amountEur);
  if (!amount.ok) {
    throw badRequest(
      amount.error === 'range'
        ? 'amountEur is out of range'
        : 'amountEur must be a number or a decimal string with at most two decimal places',
    );
  }

  if (fields.description === undefined) {
    throw badRequest('description is required');
  }
  if (typeof fields.description !== 'string' || fields.description.trim() === '') {
    throw badRequest('description must be a non-empty string');
  }

  if (fields.receiptAttached === undefined) {
    throw badRequest('receiptAttached is required');
  }
  if (typeof fields.receiptAttached !== 'boolean') {
    throw badRequest('receiptAttached must be a boolean');
  }

  return {
    amountCents: amount.cents,
    description: fields.description.trim(),
    receiptAttached: fields.receiptAttached,
  };
}

function parseClaimId(raw: string): number | undefined {
  if (!CLAIM_ID_PATTERN.test(raw)) {
    return undefined;
  }
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : undefined;
}

// Submission (POST /claims) and retrieval (GET /claims/:id) routes.
export function createClaimRoutes(deps: AppDependencies): Router {
  const router = Router();

  router.post('/claims', (req, res) => {
    const actor = requireActor(req, deps.employees);
    const fields = parseSubmissionBody(req.body);
    const claim = submitClaim(deps.claims, { employeeId: actor.id, ...fields });
    res.status(201).location(`/claims/${claim.id}`).json(toClaimResponse(claim));
  });

  router.get('/claims/:id', (req, res) => {
    const id = parseClaimId(req.params.id);
    const claim = id === undefined ? undefined : deps.claims.findById(id);
    if (!claim) {
      throw new HttpError(404, 'Claim not found');
    }
    res.json(toClaimResponse(claim));
  });

  return router;
}
