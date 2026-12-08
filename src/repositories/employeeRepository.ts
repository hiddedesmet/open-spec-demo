import type { DatabaseSync } from 'node:sqlite';

export interface Employee {
  id: string;
  name: string;
  managerId: string | null;
}

interface EmployeeRow {
  id: string;
  name: string;
  manager_id: string | null;
}

function toEmployee(row: EmployeeRow): Employee {
  return { id: row.id, name: row.name, managerId: row.manager_id };
}

export class EmployeeRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  findById(id: string): Employee | undefined {
    const row = this.db
      .prepare('SELECT id, name, manager_id FROM employees WHERE id = ?')
      .get(id) as EmployeeRow | undefined;
    return row ? toEmployee(row) : undefined;
  }

  list(): Employee[] {
    const rows = this.db
      .prepare('SELECT id, name, manager_id FROM employees ORDER BY id')
      .all() as unknown as EmployeeRow[];
    return rows.map(toEmployee);
  }

  /** Inserts or updates an employee; the manager must already exist. */
  upsert(employee: Employee): void {
    this.db
      .prepare(
        `INSERT INTO employees (id, name, manager_id) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, manager_id = excluded.manager_id`,
      )
      .run(employee.id, employee.name, employee.managerId);
  }
}
