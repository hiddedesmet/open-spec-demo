import { Router } from 'express';
import {
  CLAIM_DECISIONS,
  DECISION_ERROR_MESSAGES,
  decideClaim,
  type ClaimDecision,
  type DecisionErrorCode,
} from '../domain/claimDecision.ts';
import { requireActor } from './actor.ts';
import type { AppDependencies } from './app.ts';
import { toClaimResponse } from './claimResponse.ts';
import { HttpError } from './errors.ts';

const CLAIM_ID_PATTERN = /^[1-9]\d*$/;

const ERROR_STATUS: Readonly<Record<DecisionErrorCode, number>> = {
  claim_not_found: 404,
  own_claim: 403,
  not_manager: 403,
  not_pending: 409,
};

interface DecisionRequest {
  decision: ClaimDecision;
  reason: string | null;
}

function isClaimDecision(value: unknown): value is ClaimDecision {
  return (CLAIM_DECISIONS as readonly unknown[]).includes(value);
}

function parseDecisionRequest(body: unknown): DecisionRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Request body must be a JSON object');
  }
  const { decision, reason } = body as Record<string, unknown>;
  if (!isClaimDecision(decision)) {
    throw new HttpError(400, 'decision must be "approve" or "reject"');
  }
  if (reason !== undefined && reason !== null && typeof reason !== 'string') {
    throw new HttpError(400, 'reason must be a string or null');
  }
  const trimmed = typeof reason === 'string' ? reason.trim() : '';
  return { decision, reason: trimmed === '' ? null : trimmed };
}

function parseClaimId(raw: string): number | undefined {
  if (!CLAIM_ID_PATTERN.test(raw)) {
    return undefined;
  }
  const id = Number(raw);
  return Number.isSafeInteger(id) ? id : undefined;
}

// Manager decision route (POST /claims/:id/decision).
export function createDecisionRoutes(deps: AppDependencies): Router {
  const router = Router();

  router.post('/claims/:id/decision', (req, res) => {
    const actor = requireActor(req, deps.employees);
    const { decision, reason } = parseDecisionRequest(req.body);
    const claimId = parseClaimId(req.params.id);
    if (claimId === undefined) {
      throw new HttpError(404, DECISION_ERROR_MESSAGES.claim_not_found);
    }

    const result = decideClaim(deps, { claimId, actorId: actor.id, decision, reason });
    if (!result.ok) {
      throw new HttpError(ERROR_STATUS[result.error], result.message);
    }
    res.status(200).json(toClaimResponse(result.claim));
  });

  return router;
}
