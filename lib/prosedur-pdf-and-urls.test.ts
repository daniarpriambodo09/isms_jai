import { describe, expect, it, vi } from 'vitest'
import fs from 'fs'
import path from 'path'
import { NextRequest } from 'next/server'
import { API_BASE_PATH } from '@/lib/config'

vi.mock('server-only', () => ({}))

import { buildProcedureSignedPdf, latestTimestamp, toJakartaIsoDate } from '@/lib/procedure-esign-pdf'
import { GET as approverTokenLoginGet } from '@/app/api/auth/approver-token-login/route'

describe('Prosedur ISMS signed PDF & Date handling', () => {
  it('picks chronological latest timestamp from pg Date objects and converts WIB calendar date', () => {
    const d1 = new Date('2026-10-12T09:02:53.756Z')
    const d2 = new Date('2026-10-20T18:30:00.000Z') // 21 Oct 2026 01:30 WIB
    const d3 = new Date('2026-10-15T09:02:35.668Z')

    const latest = latestTimestamp([d1, d2, d3, null, undefined, 'invalid-date'])
    expect(latest).toBe('2026-10-20T18:30:00.000Z')
    expect(toJakartaIsoDate(latest)).toBe('2026-10-21')
    expect(toJakartaIsoDate(null)).toBeNull()
    expect(toJakartaIsoDate('invalid')).toBeNull()
  })

  it('builds signed PDF for Struktur Organisasi without crashing on Date values or out-of-range slots', async () => {
    const docsDir = path.join(process.cwd(), 'storage', 'documents')
    const strukturFile = fs.existsSync(docsDir)
      ? fs.readdirSync(docsDir).find((f) => f.includes('Struktur_Organisasi') && f.endsWith('.pdf'))
      : undefined

    const filePath = strukturFile ? `documents/${strukturFile}` : 'documents/__missing_for_fallback_test__.pdf'

    const bytes = await buildProcedureSignedPdf({
      kindLabel: 'Prosedur ISMS',
      controlNo: 'ISMS-B-001',
      title: 'Struktur Organisasi Penerapan ISMS di PT. JAI',
      revision: 15,
      effDate: '2026-10-20',
      filePath,
      status: 'approved',
      verifyBase: `http://10.62.230.51${API_BASE_PATH}/verifikasi-pengesahan?code=`,
      steps: [
        {
          roleCode: 'DIR',
          roleTitle: 'DIREKTUR UTAMA',
          name: 'Naufal Aqil',
          status: 'approved',
          decidedAt: new Date('2026-10-20T08:53:01.727Z') as unknown as string,
          verificationCode: 'PRS-1141-36EB8E96',
          note: null,
        },
        {
          roleCode: 'PREP',
          roleTitle: 'Prepared',
          name: 'Tester',
          status: 'approved',
          decidedAt: null,
          verificationCode: 'PRS-1140-DD464B95',
          note: null,
        },
      ],
      slots: [
        {
          role_code: 'DIR',
          page: 0,
          x: 0.62,
          y: 0.21,
          w: 0.055,
          h: 0.025,
          date: { x: 0.74, y: 0.21, w: 0.16, h: 0.025 },
          noQr: false,
        },
        {
          // Out-of-range page must be ignored rather than throwing
          role_code: 'DIR',
          page: 99,
          x: 0.5,
          y: 0.5,
          w: 0.1,
          h: 0.1,
          date: null,
          noQr: false,
        },
      ],
      effDateStamp: null,
    })

    expect(bytes).toBeInstanceOf(Uint8Array)
    expect(Buffer.from(bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-')
    expect(bytes.length).toBeGreaterThan(1000)
  })
})

describe('BasePath URL normalization & regression checks', () => {
  it('approver-token-login prepends API_BASE_PATH once for relative next URLs', async () => {
    const reqWithoutBase = new NextRequest(
      `http://10.62.230.51${API_BASE_PATH}/api/auth/approver-token-login?next=${encodeURIComponent('/konfirmasi-approval?token=abc')}`
    )
    const res1 = await approverTokenLoginGet(reqWithoutBase)
    const loc1 = res1.headers.get('location') ?? ''
    expect(loc1).toBe(`http://10.62.230.51${API_BASE_PATH}/konfirmasi-approval?token=abc`)

    const reqWithBase = new NextRequest(
      `http://10.62.230.51${API_BASE_PATH}/api/auth/approver-token-login?next=${encodeURIComponent(`${API_BASE_PATH}/konfirmasi-approval?token=abc`)}`
    )
    const res2 = await approverTokenLoginGet(reqWithBase)
    const loc2 = res2.headers.get('location') ?? ''
    expect(loc2).toBe(`http://10.62.230.51${API_BASE_PATH}/konfirmasi-approval?token=abc`)
    expect(loc2).not.toContain(`${API_BASE_PATH}${API_BASE_PATH}`)
  })

  it('photo-notify does not double-prefix API_BASE_PATH', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'lib', 'photo-notify.ts'), 'utf8')
    expect(src).not.toContain('${base}${API_BASE_PATH}')
  })

  it('kelola-izin-alat-it has no bare /api/ fetches or PDF links missing API_BASE_PATH', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'app', 'kelola-izin-alat-it', 'page.tsx'), 'utf8')
    expect(src).not.toMatch(/fetch\(\s*['"`]\/api\//)
    expect(src).not.toMatch(/href=\{`\/api\//)
  })
})

describe('Visitor Approver isolation from Department PIC Approvers', () => {
  it('GET /api/pic-approvers filters out is_visitor_default rows and POST sets is_visitor_default = false', () => {
    const routeSrc = fs.readFileSync(path.join(process.cwd(), 'app', 'api', 'pic-approvers', 'route.ts'), 'utf8')
    expect(routeSrc).toContain('COALESCE(p.is_visitor_default, false) = false')
    expect(routeSrc).toContain('INSERT INTO pic_approvers (name, department_id, is_visitor_default) VALUES ($1, $2, false)')

    const idRouteSrc = fs.readFileSync(path.join(process.cwd(), 'app', 'api', 'pic-approvers', '[id]', 'route.ts'), 'utf8')
    expect(idRouteSrc).toContain('COALESCE(is_visitor_default, false) = false')
  })

  it('photo-video-requests never falls back to department PIC for visitor and excludes visitor default from internal', () => {
    const reqSrc = fs.readFileSync(path.join(process.cwd(), 'app', 'api', 'photo-video-requests', 'route.ts'), 'utf8')
    expect(reqSrc).toContain('WHERE id = $1 AND COALESCE(is_visitor_default, false) = false')
    expect(reqSrc).not.toContain('SELECT id, full_name, name, title FROM pic_approvers ORDER BY id ASC LIMIT 1')
  })
})
