import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { PageHeader, Tabs } from '@/components/ui/primitives';
import { ResourceWorkspace } from '@/features/resources/ResourceWorkspace';

type Tab = 'buildings' | 'floors' | 'rooms';

const TABS: { value: Tab; label: string }[] = [
  { value: 'buildings', label: 'Buildings' },
  { value: 'floors', label: 'Levels & floors' },
  { value: 'rooms', label: 'Rooms' },
];

/**
 * One place to describe the physical hierarchy of a project:
 * project → building → floor/level → room. Drawings, models and the 3D studio
 * all reference these records, so multi-building and multi-level projects are
 * organised from the same structure instead of separate lists.
 */
export function StructurePage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const initial = TABS.some((tab) => tab.value === requested) ? (requested as Tab) : 'buildings';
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

  const copy =
    tab === 'buildings'
      ? 'Every block, tower or shed in the project. Create one per building before adding levels.'
      : tab === 'floors'
        ? 'Storeys with level, elevation and floor-to-floor height. Ground floor is level 0; basements use negative levels.'
        : 'Room schedule per floor. Areas feed the quantity and compliance checks.';

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Project structure"
        title="Buildings, levels & rooms"
        description="The physical hierarchy for multi-building and multi-level projects. Model and drawing tabs read from these records."
        actions={
          <span className="flex items-center gap-1.5 text-[11px] text-ink-faint">
            <Building2 className="h-3.5 w-3.5" /> Project → Building → Level → Room
          </span>
        }
      />
      <Tabs tabs={TABS} value={tab} onChange={changeTab} />
      <p className="max-w-3xl text-[11.5px] leading-relaxed text-ink-muted">{copy}</p>
      <ResourceWorkspace key={tab} resourceKey={tab} hideHeader />
    </div>
  );
}
