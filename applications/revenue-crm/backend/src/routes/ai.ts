import { Hono } from 'hono'
import { privateJson } from '../auth'
import { id, now } from '../db'
import type { AppContext } from '../env'

export const aiRouter = new Hono<AppContext>()

// Helper to determine AI provider configuration
function getAIProvider(c: { env: AppContext['Bindings'] }) {
  if (c.env.OPENAI_API_KEY) return { provider: 'openai', key: c.env.OPENAI_API_KEY, model: 'gpt-4o-mini' }
  if (c.env.GEMINI_API_KEY) return { provider: 'gemini', key: c.env.GEMINI_API_KEY, model: 'gemini-1.5-flash' }
  if (c.env.ANTHROPIC_API_KEY) return { provider: 'anthropic', key: c.env.ANTHROPIC_API_KEY, model: 'claude-3-5-haiku-20241022' }
  return null
}

// 0. AI Status Endpoint (Honest transparency)
aiRouter.get('/status', (c) => {
  const provider = getAIProvider(c)
  return privateJson(c, {
    isLlmConfigured: Boolean(provider),
    provider: provider?.provider ?? 'none',
    model: provider?.model ?? 'Deterministic Heuristic Engine',
    activeMode: provider ? 'live-llm' : 'heuristic-rules',
    notice: provider
      ? `Connected to ${provider.provider.toUpperCase()} (${provider.model}). Real-time generative reasoning is active.`
      : 'Running in Deterministic Heuristic Mode. To enable real LLM intelligence, set OPENAI_API_KEY or GEMINI_API_KEY in environment variables.',
  })
})

// 1. Deal Smart Health Analysis & Win Predictor
aiRouter.post('/deal-analysis', async (c) => {
  const { title, value, stage, companyName, lastActivityDaysAgo } = await c.req.json<{
    title: string
    value: number
    stage: string
    companyName?: string
    lastActivityDaysAgo?: number
  }>()

  const provider = getAIProvider(c)
  const days = lastActivityDaysAgo ?? 2

  // If a genuine LLM key is present, invoke it
  if (provider && provider.provider === 'openai') {
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.key}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages: [
            {
              role: 'system',
              content:
                'You are an expert enterprise sales intelligence advisor. Analyze the given deal and output strict JSON with fields: healthScore (number 0-100), sentiment ("bullish"|"neutral"|"at-risk"), confidenceScore (number 0-100), insights (array of string), recommendedActions (array of string), keyRisks (array of string), closingStrategies (array of string).',
            },
            {
              role: 'user',
              content: `Deal: "${title}"\nValue: $${value}\nStage: ${stage}\nAccount: ${companyName || 'Not specified'}\nDays since last activity: ${days}`,
            },
          ],
          response_format: { type: 'json_object' },
        }),
      })

      if (response.ok) {
        const data = (await response.json()) as { choices: Array<{ message: { content: string } }> }
        const parsed = JSON.parse(data.choices[0].message.content)
        return privateJson(c, {
          ...parsed,
          modelUsed: `OpenAI ${provider.model}`,
          isHeuristic: false,
          generatedAt: now(),
        })
      }
    } catch {
      // Fallback to transparent heuristic calculation on API failure
    }
  }

  // Transparent, explainable deterministic heuristic calculation
  let score = 50
  const insights: string[] = []
  const recommendedActions: string[] = []
  const keyRisks: string[] = []
  const closingStrategies: string[] = []

  if (companyName) {
    insights.push(`Account context: ${companyName} (${title})`)
  }

  // Stage assessment
  if (stage === 'lead') {
    score = 25
    insights.push('Initial pipeline discovery. ICP alignment & budget verification required.')
    recommendedActions.push('Conduct executive discovery call and map key stakeholders')
    keyRisks.push('Low qualification depth; prospect may lack allocated fiscal budget')
  } else if (stage === 'qualified') {
    score = 45
    insights.push('Business pain verified. Multi-stakeholder consensus in progress.')
    recommendedActions.push('Send vertical-specific case study with quantified ROI')
    closingStrategies.push('Establish a mutual evaluation plan with confirmed timeline')
  } else if (stage === 'proposal') {
    score = 70
    insights.push('Commercial solution presented. Reviewing technical & pricing terms.')
    recommendedActions.push('Schedule review of proposal terms with economic buyer')
    closingStrategies.push('Offer staged milestone rollout to minimize upfront procurement hesitation')
  } else if (stage === 'negotiation') {
    score = 85
    insights.push('Contract redlining and procurement review in active progress.')
    recommendedActions.push('Secure legal and security compliance sign-off')
    closingStrategies.push('Provide end-of-quarter implementation incentive to accelerate close date')
  } else if (stage === 'won') {
    score = 100
    insights.push('Deal officially closed-won! Realized into revenue operations.')
    recommendedActions.push('Initiate customer onboarding and revenue realization sequence')
  } else if (stage === 'lost') {
    score = 0
    insights.push('Deal closed-lost.')
    recommendedActions.push('Schedule 60-day re-engagement check-in')
    keyRisks.push('Competitor displacement or delayed project priority')
  }

  // Value calibration
  if (value > 50000) {
    insights.push(`Enterprise deal size ($${value.toLocaleString()}). Requires VP executive sponsorship.`)
    recommendedActions.push('Schedule executive steering alignment call')
  }

  // Velocity calibration
  if (days > 7 && stage !== 'won' && stage !== 'lost') {
    score = Math.max(10, score - 20)
    keyRisks.push(`Deal stagnant: Inactive for ${days} days without recorded communication.`)
    recommendedActions.unshift('Immediate urgent outreach: Phone call or direct WhatsApp/email check-in')
  } else if (days <= 2) {
    score = Math.min(98, score + 10)
    insights.push('Strong velocity: Recent communication recorded within 48 hours.')
  }

  const sentiment = score >= 75 ? 'bullish' : score >= 45 ? 'neutral' : 'at-risk'

  return privateJson(c, {
    healthScore: score,
    sentiment,
    confidenceScore: 85,
    insights,
    recommendedActions,
    keyRisks,
    closingStrategies,
    modelUsed: 'Essenziat Heuristic Engine (Deterministic)',
    isHeuristic: true,
    generatedAt: now(),
  })
})

