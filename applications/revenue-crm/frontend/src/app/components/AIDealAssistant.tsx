import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'

import { api } from '../lib/api'
import { cx } from '../lib/cx'
import { Badge, Button, Textarea } from './ui'
import type { AIDealAnalysis, AIDraftEmailResponse, Deal } from '@shared/types'

export function AIDealAssistant({ deal }: { deal: Deal }) {
  const [loading, setLoading] = useState(false)
  const [analysis, setAnalysis] = useState<AIDealAnalysis | null>(null)
  const [drafting, setDrafting] = useState(false)
  const [draft, setDraft] = useState<AIDraftEmailResponse | null>(null)
  const [emailTone, setEmailTone] = useState<'confident' | 'friendly' | 'urgent'>('confident')
  const [copied, setCopied] = useState(false)
  const [editedBody, setEditedBody] = useState('')

  const runAnalysis = async () => {
    setLoading(true)
    try {
      const res = await api<AIDealAnalysis>('/ai/deal-analysis', {
        method: 'POST',
        json: {
          title: deal.title,
          value: deal.value,
          stage: deal.stage,
          companyName: deal.companyName,
          lastActivityDaysAgo: 3,
        },
      })
      setAnalysis(res)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const generateEmailDraft = async (type: 'follow_up' | 'proposal_review' | 'meeting_request') => {
    setDrafting(true)
    try {
      const res = await api<AIDraftEmailResponse>('/ai/draft-email', {
        method: 'POST',
        json: {
          recipientName: deal.contactName || 'Decision Maker',
          companyName: deal.companyName || undefined,
          contextType: type,
          tone: emailTone,
        },
      })
      setDraft(res)
      setEditedBody(res.body)
    } catch (err) {
      console.error(err)
    } finally {
      setDrafting(false)
    }
  }

  const copyToClipboard = () => {
    if (!draft) return
    navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${editedBody || draft.body}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="rounded-[8px] border border-white/10 bg-[#0E1424] p-4 shadow-card">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-7.5 place-items-center rounded-[6px] border border-blue-500/30 bg-blue-500/15 text-blue-400">
            <Bot className="size-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-[13px] font-bold text-white">Sales Intelligence Engine</h4>
              <Badge tone={analysis && !analysis.isHeuristic ? 'success' : 'neutral'}>
                {analysis?.modelUsed ?? 'Heuristic & Rules'}
              </Badge>
            </div>
            <p className="text-[11.5px] text-[#94A3B8]">
              Risk detection, closing strategies, and buyer communication
            </p>
          </div>
        </div>

        <Button
          size="sm"
          variant="secondary"
          loading={loading}
          onClick={runAnalysis}
        >
          <Sparkles className="size-3.5 text-blue-400" />
          {analysis ? 'Re-Analyze' : 'Analyze Opportunity'}
        </Button>
      </div>

      {/* Analysis Output */}
      <AnimatePresence>
        {analysis && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3.5 space-y-3.5"
          >
            {/* Win Probability Metric Card */}
            <div className="flex items-center justify-between rounded-[6px] border border-white/10 bg-[#141C30] p-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-blue-400" />
                <span className="text-[12.5px] font-semibold text-white">Calculated Win Likelihood</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cx(
                    'text-[15px] font-bold tabular-nums',
                    analysis.healthScore >= 75
                      ? 'text-[#10B981]'
                      : analysis.healthScore >= 45
                      ? 'text-[#F59E0B]'
                      : 'text-[#EF4444]',
                  )}
                >
                  {analysis.healthScore}%
                </span>
                <Badge
                  tone={
                    analysis.sentiment === 'bullish'
                      ? 'success'
                      : analysis.sentiment === 'neutral'
                      ? 'warning'
                      : 'danger'
                  }
                >
                  {analysis.sentiment.toUpperCase()}
                </Badge>
              </div>
            </div>

            {/* Strategic Insights */}
            {analysis.insights.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                  Observed Account Signals
                </span>
                <ul className="space-y-1">
                  {analysis.insights.map((ins, i) => (
                    <li key={i} className="flex items-start gap-2 text-[12px] text-[#CBD5E1]">
                      <span className="mt-1 size-1.5 rounded-full bg-blue-400 shrink-0" />
                      <span>{ins}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Key Risks & Vulnerabilities */}
            {analysis.keyRisks && analysis.keyRisks.length > 0 && (
              <div className="space-y-1.5 rounded-[6px] border border-red-500/20 bg-red-950/20 p-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-red-300 flex items-center gap-1.5">
                  <ShieldAlert className="size-3.5" /> Key Vulnerabilities & Delay Risks
                </span>
                <ul className="space-y-1">
                  {analysis.keyRisks.map((risk, i) => (
                    <li key={i} className="text-[11.5px] text-red-200/90 pl-2 border-l border-red-500/30">
                      {risk}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Closing Strategies & Action Items */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Recommended Revenue Action
              </span>
              <ul className="space-y-1.5">
                {analysis.recommendedActions.map((act, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-[5px] border border-white/5 bg-[#141C30] p-2 text-[12px] text-[#F8FAFC]"
                  >
                    <CheckCircle2 className="size-3.5 text-[#10B981] shrink-0 mt-0.5" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Email Drafter Section with User Review Required */}
      <div className="mt-4 border-t border-white/10 pt-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-bold text-white flex items-center gap-1.5">
            <Mail className="size-3.5 text-[#94A3B8]" />
            Client Communication Drafter
          </span>
          <div className="flex items-center gap-1 text-[11px]">
            {(['confident', 'friendly', 'urgent'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setEmailTone(t)}
                className={cx(
                  'rounded px-2 py-0.5 font-medium transition-colors cursor-pointer',
                  emailTone === t
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[#64748B] hover:text-white',
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="outline"
            loading={drafting}
            onClick={() => generateEmailDraft('follow_up')}
          >
            Draft Follow-up
          </Button>
          <Button
            size="xs"
            variant="outline"
            loading={drafting}
            onClick={() => generateEmailDraft('proposal_review')}
          >
            Review Pitch
          </Button>
          <Button
            size="xs"
            variant="outline"
            loading={drafting}
            onClick={() => generateEmailDraft('meeting_request')}
          >
            Meeting Request
          </Button>
        </div>

        {draft && (
          <div className="rounded-[6px] border border-white/10 bg-[#141C30] p-3 space-y-2">
            <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
              <span className="text-[12px] font-semibold text-white truncate max-w-[320px]">
                Subject: {draft.subject}
              </span>
              <Button size="xs" variant="secondary" onClick={copyToClipboard}>
                {copied ? <Check className="size-3 text-[#10B981]" /> : <Copy className="size-3" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <div className="space-y-1">
              <span className="text-[10.5px] text-[#64748B] block">Review & edit before sending:</span>
              <Textarea
                value={editedBody}
                onChange={(e) => setEditedBody(e.target.value)}
                className="text-[12px] bg-[#0E1424] min-h-[90px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
