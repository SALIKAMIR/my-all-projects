import { useState, useEffect } from 'react';
import { Card, Badge, Button, Skeleton } from '../components/ui';
import { webConfig } from '../env';

export function PublicOrdering() {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apiUrl = webConfig.apiUrl;

  useEffect(() => {
    let cancelled = false;
    fetch(`${apiUrl}/public`)
      .then((r) => {
        if (!cancelled) {
          if (r.status === 403) {
            setEnabled(false);
            setPreviewUrl(null);
          } else if (r.ok) {
            setEnabled(true);
          } else {
            setError('Could not load public ordering status.');
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load public ordering status.');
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
        <Card><Skeleton className="h-32 w-full" /></Card>
      </div>
    );
  }

  if (error || enabled === false) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Public Ordering</h1>
        <Card className="p-6 text-center">
          <Badge variant="warn">Disabled</Badge>
          <p className="mt-3 text-sm text-[var(--color-esenziat-text-muted)]">
            {error || 'Public ordering is disabled for this outlet. Enable it in organization settings to share a digital menu and QR ordering.'}
          </p>
          <Button variant="secondary" className="mt-4">Enable Public Ordering</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-esenziat-text)]">Public Ordering</h1>
          <p className="text-sm text-[var(--color-esenziat-text-muted)]">Customer-facing menu, QR ordering and online payments.</p>
        </div>
        <Badge variant="accent">Enabled</Badge>
      </div>

      <Card>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-esenziat-text)]">Live Preview</h2>
          <p className="text-xs text-[var(--color-esenziat-text-muted)]">The customer-facing ordering page shares the same backend, menu, pricing, inventory and order system as the POS.</p>
        </div>
        {previewUrl ? (
          <iframe src={previewUrl} className="w-full h-[420px] rounded-lg border border-[var(--color-esenziat-border)] bg-[var(--color-esenziat-bg)]" />
        ) : (
          <div className="h-[420px] rounded-lg bg-[var(--color-esenziat-surface-2)] flex items-center justify-center text-sm text-[var(--color-esenziat-text-muted)]">
            Preview not available in this view.
          </div>
        )}
      </Card>

      <Card className="max-w-md">
        <h2 className="mb-2 text-sm font-semibold text-[var(--color-esenziat-text)]">Quick Links</h2>
        <div className="space-y-2 text-sm">
          <Button variant="secondary" className="w-full justify-start">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3" /></svg>
            Open Public Menu
          </Button>
          <Button variant="secondary" className="w-full justify-start">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
            Download QR Code
          </Button>
          <Button variant="secondary" className="w-full justify-start">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.86L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
            Order Status Lookup
          </Button>
        </div>
      </Card>

      <Card className="text-sm text-[var(--color-esenziat-text-muted)]">
        ESSENZIAT-branded public ordering uses the restaurant&apos;s own menu, pricing and inventory rules. Customer white-label SaaS branding is not the default model.
      </Card>
    </div>
  );
}
