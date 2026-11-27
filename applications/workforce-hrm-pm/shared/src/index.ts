import { z } from 'zod';

// Predefined Customer Roles strictly conforming to specifications
export enum RoleName {
  ORGANIZATION_OWNER = 'Organization Owner',
  HR_MANAGER = 'HR Manager',
  PROJECT_MANAGER = 'Project Manager',
  DEPARTMENT_HEAD = 'Department Head',
  TEAM_LEAD = 'Team Lead',
  FINANCE_MANAGER = 'Finance Manager',
  EMPLOYEE = 'Employee',
  CLIENT = 'Client',
  GUEST = 'Guest',
}

export enum PermissionAction {
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
  APPROVE = 'approve',
  EXPORT = 'export',
  ASSIGN = 'assign',
  MANAGE = 'manage',
  CONFIGURE = 'configure',
}

export enum ResourceModule {
  ORGANIZATION = 'organization',
  EMPLOYEE = 'employee',
  DEPARTMENT = 'department',
  ATTENDANCE = 'attendance',
  LEAVE = 'leave',
  PAYROLL = 'payroll',
  RECRUITMENT = 'recruitment',
  PERFORMANCE = 'performance',
  ASSET = 'asset',
  PROJECT = 'project',
  TASK = 'task',
  SPRINT = 'sprint',
  TIMESHEET = 'timesheet',
  BUDGET = 'budget',
  DOCUMENT = 'document',
  CHAT = 'chat',
  AUTOMATION = 'automation',
  BILLING = 'billing',
}

export interface UserSessionPayload {
  userId: string;
  email: string;
  organizationId: string;
  role: RoleName;
  permissions: string[];
  firstName?: string;
  lastName?: string;
}

export enum EmploymentStatus {
  PROBATION = 'PROBATION',
  ACTIVE = 'ACTIVE',
  ON_LEAVE = 'ON_LEAVE',
  NOTICE_PERIOD = 'NOTICE_PERIOD',
  TERMINATED = 'TERMINATED',
  RESIGNED = 'RESIGNED',
}

export enum EmploymentType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  CONTRACT = 'CONTRACT',
  INTERN = 'INTERN',
}

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  LATE = 'LATE',
  HALF_DAY = 'HALF_DAY',
  HOLIDAY = 'HOLIDAY',
  WEEKEND = 'WEEKEND',
  ON_LEAVE = 'ON_LEAVE',
}

export enum LeaveStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

export enum ProjectStatus {
  PLANNING = 'PLANNING',
  ACTIVE = 'ACTIVE',
  ON_HOLD = 'ON_HOLD',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

// 6 Core Task Statuses (Backlog, Todo, In Progress, In Review, Done, Blocked)
export enum TaskStatus {
  BACKLOG = 'BACKLOG',
  TODO = 'TODO',
  IN_PROGRESS = 'IN_PROGRESS',
  IN_REVIEW = 'IN_REVIEW',
  DONE = 'DONE',
  BLOCKED = 'BLOCKED',
}

export enum TaskPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum DependencyType {
  FINISH_TO_START = 'FS',
  START_TO_START = 'SS',
  FINISH_TO_FINISH = 'FF',
  START_TO_FINISH = 'SF',
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

// Zod schemas for tenant onboarding & registration
export const RegisterSchema = z.object({
  fullName: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  organizationName: z.string().min(2, 'Organization name must be at least 2 characters'),
  timezone: z.string().default('Asia/Kolkata'),
  currency: z.string().default('INR'),
});

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const IndianPayrollConfigSchema = z.object({
  basicPercentage: z.number().min(30).max(60).default(50),
  hraPercentage: z.number().min(10).max(50).default(40),
  specialAllowancePercentage: z.number().default(10),
  pfEmployeeRate: z.number().default(0.12),
  pfEmployerRate: z.number().default(0.12),
  pfWageCap: z.number().default(15000), // Cap of 15000 for standard statutory PF calculation
  esiEmployeeRate: z.number().default(0.0075), // 0.75%
  esiEmployerRate: z.number().default(0.0325), // 3.25%
  esiWageLimit: z.number().default(21000), // Max 21000 threshold
  professionalTaxMonthly: z.number().default(200),
  isOldTaxRegime: z.boolean().default(false), // Defaults to standard new tax regime
});

export type IndianPayrollConfig = z.infer<typeof IndianPayrollConfigSchema>;
