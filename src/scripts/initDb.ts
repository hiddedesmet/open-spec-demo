import { loadConfig } from '../config.ts';
import { openDatabase } from '../db/connection.ts';
import { seedEmployees } from '../db/seed.ts';
import { EmployeeRepository } from '../repositories/employeeRepository.ts';

const config = loadConfig();
const db = openDatabase(config.databasePath);
try {
  seedEmployees(db);
  const employees = new EmployeeRepository(db).list();
  console.log(`Database ready at ${config.databasePath}`);
  console.log(`Employee directory contains ${employees.length} employees:`);
  for (const employee of employees) {
    console.log(`  ${employee.id} (${employee.name}) -> manager: ${employee.managerId ?? 'none'}`);
  }
} finally {
  db.close();
}
