import React, { useState } from 'react';
import { Briefcase, Users, Plus } from 'lucide-react';
import { apiRequest } from '../services/api';

interface RecruitmentViewProps {
  onRefresh: () => void;
}

export const RecruitmentView: React.FC<RecruitmentViewProps> = ({ onRefresh }) => {
  const [jobs, setJobs] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [j, c] = await Promise.all([
        apiRequest('/recruitment/jobs'),
        apiRequest('/recruitment/candidates'),
      ]);
      setJobs(j.data ?? []);
      setCandidates(c.data ?? []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); }, []);

  const createJob = async () => {
    if (!title.trim()) return;
    await apiRequest('/recruitment/jobs', { method: 'POST', body: JSON.stringify({ title }) });
    setTitle('');
    load();
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Recruitment (ATS)</h2>
          <p className="text-xs text-[var(--text-muted)]">Job openings and candidates.</p>
        </div>
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New job title" className="input-base" />
          <button onClick={createJob} className="btn-base btn-primary"><Plus className="w-3.5 h-3.5" /> Add job</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="panel-surface rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3 flex items-center gap-2"><Briefcase className="w-4 h-4" /> Job openings ({jobs.length})</h3>
          <ul className="space-y-2 text-xs">
            {jobs.map((j) => (
              <li key={j.id} className="p-2 bg-[var(--bg-surface-1)] rounded border border-[var(--border-subtle)]">
                <span className="font-semibold text-[var(--text-primary)]">{j.title}</span>
                <span className="text-[var(--text-muted)] ml-2">{j.status} · {j.openings} opening(s)</span>
              </li>
            ))}
            {jobs.length === 0 && <li className="text-[var(--text-muted)]">No jobs yet.</li>}
          </ul>
        </div>
        <div className="panel-surface rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] mb-3 flex items-center gap-2"><Users className="w-4 h-4" /> Candidates ({candidates.length})</h3>
          <ul className="space-y-2 text-xs">
            {candidates.map((c) => (
              <li key={c.id} className="p-2 bg-[var(--bg-surface-1)] rounded border border-[var(--border-subtle)]">
                <span className="font-semibold text-[var(--text-primary)]">{c.fullName}</span>
                <span className="text-[var(--text-muted)] ml-2">{c.stage} · {c.email}</span>
              </li>
            ))}
            {candidates.length === 0 && <li className="text-[var(--text-muted)]">No candidates yet.</li>}
          </ul>
        </div>
      </div>
      {loading && <p className="text-xs text-[var(--text-muted)]">Loading…</p>}
    </div>
  );
};