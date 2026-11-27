import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ProjectSummary } from '@/lib/types';
import { Select } from './ui/primitives';

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: () => api.get<{ projects: ProjectSummary[] }>('/api/projects'),
    staleTime: 30_000,
  });
}

export function ProjectPicker({
  value,
  onChange,
  allowAll = false,
  className = '',
  label = 'Project',
}: {
  value: string;
  onChange: (projectId: string) => void;
  allowAll?: boolean;
  className?: string;
  label?: string;
}) {
  const { data, isLoading, error } = useProjects();
  const projects = data?.projects ?? [];

  return (
    <label className={`flex items-center gap-2 text-xs text-ink-muted ${className}`}>
      <span className="sr-only sm:not-sr-only">{label}</span>
      <Select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-[200px]"
        disabled={isLoading || Boolean(error)}
        aria-label={label}
      >
        {allowAll ? <option value="">All projects</option> : null}
        {!allowAll && !value ? <option value="">Select a project…</option> : null}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.code} — {project.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