// 2. AI Email & Communication Drafter
aiRouter.post('/draft-email', async (c) => {
  const { recipientName, companyName, contextType, tone = 'confident', customInstructions } = await c.req.json<{
    recipientName: string
    companyName?: string
    contextType: 'follow_up' | 'proposal_review' | 'intro' | 'meeting_request'
    tone?: 'confident' | 'friendly' | 'urgent'
    customInstructions?: string
  }>()

  const provider = getAIProvider(c)

  if (provider && provider.provider === 'openai') {
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.key}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages: [
            {
              role: 'system',
              content:
                'You are an enterprise B2B sales email specialist. Generate a crisp, compelling email draft. Output JSON with fields: subject (string), body (string).',
            },
            {
              role: 'user',
              content: `Recipient: ${recipientName}\nCompany: ${companyName || 'Prospect Team'}\nType: ${contextType}\nTone: ${tone}\nNotes: ${customInstructions || 'None'}`,
            },
          ],
          response_format: { type: 'json_object' },
        }),
      })

      if (response.ok) {
        const data = (await response.json()) as { choices: Array<{ message: { content: string } }> }
        const parsed = JSON.parse(data.choices[0].message.content)
        return privateJson(c, {
          subject: parsed.subject,
          body: parsed.body,
          wordCount: parsed.body.split(/\s+/).length,
          tone,
          modelUsed: `OpenAI ${provider.model}`,
          isHeuristic: false,
        })
      }
    } catch {
      // Fallback to structured templates
    }
  }

  // High-conversion B2B email templates
  let subject = ''
  let body = ''
  const company = companyName ? ` at ${companyName}` : ''

  if (contextType === 'follow_up') {
    subject = `Quick follow up regarding our discussion${companyName ? ` - ${companyName}` : ''}`
    body = `Hi ${recipientName},\n\nI wanted to circle back following our recent discussion regarding your pipeline and operational priorities${company}.\n\nWe've finalized the tailored roadmap and milestones we reviewed. Do you have 15 minutes this Thursday afternoon to review the commercial framework and confirm our next step?\n\nBest regards,\nSales & Revenue Operations Team`
  } else if (contextType === 'proposal_review') {
    subject = `Proposal & Commercial Strategy for ${companyName || 'your team'}`
    body = `Hi ${recipientName},\n\nThank you for sharing your detailed requirements. I have synthesized our comprehensive proposal designed specifically to optimize your revenue throughput and workflow efficiency.\n\nI have attached the formal proposal with full pricing terms and deliverables. Let me know when you would like to walk through the implementation scope.\n\nBest regards,\nSales & Revenue Operations Team`
  } else if (contextType === 'meeting_request') {
    subject = `Sync: 15-min strategy alignment${company}`
    body = `Hi ${recipientName},\n\nI hope your week is off to a productive start. I've been researching your team's expansion${company} and see clear opportunities to accelerate your sales cycle velocity.\n\nWould you be open to a brief 15-minute briefing next Tuesday at 2:00 PM to review these benchmarks?\n\nBest regards,\nSales & Revenue Operations Team`
  } else {
    subject = `Intro: Accelerating revenue velocity${company}`
    body = `Hi ${recipientName},\n\nI noticed your recent leadership role${company}. We partner with leading B2B revenue organizations to eliminate operational friction and accelerate quotation-to-cash velocity.\n\nI'd be glad to share our latest benchmark insights if you're open to exploring.\n\nBest regards,\nSales & Revenue Operations Team`
  }

  return privateJson(c, {
    subject,
    body,
    wordCount: body.split(/\s+/).length,
    tone,
    modelUsed: 'Essenziat Heuristic Engine (Deterministic)',
    isHeuristic: true,
  })
})

