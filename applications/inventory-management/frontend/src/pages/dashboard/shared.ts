import { money } from '../../lib/format';

export const compactMoney = (value: number) => money(value, true);

export const statusClass = (status: string) => {
  const value = status.toLowerCase();
  if (['received', 'processed', 'approved', 'active', 'completed', 'connected'].includes(value)) return 'active';
  if (['pending', 'in_transit', 'requested', 'review', 'draft', 'planned', 'in_progress'].includes(value)) return 'warning';
  if (['cancelled', 'expired', 'error', 'failed', 'terminated'].includes(value)) return 'danger';
  return '';
};
