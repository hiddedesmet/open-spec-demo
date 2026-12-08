import type { Request } from 'express';
import type { Employee, EmployeeRepository } from '../repositories/employeeRepository.ts';
import { HttpError } from './errors.ts';

export const EMPLOYEE_ID_HEADER = 'X-Employee-Id';

/**
 * Resolves the acting employee from the `X-Employee-Id` header. A missing or
 * unknown employee is an unknown write actor and results in 403.
 */
export function requireActor(req: Request, employees: EmployeeRepository): Employee {
  const employeeId = req.get(EMPLOYEE_ID_HEADER)?.trim();
  if (!employeeId) {
    throw new HttpError(403, `Missing ${EMPLOYEE_ID_HEADER} header`);
  }
  const employee = employees.findById(employeeId);
  if (!employee) {
    throw new HttpError(403, `Unknown employee: ${employeeId}`);
  }
  return employee;
}
