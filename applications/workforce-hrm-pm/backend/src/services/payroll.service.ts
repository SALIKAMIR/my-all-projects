import { IndianPayrollConfig } from '@essenziat/workforce-shared';

export interface SalaryBreakdown {
  ctcAnnual: number;
  grossMonthly: number;
  basic: number;
  hra: number;
  specialAllowance: number;
  pfEmployee: number;
  pfEmployer: number;
  esiEmployee: number;
  esiEmployer: number;
  professionalTax: number;
  monthlyTdsEstimated: number;
  totalEmployeeDeductions: number;
  netTakeHomeMonthly: number;
}

/**
 * Calculates Indian Statutory Payroll components with strict statutory formulas:
 * - Basic Salary (typically 40-50% of Gross)
 * - HRA (typically 40-50% of Basic)
 * - Special Allowance (balancing component)
 * - Provident Fund (12% of Basic up to wage ceiling or full)
 * - ESI (0.75% Employee, 3.25% Employer if gross <= 21,000)
 * - Professional Tax (State slab, typically ₹200/month)
 * - Standard Regime deductions
 */
export function calculateIndianPayroll(
  grossMonthly: number,
  config: IndianPayrollConfig = {
    basicPercentage: 50,
    hraPercentage: 40,
    specialAllowancePercentage: 10,
    pfEmployeeRate: 0.12,
    pfEmployerRate: 0.12,
    pfWageCap: 15000,
    esiEmployeeRate: 0.0075,
    esiEmployerRate: 0.0325,
    esiWageLimit: 21000,
    professionalTaxMonthly: 200,
    isOldTaxRegime: false,
  }
): SalaryBreakdown {
  const basic = Math.round(grossMonthly * (config.basicPercentage / 100));
  const hra = Math.round(basic * (config.hraPercentage / 100));
  const specialAllowance = Math.max(0, grossMonthly - (basic + hra));

  // PF Calculation: 12% on min(basic, pfWageCap) or full basic depending on company policy
  const pfEligibleWage = Math.min(basic, config.pfWageCap);
  const pfEmployee = Math.round(pfEligibleWage * config.pfEmployeeRate);
  const pfEmployer = Math.round(pfEligibleWage * config.pfEmployerRate);

  // ESI Calculation: Applicable only if Gross <= 21,000 INR
  let esiEmployee = 0;
  let esiEmployer = 0;
  if (grossMonthly <= config.esiWageLimit) {
    esiEmployee = Math.ceil(grossMonthly * config.esiEmployeeRate);
    esiEmployer = Math.ceil(grossMonthly * config.esiEmployerRate);
  }

  // Professional Tax (Standard average slab for major states like Maharashtra, Karnataka, Telangana)
  const professionalTax = grossMonthly > 15000 ? config.professionalTaxMonthly : 0;

  // Simplified Progressive TDS Estimation under New Tax Regime (Section 115BAC)
  const annualTaxableGross = grossMonthly * 12;
  const standardDeduction = 75000; // Updated FY 2024-25 standard deduction
  const taxableIncome = Math.max(0, annualTaxableGross - standardDeduction);

  let annualTds = 0;
  // Under New Regime: up to 3L nil, 3-7L 5%, 7-10L 10%, 10-12L 15%, 12-15L 20%, >15L 30%
  // With 87A rebate for taxable income <= 7L
  if (taxableIncome > 700000) {
    if (taxableIncome > 1500000) {
      annualTds += (taxableIncome - 1500000) * 0.30;
      annualTds += 300000 * 0.20;
      annualTds += 200000 * 0.15;
      annualTds += 300000 * 0.10;
      annualTds += 400000 * 0.05;
    } else if (taxableIncome > 1200000) {
      annualTds += (taxableIncome - 1200000) * 0.20;
      annualTds += 200000 * 0.15;
      annualTds += 300000 * 0.10;
      annualTds += 400000 * 0.05;
    } else if (taxableIncome > 1000000) {
      annualTds += (taxableIncome - 1000000) * 0.15;
      annualTds += 300000 * 0.10;
      annualTds += 400000 * 0.05;
    } else {
      annualTds += (taxableIncome - 700000) * 0.10;
      annualTds += 400000 * 0.05;
    }
  }

  const monthlyTdsEstimated = Math.round(annualTds / 12);
  const totalEmployeeDeductions = pfEmployee + esiEmployee + professionalTax + monthlyTdsEstimated;
  const netTakeHomeMonthly = grossMonthly - totalEmployeeDeductions;

  return {
    ctcAnnual: Math.round(grossMonthly * 12),
    grossMonthly,
    basic,
    hra,
    specialAllowance,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    professionalTax,
    monthlyTdsEstimated,
    totalEmployeeDeductions,
    netTakeHomeMonthly,
  };
}
