import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ListPlus, Landmark, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, PageHeader, StatCard } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { ResourceWorkspace } from '@/features/resources/ResourceWorkspace';

interface ComplianceRow {
  id: string;
  item: string;
  category: string;
  gate: string;
  authority: string | null;
  status: string;
  blocking: boolean;
  due_date: string | null;
  approved_on: string | null;
}

interface StandardItem {
  item: string;
  category: string;
  gate: string;
  authority: string;
  statute: string;
  blocking: boolean;
  notes: string;
}

/**
 * Standard statutory checklist for a building project in Delhi NCR. The list
 * is deliberately editable after it is added: applicability, authority names
 * and local bye-law references differ by site, project use and approval route.
 */
const STANDARD_ITEMS: StandardItem[] = [
  {
    item: 'Land title and encumbrance verification',
    category: 'Land & title',
    gate: 'Pre-construction',
    authority: 'Revenue Department / Sub-Registrar',
    statute: 'Registration Act 1908; Transfer of Property Act 1882',
    blocking: true,
    notes: 'Obtain the latest sale deed, chain of title and encumbrance certificate. Confirm the parcel area and ownership match the sanction drawings.',
  },
  {
    item: 'Land-use and zoning confirmation',
    category: 'Planning & zoning',
    gate: 'Pre-construction',
    authority: 'Delhi Development Authority (DDA)',
    statute: 'DDA Act 1957; Master Plan for Delhi 2041',
    blocking: true,
    notes: 'Confirm the permitted use, FAR, ground coverage, height and setback envelope for the plot before design freeze.',
  },
  {
    item: 'Sanctioned building plan / building permit',
    category: 'Building permit',
    gate: 'Pre-construction',
    authority: 'DDA / Municipal Corporation of Delhi (MCD)',
    statute: 'Delhi Building Bye-laws 2016',
    blocking: true,
    notes: 'Record the sanction number, sanctioned drawing set and any conditions. Keep site copies matching the approved revision.',
  },
  {
    item: 'Structural design approval and stability certificate',
    category: 'Quality & structural',
    gate: 'Pre-construction',
    authority: 'MCD / licensed structural engineer',
    statute: 'Delhi Building Bye-laws 2016; IS 456:2000; IS 1893',
    blocking: true,
    notes: 'Design basis, soil investigation and structural drawings to be reviewed by the licensed structural engineer. Modeler checks are screening only.',
  },
  {
    item: 'Provisional fire NOC',
    category: 'Fire & life safety',
    gate: 'Pre-construction',
    authority: 'Delhi Fire Service',
    statute: 'Delhi Fire Service Act 2007; NBC 2016 Part 4',
    blocking: true,
    notes: 'Submit fire fighting layout, access, refuge floors and staircase pressurisation. Track conditions attached to the provisional NOC.',
  },
  {
    item: 'Final fire NOC before occupation',
    category: 'Fire & life safety',
    gate: 'Pre-occupancy',
    authority: 'Delhi Fire Service',
    statute: 'Delhi Fire Service Act 2007; NBC 2016 Part 4',
    blocking: true,
    notes: 'Apply after installation and testing of fire systems. Attach the fire consultant certificate, test reports and as-built fire drawings.',
  },
  {
    item: 'AAI height clearance / NOC',
    category: 'Aviation & height',
    gate: 'Pre-construction',
    authority: 'Airports Authority of India (AAI)',
    statute: 'Aircraft Act 1934; AAI height-restriction requirements',
    blocking: false,
    notes: 'Applicable where the site falls inside an airport funnel or height-restriction zone. Verify the obstacle limitation surface before finalising roof height, crane and facade.',
  },
  {
    item: 'DMRC / metro influence-zone NOC',
    category: 'Metro & rail',
    gate: 'Pre-construction',
    authority: 'Delhi Metro Rail Corporation (DMRC)',
    statute: 'DMRC works and influence-zone requirements',
    blocking: false,
    notes: 'Applicable for excavation, basement or loading near a metro corridor, station or tunnel. Confirm the influence zone and submit the geotechnical and monitoring plan.',
  },
  {
    item: 'Environmental clearance (if applicable)',
    category: 'Environment',
    gate: 'Pre-construction',
    authority: 'MoEFCC / SEIAA',
    statute: 'EIA Notification 2006',
    blocking: false,
    notes: 'Screen the built-up area, project category and location against the EIA notification. Record the applicability decision even when no clearance is required.',
  },
  {
    item: 'Construction & demolition waste management plan',
    category: 'Environment',
    gate: 'Pre-construction',
    authority: 'DPCC / MCD',
    statute: 'C&D Waste Management Rules 2016',
    blocking: false,
    notes: 'Identify the waste generator registration, authorised processing facility and haulage route. Keep disposal receipts for the audit trail.',
  },
  {
    item: 'Tree cutting / transplantation permission',
    category: 'Environment',
    gate: 'Pre-construction',
    authority: 'Delhi Tree Authority',
    statute: 'Delhi Preservation of Trees Act 1994',
    blocking: false,
    notes: 'Applicable where trees are affected by the footprint, access or services. Record compensatory plantation and transplantation conditions.',
  },
  {
    item: 'Road access, footpath and stormwater connection approval',
    category: 'Utilities',
    gate: 'Pre-construction',
    authority: 'PWD / MCD',
    statute: 'Delhi Municipal Corporation Act 1957',
    blocking: false,
    notes: 'Confirm the access point, footpath crossing, stormwater outfall and any road-cutting permission before site mobilisation.',
  },
  {
    item: 'Water and sewer connection approval',
    category: 'Utilities',
    gate: 'Pre-construction',
    authority: 'Delhi Jal Board (DJB)',
    statute: 'Delhi Water Board Act 1998',
    blocking: false,
    notes: 'Track the water demand, sewer load, connection point and augmentation charges. Keep the approved plumbing layout with the application.',
  },
  {
    item: 'Electrical load sanction and connection',
    category: 'Utilities',
    gate: 'Pre-construction',
    authority: 'BSES / TPDDL',
    statute: 'Electricity Act 2003; CEA regulations',
    blocking: false,
    notes: "Record sanctioned load, transformer/panel space and the discom's external works. Link the energisation date to commissioning, not to structure completion.",
  },
  {
    item: 'BOCW registration and cess',
    category: 'Labour & establishment',
    gate: 'Pre-construction',
    authority: 'Delhi Labour Department',
    statute: 'BOCW Act 1996; BOCW Cess Act 1996',
    blocking: true,
    notes: 'Register the establishment and pay the construction-workers cess before deploying the workforce. Keep the registration certificate and challans on site.',
  },
  {
    item: 'EPF and ESI registration for site workforce',
    category: 'Labour & establishment',
    gate: 'Pre-construction',
    authority: 'EPFO / ESIC',
    statute: 'EPF Act 1952; ESI Act 1948',
    blocking: false,
    notes: 'Confirm contractor and subcontractor coverage. Verify monthly challans and UAN/IP mapping for the deployed workforce.',
  },
  {
    item: 'Contractor and electrical contractor licence',
    category: 'Labour & establishment',
    gate: 'Pre-construction',
    authority: 'MCD / Delhi Electrical Licensing Board',
    statute: 'Delhi Electricity Rules; municipal contractor licensing',
    blocking: false,
    notes: 'Verify the main contractor, electrical contractor and lift contractor licences are valid for the project scope and contract period.',
  },
  {
    item: 'Lift and escalator installation approval',
    category: 'Lifts & vertical transport',
    gate: 'Pre-occupancy',
    authority: 'Delhi Electrical Inspectorate / lift licensing authority',
    statute: 'Delhi lift and escalator rules as notified',
    blocking: false,
    notes: 'Obtain layout approval before installation and the inspection certificate before passenger use. Keep the maintenance contract and emergency contact details.',
  },
  {
    item: 'DG set and DPCC consent for operation',
    category: 'Environment',
    gate: 'Operations',
    authority: 'Delhi Pollution Control Committee (DPCC)',
    statute: 'Air Act 1981; Water Act 1974',
    blocking: false,
    notes: 'Track DG capacity, acoustic enclosure, stack height and consent-to-operate conditions. Record the annual renewal date.',
  },
  {
    item: 'Occupancy / completion certificate',
    category: 'Occupancy & completion',
    gate: 'Pre-occupancy',
    authority: 'MCD / DDA',
    statute: 'Delhi Building Bye-laws 2016',
    blocking: true,
    notes: 'Apply only after the building matches the sanctioned plan. Attach completion drawings, structural certificate, fire NOC and lift/service clearances.',
  },
  {
    item: 'RERA project registration (if units are sold or leased)',
    category: 'Real estate & sales',
    gate: 'Pre-construction',
    authority: 'Delhi Real Estate Regulatory Authority',
    statute: 'Real Estate (Regulation and Development) Act 2016',
    blocking: false,
    notes: 'Applicable where units are marketed, sold or leased. Mark not applicable for a wholly owner-occupied corporate build, with the reason recorded.',
  },
  {
    item: 'Solar rooftop / renewable readiness',
    category: 'Utilities',
    gate: 'Operations',
    authority: 'Distribution licensee / MNRE',
    statute: 'Delhi Solar Policy; applicable discom regulations',
    blocking: false,
    notes: 'Confirm roof structural capacity, net-metering application and the renewable obligation for the connected load. Update after commissioning.',
  },
];

