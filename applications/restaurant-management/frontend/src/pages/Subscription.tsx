import { useState, useEffect } from 'react';
import { Card, Button, Badge, Empty, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function Subscription() {
  const [loading, setLoading] = useState(true);
  const [subscription, setSubscription] = useState<any>(null);
  const [grants, setGrants] = useState<any>(null);
  const [plans, setPlans] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(`${apiUrl}/subscriptions/subscription`),
      fetch(`${apiUrl}/subscriptions/grants`),
      fetch(`${apiUrl}/subscriptions/plans`),
    ])
      .then(async ([sRes, gRes, pRes]) => {
        const s = sRes.ok ? await sRes.json() : {};
        const g = gRes.ok ? await gRes.json() : {};
        const p = pRes.ok ? await pRes.json() : { items: [] };
        if (!cancelled) {
          setSubscription(s.item || null);
          setGrants(g);
          setPlans(p.items || []);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load subscription data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <Card key={i} className="p-4"><Skeleton className="h-4 w-24 mb-2" /><Skeleton className="h-20 w-full" /></Card>)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Subscription</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">SaaS plans, billing, trials and entitlements.</p>
        </div>
        <Badge variant="accent">Enterprise-ready</Badge>
      </div>

      {error && <Card className="p-4 text-sm text-[var(--color-esenziat-error)] border-[var(--color-esenziat-error)]">{error}</Card>}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Current plan */}
        <Card className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--color-esenziat-text)]">Current Plan</h2>
            {subscription?.plan_id && <Badge variant={subscription.status === 'active' ? 'success' : subscription.status === 'trialing' ? 'accent' : 'default'}>{subscription.status?.replace('_', ' ')}</Badge>}
          </div>
          {subscription && subscription.plan ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="mt-1 h-12 w-12 rounded-xl bg-[var(--color-essenziat-accent-soft)] text-[var(--color-essenziat-accent)] text-lg font-bold flex items-center justify-center">
                  {subscription.plan.name?.charAt(0) || 'P'}
                </div>
                <div>
                  <div className="text-lg font-semibold text-[var(--color-esenziat-text)]">{subscription.plan.name}</div>
                  <div className="text-sm text-[var(--color-esenziat-text-muted)]">{subscription.plan.description}</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--color-esenziat-border)]">
                <div className="text-center">
                  <div className="text-2xl font-semibold text-[var(--color-esenziat-text)]">₹{subscription.plan.price_monthly || 0}<span className="text-sm font-normal text-[var(--color-esenziat-text-muted)]">/mo</span></div>
                  <div className="text-xs text-[var(--color-esenziat-text-muted)]">Monthly</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-semibold text-[var(--color-esenziat-text)]">₹{subscription.plan.price_annual || 0}<span className="text-sm font-normal text-[var(--color-esenziat-text-muted)]">/yr</span></div>
                  <div className="text-xs text-[var(--color-esenziat-text-muted)]">Annual</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-semibold text-[var(--color-esenziat-text)]">{subscription.trial_days || '7'}<span className="text-sm font-normal text-[var(--color-esenziat-text-muted)]"> days trial</span></div>
                  <div className="text-xs text-[var(--color-esenziat-text-muted)]">Trial</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {subscription.plan.features?.map((f: string) => (
                  <Badge key={f} variant="default" className="text-xs">{f}</Badge>
                ))}
                {subscription.plan.features?.includes('enterprise') && <Badge variant="accent" className="text-xs">Enterprise</Badge>}
              </div>
              {subscription.status === 'trialing' && (
                <div className="mt-3 rounded-lg bg-[var(--color-essenziat-accent-soft)] px-3 py-2 text-sm text-[var(--color-essenziat-accent)]">
                  Trial ends {subscription.trial_ends_at ? new Date(subscription.trial_ends_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'soon'}
                </div>
              )}
            </div>
          ) : (
            <div className="py-6 text-center">
              <p className="text-sm text-[var(--color-esenziat-text-muted)]">No active subscription.</p>
              <Button className="mt-3">Select Plan</Button>
            </div>
          )}
        </Card>

        {/* Usage vs grants */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Usage Limits</h2>
          {grants ? (
            <div className="space-y-4">
              <UtilizationCard label="Branches" used={grants.usage?.branches_count || 0} limit={grants.grants.maxBranches} />
              <UtilizationCard label="Staff" used={grants.usage?.staff_count || 0} limit={grants.grants.maxStaff} />
              <UtilizationCard label="Storage" used={0} limit={grants.grants.storageMB || 0} unit="MB" />
            </div>
          ) : (
            <div className="py-6 text-center text-sm text-[var(--color-esenziat-text-muted)]">Loading usage data…</div>
          )}
        </Card>
      </div>

      {/* Plans catalog */}
      <Card>
        <div className="mb-3 text-sm font-semibold text-[var(--color-esenziat-text)]">Available Plans</div>
        {plans.length === 0 ? (
          <Empty message="No plans configured." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {plans.map((plan) => (
              <div key={plan.id} className="rounded-xl border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-surface)] p-4">
                <div className="text-lg font-semibold text-[var(--color-esenziat-text)]">{plan.name}</div>
                <div className="text-xs text-[var(--color-esenziat-text-muted)] mt-1">{plan.description}</div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-2xl font-semibold text-[var(--color-esenziat-text)]">₹{plan.priceMonthly || 0}</span>
                  <span className="text-sm text-[var(--color-esenziat-text-muted)]">/month</span>
                </div>
                <div className="mt-3 space-y-1 text-xs text-[var(--color-esenziat-text-muted)]">
                  <div>Branches: {plan.maxBranches === -1 ? 'Unlimited' : plan.maxBranches}</div>
                  <div>Staff: {plan.maxStaff === -1 ? 'Unlimited' : plan.maxStaff}</div>
                  <div>Orders/day: {plan.maxOrdersPerDay === -1 ? 'Unlimited' : plan.maxOrdersPerDay.toLocaleString()}</div>
                </div>
                {plan.billingMode === 'annual' && <Badge variant="accent" className="mt-3">Annual</Badge>}
                {plan.id === 'plan_enterprise' && <Badge variant="default" className="mt-3">Enterprise</Badge>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="text-center text-sm text-[var(--color-esenziat-text-muted)]">
        Pricing is configurable by ESSENZIAT Platform Administration. The values shown are placeholders for local development.
      </Card>
    </div>
  );
}

function UtilizationCard({ label, used, limit, unit = 'items' }: { label: string; used: number; limit: number; unit?: string }) {
  const percent = limit > 0 ? Math.min(100, (used / limit) * 100) : 100;
  const isUnlimited = !Number.isFinite(limit) || limit < 0;
  return (
    <div className="rounded-lg bg-[var(--color-esenziat-surface-2)] p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-[var(--color-esenziat-text-muted)]">{label}</span>
        <span className="text-xs text-[var(--color-esenziat-text-muted)]">
          {isUnlimited ? (
            'Unlimited'
          ) : (
            `${used} / ${limit} ${unit}`
          )}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[var(--color-esenziat-border)] overflow-hidden">
        <div className="h-full rounded-full bg-[var(--color-essenziat-accent)] transition-all" style={{ width: isUnlimited ? '100%' : `${percent}%` }} />
      </div>
    </div>
  );
}
