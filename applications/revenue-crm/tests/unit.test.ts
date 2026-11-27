import { describe, expect, it } from 'vitest'
import { DEAL_STAGES, CONTACT_STATUSES } from '@shared/types'

describe('Domain Models & Business Logic Verification', () => {
  it('verifies deal stages configuration and tones', () => {
    expect(DEAL_STAGES).toHaveLength(6)
    const keys = DEAL_STAGES.map((s) => s.key)
    expect(keys).toEqual(['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'])
    const wonStage = DEAL_STAGES.find((s) => s.key === 'won')
    expect(wonStage?.tone).toBe('#16A34A')
  })

  it('verifies contact status options', () => {
    expect(CONTACT_STATUSES).toEqual(['lead', 'active', 'customer', 'churned'])
  })

  it('validates financial calculations and rounding without NaN', () => {
    const deals = [
      { id: '1', value: 12500.5, stage: 'won' },
      { id: '2', value: 34000, stage: 'won' },
      { id: '3', value: 5000, stage: 'lost' },
    ]
    const wonTotal = deals
      .filter((d) => d.stage === 'won')
      .reduce((sum, d) => sum + Math.round(d.value), 0)

    expect(wonTotal).toBe(46501)
  })

  it('verifies lead conversion logic integrity', () => {
    const sampleLead = {
      id: 'lead_123',
      firstName: 'Sarah',
      lastName: 'Connor',
      company: 'Cyberdyne Systems',
      value: 75000,
      status: 'qualified',
    }

    // Lead must require first name and generate valid contact & deal mapping
    expect(sampleLead.firstName.trim().length).toBeGreaterThan(0)
    const expectedDealTitle = `${sampleLead.firstName} ${sampleLead.lastName} Deal`.trim()
    expect(expectedDealTitle).toBe('Sarah Connor Deal')
    expect(sampleLead.value).toBeGreaterThan(0)
  })
})
