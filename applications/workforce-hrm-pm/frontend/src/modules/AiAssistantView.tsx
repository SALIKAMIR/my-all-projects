import React, { useState } from 'react';
import { Sparkles, Bot, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../services/api';

export const AiAssistantView: React.FC = () => {
  const [prompt, setPrompt] = useState(
    'Architect a high-performance workforce and project operations delivery roadmap with Indian statutory payroll integration'
  );
  const [loading, setLoading] = useState(false);
  const [planResult, setPlanResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGeneratePlan = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/ai/generate-project-plan', {
        method: 'POST',
        body: JSON.stringify({ projectDescription: prompt }),
      });
      setPlanResult(res.data);
    } catch (err: any) {
      setError(err.message || 'AI request failed');
      setPlanResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] capitalize">AI assistant</h2>
          <p className="text-xs text-[var(--text-muted)]">Strategic project planning, risk mitigations and workload breakdown.</p>
        </div>
      </div>

      <div className="panel-surface rounded-xl p-5">
        <div className="flex items-center gap-2 text-[var(--accent)] mb-4">
          <Bot className="w-4 h-4" />
          <h3 className="text-sm font-semibold">Strategic project & resource planning assistant</h3>
        </div>

        <p className="text-xs text-[var(--text-muted)] mb-3">
          Describe an operational initiative or milestone to generate phased task structures and risk mitigations.
        </p>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          className="input-base mb-4"
          placeholder="e.g. Launch a new payroll-integrated project management module…"
        />

        <button
          onClick={handleGeneratePlan}
          disabled={loading || !prompt.trim()}
          className="btn-base btn-primary"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{loading ? 'Synthesizing roadmap…' : 'Generate project & workload plan'}</span>
        </button>
      </div>

      {error && (
        <div className="panel-surface rounded-xl p-5 border border-[var(--border-subtle)] text-sm text-[var(--text-secondary)]">
          <p className="font-semibold text-[var(--text-primary)] mb-1">AI unavailable</p>
          <p className="text-xs text-[var(--text-muted)]">{error}</p>
          <p className="text-xs text-[var(--text-muted)] mt-2">
            Configure <code>AI_API_KEY</code> on the server to enable genuine LLM-backed planning. No API keys are exposed to the browser.
          </p>
        </div>
      )}

      {planResult && (
        <div className="panel-elevated rounded-xl p-5 space-y-5">
          <h4 className="text-sm font-bold text-[var(--text-primary)]">{planResult.executiveSummary}</h4>

          <div>
            <h5 className="text-xs font-semibold text-[var(--accent)] uppercase tracking-wide mb-3">
              Recommended phased roadmap
            </h5>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {planResult.recommendedPhases.map((phase: any, i: number) => (
                <div key={i} className="p-3 bg-[var(--bg-surface-1)] border border-[var(--border-subtle)] rounded-lg text-xs">
                  <span className="font-semibold text-[var(--text-primary)] block">{phase.name}</span>
                  <span className="text-[11px] text-[var(--text-muted)] mt-1 block">
                    Estimated duration: {phase.estimatedWeeks} weeks
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h5 className="text-xs font-semibold text-[var(--accent)] uppercase tracking-wide mb-2">
              Key security & risk mitigations
            </h5>
            <ul className="list-disc list-inside space-y-1 text-xs text-[var(--text-secondary)]">
              {planResult.riskMitigations.map((risk: string, i: number) => (
                <li key={i}>{risk}</li>
              ))}
            </ul>
          </div>

          <div className="p-3 bg-[var(--bg-surface-1)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-muted)] flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
            <span>AI actions run in sandbox and must be approved before updating live records.</span>
          </div>
        </div>
      )}
    </div>
  );
};
