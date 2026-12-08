import express, { type Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { ClaimRepository } from '../repositories/claimRepository.ts';
import { EmployeeRepository } from '../repositories/employeeRepository.ts';
import { createClaimRoutes } from './claimRoutes.ts';
import { createDecisionRoutes } from './decisionRoutes.ts';
import { errorHandler, notFoundHandler } from './errors.ts';

export interface AppDependencies {
  db: DatabaseSync;
  employees: EmployeeRepository;
  claims: ClaimRepository;
}

export function createApp(db: DatabaseSync): Express {
  const deps: AppDependencies = {
    db,
    employees: new EmployeeRepository(db),
    claims: new ClaimRepository(db),
  };

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(express.static(fileURLToPath(new URL('../../web/', import.meta.url))));
  app.use(createClaimRoutes(deps));
  app.use(createDecisionRoutes(deps));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
