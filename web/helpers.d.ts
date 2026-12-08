export interface EmployeeLike {
  id: string;
  managerId: string | null;
}

export interface ClaimLike {
  id: number;
  createdAt: string;
}

export declare const STATUS_LABELS: Readonly<Record<string, string>>;
export declare function formatMoney(amountEur: number | string): string;
export declare function formatStatus(status: string): string;
export declare function formatTimestamp(iso: string): string;
export declare function isManager(employees: readonly EmployeeLike[], employeeId: string | null | undefined): boolean;
export declare function sortNewestFirst<T extends ClaimLike>(claims: readonly T[]): T[];
export declare function errorMessage(body: unknown, status: number): string;
