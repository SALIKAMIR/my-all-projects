import React, { useState } from 'react';
import { ShieldCheck, Play, FileText, Calculator } from 'lucide-react';
import { apiRequest } from '../services/api';

interface PayrollViewProps {
  employees: any[];
  payrollCalc: any;
  payrollRuns: any[];
  payrollGross: string;
  setPayrollGross: (val: string) => void;
  onRefresh: () => void;
}

export const PayrollView: React.FC<PayrollViewProps> = ({
  employees,
  payrollCalc,
  payrollRuns,
  payrollGross,
  setPayrollGross,
  onRefresh,
}) => {
  const [running, setRunning] = useState(false);

  const handleExecuteBatch = async () => {
    setRunning(true);
    try {
      await apiRequest('/payroll/run', {
        method: 'POST',
        body: JSON.stringify({
          month: new Date().getMonth() + 1,
          year: new Date().getFullYear(),
        }),
      });
      onRefresh();
    } catch (err: any) {
      alert(err.message || 'Payroll processing failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">Payroll console</h2>
          <p className="text-xs text-[var(--text-muted)]">EPFO, ESIC, professional tax and Section 115BAC TDS estimation.</p>
        </div>

        <button
          onClick={handleExecuteBatch}
          disabled={running || employees.length === 0}
          className="btn-base btn-primary"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{running ? 'Processing batch…' : 'Execute monthly payroll batch'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="panel-surface rounded-xl p-5">
          <div className="flex items-center gap-2 text-[var(--accent)] mb-4">
            <Calculator className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Salary & wage structure</h3>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Monthly gross CTC (INR)</label>
            <input
              type="number"
              value={payrollGross}
              onChange={(e) => setPayrollGross(e.target.value)}
              className="input-base font-semibold"
            />
          </div>

          {payrollCalc && (
            <div className="mt-4 space-y-2 pt-3 border-t border-[var(--border-subtle)] text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Annual CTC</span>
                <span className="font-semibold text-[var(--text-primary)]">₹{payrollCalc.ctcAnnual.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Basic salary (50%)</span>
                <span className="font-semibold text-[var(--text-primary)]">₹{payrollCalc.basic.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">HRA (40% of basic)</span>
                <span className="font-semibold text-[var(--text-primary)]">₹{payrollCalc.hra.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Special balancing allowance</span>
                <span className="font-semibold text-[var(--text-primary)]">₹{payrollCalc.specialAllowance.toLocaleString('en-IN')}</span>
              </div>
            </div>
          )}
        </div>

        <div className="panel-surface rounded-xl p-5">
          <div className="flex items-center gap-2 text-red-300 mb-4">
            <FileText className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Statutory deductions</h3>
          </div>

          {payrollCalc ? (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">EPF employee (12% of basic up to ₹15,000)</span>
                <span className="font-semibold text-red-300">-₹{payrollCalc.pfEmployee.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">ESIC employee (0.75% if ≤ ₹21,000)</span>
                <span className="font-semibold text-red-300">-₹{payrollCalc.esiEmployee.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Professional tax (PT slab)</span>
                <span className="font-semibold text-red-300">-₹{payrollCalc.professionalTax.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[var(--border-subtle)]">
                <span className="text-[var(--text-muted)]">Monthly TDS (Sec 115BAC)</span>
                <span className="font-semibold text-red-300">-₹{payrollCalc.monthlyTdsEstimated.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-bold pt-2">
                <span className="text-[var(--text-primary)]">Total deductions</span>
                <span className="text-red-300">-₹{payrollCalc.totalEmployeeDeductions.toLocaleString('en-IN')}</span>
              </div>
            </div>
          ) : (
            <div className="p-4 text-xs text-[var(--text-muted)] bg-[var(--bg-surface-1)] rounded-lg border border-[var(--border-subtle)]">
              Adjust the CTC above to recalculate deductions.
            </div>
          )}
        </div>

        <div className="panel-elevated rounded-xl p-5 bg-[var(--bg-surface-2)]">
          <div className="flex items-center gap-2 text-[var(--accent)] mb-4">
            <ShieldCheck className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Net monthly take-home</h3>
          </div>

          <p className="text-xs text-[var(--text-muted)] mb-2">Direct disbursement amount per employee.</p>

          {payrollCalc ? (
            <div className="mt-4">
              <div className="text-4xl font-extrabold text-[var(--text-primary)] font-mono tracking-tight">
                ₹{payrollCalc.netTakeHomeMonthly.toLocaleString('en-IN')}
              </div>
              <span className="text-xs text-[var(--text-muted)] mt-1 block">Net take-home per calendar month</span>
            </div>
          ) : (
            <div className="mt-4 text-2xl font-bold text-[var(--text-muted)]">-</div>
          )}

          <div className="mt-4 p-3 bg-[var(--accent-soft)] rounded-lg border border-[var(--accent-soft-strong)] text-xs text-[var(--accent)] flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Statutory deductions use configurable formulas. Verify with a qualified payroll auditor.</span>
          </div>
        </div>
      </div>

      <div className="panel-surface rounded-xl overflow-hidden">
        <div className="p-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">Executed payroll batches</h3>
          <span className="text-xs text-[var(--text-muted)]">{payrollRuns.length} processed runs</span>
        </div>

        <div className="overflow-x-auto">
          <table className="table-clean">
            <thead>
              <tr>
                <th>Period</th>
                <th>Status</th>
                <th>Total gross outflow</th>
                <th>Net take-home</th>
                <th className="text-right">Headcount</th>
              </tr>
            </thead>
            <tbody>
              {payrollRuns.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[var(--text-muted)]">
                    No executed payroll runs yet. Run the monthly batch above to generate payslips.
                  </td>
                </tr>
              ) : (
                payrollRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="font-semibold text-[var(--text-primary)]">Month {run.month} / {run.year}</td>
                    <td>
                      <span className="badge badge-success">{run.status}</span>
                    </td>
                    <td className="text-[var(--text-secondary)] font-medium">₹{(run.totalGross || 0).toLocaleString('en-IN')}</td>
                    <td className="text-[var(--accent)] font-semibold">₹{(run.totalNet || 0).toLocaleString('en-IN')}</td>
                    <td className="text-right text-[var(--text-secondary)] font-medium">
                      {run.payslips?.length || employees.length} staff
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
