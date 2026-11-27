/**
 * Configurable plan defaults.
 *
 * Prices are placeholders. In production, ESSENZIAT Platform Administration configures
 * commercial pricing; this module should read from a platform-managed plan catalog,
 * not hardcoded public prices.
 */

export const PLAN_GRANT_DEFAULTS = {
  trialDays: 7,
  storageMB: 512,
  maxBranches: 5,
  maxStaff: 50,
  maxOrdersPerDay: 5000,
};

export const DEFAULT_PLANS = {
  starter: {
    id: 'plan_starter',
    name: 'Starter',
    billingMode: 'monthly' as const,
    priceMonthly: 0, // placeholder; configurable
    priceAnnual: 0,
    description: 'For a single independent outlet.',
    trialDays: 7,
    storageMB: 512,
    maxBranches: 1,
    maxStaff: 10,
    maxOrdersPerDay: 1000,
    features: ['pos', 'orders', 'menus', 'tables', 'kds', 'inventory', 'payments'],
  },
  growth: {
    id: 'plan_growth',
    name: 'Growth',
    billingMode: 'monthly' as const,
    priceMonthly: 0,
    priceAnnual: 0,
    description: 'For multi-outlet independents and small chains.',
    trialDays: 7,
    storageMB: 1024,
    maxBranches: 5,
    maxStaff: 50,
    maxOrdersPerDay: 5000,
    features: ['pos', 'orders', 'menus', 'tables', 'kds', 'inventory', 'payments', 'procurement', 'loyalty', 'crm', 'delivery', 'reservations', 'expenses', 'reports'],
  },
  professional: {
    id: 'plan_professional',
    name: 'Professional',
    billingMode: 'monthly' as const,
    priceMonthly: 0,
    priceAnnual: 0,
    description: 'For growing restaurant groups.',
    trialDays: 7,
    storageMB: 2048,
    maxBranches: 15,
    maxStaff: 150,
    maxOrdersPerDay: 20000,
    features: ['pos', 'orders', 'menus', 'tables', 'kds', 'inventory', 'payments', 'procurement', 'loyalty', 'crm', 'delivery', 'reservations', 'expenses', 'reports', 'recipes', 'staff', 'shifts', 'approvals'],
  },
  enterprise: {
    id: 'plan_enterprise',
    name: 'Enterprise',
    billingMode: 'annual' as const,
    priceMonthly: 0,
    priceAnnual: 0,
    description: 'For chains, franchises and corporate restaurant groups.',
    trialDays: 14,
    storageMB: 8192,
    maxBranches: -1, // unlimited
    maxStaff: -1,
    maxOrdersPerDay: -1,
    features: ['enterprise'],
  },
} as const;

export type PlanId = keyof typeof DEFAULT_PLANS;

/**
 * Resolve effective grants for a plan.
 */
export function planGrantsFor(planId: PlanId) {
  const plan = DEFAULT_PLANS[planId];
  return {
    storageMB: plan.storageMB,
    maxBranches: plan.maxBranches === -1 ? Infinity : plan.maxBranches,
    maxStaff: plan.maxStaff === -1 ? Infinity : plan.maxStaff,
    maxOrdersPerDay: plan.maxOrdersPerDay === -1 ? Infinity : plan.maxOrdersPerDay,
    trialDays: plan.trialDays,
    featureFlags: new Set(plan.features),
  };
}
