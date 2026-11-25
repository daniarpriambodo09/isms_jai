import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('server-only', () => ({}))

const mockQuery = vi.fn()
vi.mock('@/lib/db', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}))

import { updateItApprover, addItApprover } from './it-form-service'

describe('IT & Fingerprint Approver SQL parameterization', () => {
  beforeEach(() => {
    mockQuery.mockReset()
    // First calls come from ensureItFormTables (table/column checks), final call is UPDATE/INSERT RETURNING *
    mockQuery.mockResolvedValue({ rows: [{ id: 1, sections: [] }], rowCount: 1 })
  })

  it('uses $N::jsonb placeholder when updating sections in updateItApprover (no bare integer expression)', async () => {
    await updateItApprover(7, {
      person_name: 'Teguh Sunjoyo',
      email: 'development1@jai.co.id',
      sections: ['IT', 'PGA'],
    })

    const updateCall = mockQuery.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('UPDATE it_form_approvers SET')
    )
    expect(updateCall).toBeDefined()
    const [sql, params] = updateCall as [string, unknown[]]
    expect(sql).toContain('sections = $3::jsonb')
    expect(sql).not.toMatch(/sections = \d+(?!::)/)
    expect(params).toEqual(['Teguh Sunjoyo', 'development1@jai.co.id', '["IT","PGA"]', 7])
  })

  it('uses $11::jsonb cast when inserting sections in addItApprover', async () => {
    await addItApprover({
      form_code: 'ISMS-F-02-00-002',
      slot_number: 1,
      slot_label: 'MENYETUJUI / APPROVAL',
      role_title: 'Information Assets Administrator (IAA)',
      person_name: 'Teguh Sunjoyo',
      email: 'development1@jai.co.id',
      sections: [],
    })

    const insertCall = mockQuery.mock.calls.find(
      ([sql]) => typeof sql === 'string' && sql.includes('INSERT INTO it_form_approvers')
    )
    expect(insertCall).toBeDefined()
    const [sql] = insertCall as [string, unknown[]]
    expect(sql).toContain('$11::jsonb')
  })
})