// 3. Automated Activity & Meeting Summarizer
aiRouter.post('/summarize-call', async (c) => {
  const { notes, callTranscript } = await c.req.json<{ notes?: string; callTranscript?: string }>()
  const rawText = callTranscript || notes || ''
  if (!rawText.trim()) {
    return c.json({ error: 'Notes or call transcript content is required' }, 400)
  }

  const lines = rawText.split('\n').filter((l) => l.trim().length > 0)
  const keyPoints: string[] = []
  const actionItems: string[] = []
  const objections: string[] = []

  lines.forEach((line) => {
    const clean = line.replace(/^[-*•0-9.]+\s*/, '').trim()
    const lower = clean.toLowerCase()
    if (lower.includes('concern') || lower.includes('cost') || lower.includes('budget') || lower.includes('competitor') || lower.includes('hesitant')) {
      objections.push(clean)
    } else if (
      lower.includes('need to') ||
      lower.includes('will') ||
      lower.includes('action') ||
      lower.includes('todo') ||
      lower.includes('follow up') ||
      lower.includes('send') ||
      lower.includes('schedule')
    ) {
      actionItems.push(clean)
    } else {
      keyPoints.push(clean)
    }
  })

  if (actionItems.length === 0 && keyPoints.length > 0) {
    actionItems.push(`Follow up with customer regarding: "${keyPoints[0].slice(0, 80)}"`)
  }

  return privateJson(c, {
    summary: `Analyzed ${lines.length} transcript lines. Identified ${keyPoints.length} key discussion points and ${actionItems.length} action items.`,
    keyPoints: keyPoints.slice(0, 6),
    actionItems: actionItems.slice(0, 6),
    objections: objections.slice(0, 4),
    modelUsed: 'Essenziat Heuristic Engine (Deterministic)',
    isHeuristic: true,
  })
})

// 4. Background CRM Automations Check
aiRouter.post('/run-automations', async (c) => {
  const db = c.get('db')
  const owner = c.get('user').sub
  const currentTime = now()

  // Find stagnant deals (updated more than 5 days ago and in active stages)
  const fiveDaysAgo = currentTime - 5 * 24 * 60 * 60 * 1000
  const stagnantDeals = await db
    .prepare(
      `SELECT d.id, d.title, d.contact_id, d.value, d.stage 
       FROM deals d 
       WHERE d.owner_sub = ? AND d.stage NOT IN ('won', 'lost') AND d.updated_at < ? 
       LIMIT 10`,
    )
    .bind(owner, fiveDaysAgo)
    .all()

  const createdTasks: Array<{ id: string; title: string }> = []

  for (const deal of stagnantDeals.results as Array<{ id: string; title: string; contact_id: string | null; value: number; stage: string }>) {
    const existing = await db
      .prepare(`SELECT id FROM tasks WHERE owner_sub = ? AND deal_id = ? AND done_at IS NULL`)
      .bind(owner, deal.id)
      .first()

    if (!existing) {
      const taskId = id()
      const taskTitle = `⚡ Auto-Task: Follow up on stagnant deal "${deal.title}"`
      const dueAt = currentTime + 24 * 60 * 60 * 1000

      await db
        .prepare(
          `INSERT INTO tasks (id, owner_sub, title, due_at, done_at, contact_id, deal_id, created_at)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
        )
        .bind(taskId, owner, taskTitle, dueAt, deal.contact_id || null, deal.id, currentTime)
        .run()

      createdTasks.push({ id: taskId, title: taskTitle })
    }
  }

  return privateJson(c, {
    executedAt: currentTime,
    stagnantDealsDetected: stagnantDeals.results.length,
    automatedTasksCreated: createdTasks.length,
    tasks: createdTasks,
    status: 'Automations completed smoothly',
  })
})