const DONE = new Set(['approved', 'not_applicable']);

/**
 * Project-wise statutory compliance register. The modeler's India checks stay
 * geometric screening; this page tracks the actual approvals, NOCs and
 * registrations that a project must hold, with owners, dates and evidence.
 */
export function CompliancePage() {
  const [params] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const queryClient = useQueryClient();
  const toast = useToast();
  const [adding, setAdding] = useState(false);

  const items = useQuery({
    queryKey: ['resource', 'compliance-items', projectId, 'summary'],
    queryFn: () =>
      api.get<{ rows: ComplianceRow[] }>(
        `/api/resources/compliance-items?limit=200&projectId=${encodeURIComponent(projectId)}`,
      ),
    enabled: Boolean(projectId),
    placeholderData: (previous) => previous,
  });

  const rows = items.data?.rows ?? [];
  const today = new Date().toISOString().slice(0, 10);

  const summary = useMemo(() => {
    const approved = rows.filter((row) => row.status === 'approved').length;
    const notApplicable = rows.filter((row) => row.status === 'not_applicable').length;
    const waiting = rows.filter((row) => row.status === 'submitted' || row.status === 'in_progress').length;
    const overdue = rows.filter(
      (row) =>
        row.due_date &&
        String(row.due_date).slice(0, 10) < today &&
        !DONE.has(row.status),
    ).length;
    const blocking = rows.filter((row) => row.blocking && !DONE.has(row.status)).length;
    const percent = rows.length
      ? Math.round(((approved + notApplicable) / rows.length) * 100)
      : 0;
    return { approved, notApplicable, waiting, overdue, blocking, percent };
  }, [rows, today]);

  const missing = useMemo(() => {
    const present = new Set(rows.map((row) => row.item.trim().toLowerCase()));
    return STANDARD_ITEMS.filter((standard) => !present.has(standard.item.toLowerCase()));
  }, [rows]);

  const addStandard = async () => {
    if (!projectId || !missing.length || adding) return;
    setAdding(true);
    try {
      for (const standard of missing) {
        await api.post('/api/resources/compliance-items', {
          ...standard,
          projectId,
          status: 'not_started',
        });
      }
      toast.success(
        `${missing.length} standard requirements added`,
        'Set owners, target dates and evidence as each approval progresses.',
      );
      await queryClient.invalidateQueries({ queryKey: ['resource', 'compliance-items'] });
    } catch (error) {
      toast.error('Could not add the standard checklist', errorMessage(error));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Projects"
        title="India compliance checklist"
        description="Project-wise statutory approvals, NOCs and registrations — authority, application, validity, owner and evidence in one register."
        actions={
          <Button
            variant="primary"
            onClick={() => void addStandard()}
            disabled={!projectId || !missing.length || adding || items.isLoading}
          >
            <ListPlus className="h-4 w-4" />
            {adding ? 'Adding…' : missing.length && projectId ? `Add standard checklist (${missing.length})` : 'Standard checklist added'}
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-amber/30 bg-amber/5 px-3.5 py-3">
        <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden />
        <p className="text-[11.5px] leading-relaxed text-ink-muted">
          <strong className="text-ink-soft">Screening and tracking guidance, not a statutory approval.</strong>{' '}
          Applicability changes with plot, use, height and approval route. Verify every requirement, authority and
          bye-law reference with the sanctioning authority, a licensed structural/fire consultant and legal counsel
          before relying on it.
        </p>
      </div>

      {!projectId ? (
        <p className="text-xs text-ink-muted">Select a project below to open its statutory checklist.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Approved / N.A."
              value={`${summary.approved + summary.notApplicable}/${rows.length}`}
              hint={`${summary.percent}% of the register closed`}
              tone={rows.length && summary.percent === 100 ? 'positive' : 'default'}
            />
            <StatCard
              label="Awaiting authority"
              value={String(summary.waiting)}
              hint="Submitted or in progress"
              tone={summary.waiting ? 'warning' : 'positive'}
            />
            <StatCard
              label="Overdue targets"
              value={String(summary.overdue)}
              hint="Past target date and not closed"
              tone={summary.overdue ? 'danger' : 'positive'}
            />
            <StatCard
              label="Open gate blockers"
              value={String(summary.blocking)}
              hint="Marked as blocking the next stage"
              tone={summary.blocking ? 'danger' : 'positive'}
            />
          </div>

          <div className="panel p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex max-w-3xl gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 accent-text" aria-hidden />
                <div>
                  <p className="text-[11.5px] font-medium text-ink-soft">
                    Standard Delhi NCR building checklist · {STANDARD_ITEMS.length} requirements
                  </p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-ink-faint">
                    Covers land and zoning, building permit, structural approval, fire NOC, environment, AAI height,
                    metro influence, utilities, labour registrations, lifts, occupancy and renewal items. Add the
                    missing items, then edit each row for this site — the register stays project-specific.
                  </p>
                </div>
              </div>
              <Badge>{missing.length ? `${missing.length} not added` : 'All standard items present'}</Badge>
            </div>
            {rows.length ? (
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-hairline/70 pt-2.5 text-[10.5px] text-ink-faint">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="h-3 w-3" /> Target dates drive overdue checks
                </span>
                <span className="inline-flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> “Blocks next stage” needs a gate decision
                </span>
              </div>
            ) : null}
          </div>
        </>
      )}

      <ResourceWorkspace resourceKey="compliance-items" hideHeader />
    </div>
  );
}
