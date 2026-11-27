import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Building2, FolderKanban, Maximize2, MapPin, Minimize2 } from 'lucide-react';
import { ENGINEERING_TABS } from './navigation';
import { useProjects } from '@/components/ProjectPicker';
import { api } from '@/lib/api';
import { Select } from '@/components/ui/primitives';

/**
 * Building Studio shell.
 *
 * One workspace, contextual tabs, a bright engineering surface and a real
 * fullscreen mode. Fullscreen uses the browser Fullscreen API on this shell so
 * the rest of the application is hidden by the browser itself; when the API is
 * unavailable a layout-level fallback hides the application chrome instead.
 * Neither path unmounts the studio, so project/drawing/tool state survives.
 */
export function EngineeringLayout({ children }: { children: React.ReactNode }) {
  const shellRef = useRef<HTMLDivElement>(null);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const [layoutFullscreen, setLayoutFullscreen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const projects = useProjects();

  // Drawing routes carry their project in the record itself. Resolve it here so
  // the shared project bar is correct even when the user opened a deep link.
  const routeDrawingId =
    location.pathname.match(/^\/(?:design|engineering\/(?:model|bim|quantities|revisions))\/([0-9a-fA-F-]{36})$/)?.[1] ?? '';
  const drawingContext = useQuery({
    queryKey: ['engineering-drawing', routeDrawingId],
    queryFn: () => api.get<{ drawing: { projectId: string } }>(`engineering/drawing/${routeDrawingId}`),
    enabled: !projectId && Boolean(routeDrawingId),
  });
  const activeProjectId = projectId || drawingContext.data?.drawing.projectId || '';
  const selectedProject =
    (projects.data?.projects ?? []).find((project) => project.id === activeProjectId) ?? null;

  const changeProject = (next: string) => {
    const search = new URLSearchParams(params);
    if (next) search.set('projectId', next);
    else search.delete('projectId');
    // Drop drawing/building context that belonged to the previous project.
    search.delete('drawingId');
    search.delete('buildingId');
    search.delete('floorId');
    const query = search.toString();
    // A drawing path belongs to the old project; leave it for the workspace
    // index so the next project cannot inherit a foreign drawing.
    const drawingBase = location.pathname.match(
      /^\/(design|engineering\/(?:model|bim|quantities|revisions))\/[0-9a-fA-F-]{36}$/,
    );
    const pathname = drawingBase ? `/${drawingBase[1]}` : location.pathname;
    navigate({ pathname, search: query ? `?${query}` : '' });
  };

  useEffect(() => {
    const onChange = () => setBrowserFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('studio-faux-fullscreen', layoutFullscreen);
    return () => document.body.classList.remove('studio-faux-fullscreen');
  }, [layoutFullscreen]);

  const fullscreen = browserFullscreen || layoutFullscreen;

  const toggleFullscreen = useCallback(async () => {
    const shell = shellRef.current;
    if (fullscreen) {
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          /* the browser already left fullscreen */
        }
      }
      setLayoutFullscreen(false);
      return;
    }
    if (shell?.requestFullscreen && document.fullscreenEnabled) {
      try {
        // Some embedded browsers never settle requestFullscreen(); race it so
        // the workspace still expands through the layout-level fallback.
        await Promise.race([
          shell.requestFullscreen(),
          new Promise((resolve) => setTimeout(resolve, 450)),
        ]);
        if (document.fullscreenElement) return;
      } catch {
        /* fall through to the layout-level mode */
      }
    }
    setLayoutFullscreen(true);
  }, [fullscreen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && layoutFullscreen) setLayoutFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layoutFullscreen]);

  return (
    <div
      ref={shellRef}
      className={`studio-shell ${fullscreen ? 'studio-shell--fullscreen' : ''}`}
      data-studio-fullscreen={fullscreen ? 'true' : 'false'}
    >
      <div className="studio-ambient" aria-hidden />

      <header className="studio-header">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="studio-mark" aria-hidden>
            BS
          </span>
          <div className="min-w-0">
            <p className="studio-eyebrow">Engineering</p>
            <h1 className="truncate font-display text-[15px] font-semibold text-ink">Building Studio</h1>
          </div>
        </div>

        <nav className="studio-tabs scroll-thin" aria-label="Building Studio sections">
          {ENGINEERING_TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={{ pathname: tab.to, search: location.search }}
              end
              className={({ isActive }) => `studio-tab ${isActive ? 'studio-tab--active' : ''}`}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={toggleFullscreen} className="studio-control" aria-pressed={fullscreen}>
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
          </button>
          <Link to="/projects" className="studio-control studio-control--ghost">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit studio</span>
          </Link>
        </div>
      </header>

      <div className="studio-context" aria-label="Studio project context">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span className="studio-context-icon" aria-hidden>
            <FolderKanban className="h-3.5 w-3.5" />
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Project</span>
          <Select
            value={activeProjectId}
            onChange={(event) => changeProject(event.target.value)}
            className="h-8 w-auto min-w-[210px] max-w-[320px] text-[12px]"
            aria-label="Studio project"
            disabled={projects.isLoading}
          >
            <option value="">{projects.isLoading ? 'Loading projects…' : 'Select a project…'}</option>
            {(projects.data?.projects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.code} — {project.name}
              </option>
            ))}
          </Select>
          {selectedProject ? (
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-ink-muted">
              <span className="flex items-center gap-1">
                <Building2 className="h-3 w-3 text-ink-faint" />
                {selectedProject.project_type.replace(/_/g, ' ')}
              </span>
              {selectedProject.city || selectedProject.country ? (
                <span className="flex items-center gap-1 truncate">
                  <MapPin className="h-3 w-3 text-ink-faint" />
                  {[selectedProject.city, selectedProject.country].filter(Boolean).join(', ')}
                </span>
              ) : null}
              <Link to={`/projects/${selectedProject.id}`} className="accent-text hover:underline">
                Open project
              </Link>
            </div>
          ) : (
            <Link to="/projects" className="text-[11px] accent-text hover:underline">
              Manage projects
            </Link>
          )}
        </div>
        <p className="hidden shrink-0 text-[10px] text-ink-faint lg:block">
          This project applies to every tool below. A drawing or 3D model is not required to start.
        </p>
      </div>

      <div className="studio-body">{children}</div>
    </div>
  );
}
