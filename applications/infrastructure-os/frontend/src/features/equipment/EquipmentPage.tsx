import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '@/components/ui/primitives';
import { ResourceWorkspace } from '@/features/resources/ResourceWorkspace';

type Tab = 'equipment' | 'equipment-assignments' | 'equipment-usage' | 'maintenance';

const TABS: { value: Tab; label: string }[] = [
  { value: 'equipment', label: 'Plant register' },
  { value: 'equipment-assignments', label: 'Assignments' },
  { value: 'equipment-usage', label: 'Usage & fuel' },
  { value: 'maintenance', label: 'Maintenance' },
];

const COPY: Record<Tab, string> = {
  equipment:
    'Owned, rented and leased plant with hourly rate and current status. Create the asset once, then assign it to projects.',
  'equipment-assignments': 'Which machine is deployed to which project, with operator and deployment dates.',
  'equipment-usage': 'Daily hours, fuel litres and running cost per machine — the basis for utilisation and cost per hour.',
  maintenance: 'Preventive and breakdown maintenance with cost and next-due date.',
};

/** Equipment & plant workspace: registry, deployment, utilisation and upkeep in one place. */
export function EquipmentPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const initial = TABS.some((tab) => tab.value === requested) ? (requested as Tab) : 'equipment';
  const [tab, setTab] = useState<Tab>(initial);

  useEffect(() => {
    if (requested && TABS.some((entry) => entry.value === requested)) setTab(requested as Tab);
  }, [requested]);

  const changeTab = (next: Tab) => {
    setTab(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', next);
    setParams(nextParams, { replace: true });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Site & resources"
        title="Equipment & plant"
        description="Plant register, deployment, daily utilisation and maintenance — one workspace for owned and hired equipment."
      />
      <Tabs tabs={TABS} value={tab} onChange={changeTab} />
      <p className="max-w-3xl text-[11.5px] leading-relaxed text-ink-muted">{COPY[tab]}</p>
      <ResourceWorkspace key={tab} resourceKey={tab} hideHeader />
    </div>
  );
}
