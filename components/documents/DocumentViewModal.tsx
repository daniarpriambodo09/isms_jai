// components/documents/DocumentViewModal.tsx
'use client'

import { useEffect, useState } from 'react'
import { Download, Maximize2, Minimize2, X } from 'lucide-react'
import PDFViewer from '@/components/documents/PDFViewer'
import ExcelViewer from '@/components/documents/ExcelViewer'
import { API_BASE_PATH } from '@/lib/config'
import { useEscapeClose } from '@/hooks/useEscapeClose'

const EXCEL_MIME_TYPES = [
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]

function kindOf(mimeType: string, filePath: string) {
  const extension = filePath.split('.').pop()?.toLowerCase() ?? ''
  if (mimeType.startsWith('video/')) return 'video'
  if (mimeType.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'].includes(extension)) return 'image'
  if (mimeType === 'application/pdf' || extension === 'pdf') return 'pdf'
  if (EXCEL_MIME_TYPES.includes(mimeType) || ['xls', 'xlsx'].includes(extension)) return 'excel'
  return 'other'
}

export function DocumentViewModal({
  open,
  onClose,
  filePath,
  fileName,
  mimeType = 'application/pdf',
  sourceUrl,
  badge,
}: {
  open: boolean
  onClose: () => void
  filePath: string
  fileName: string
  /** Defaults to PDF since most callers only ever hold PDFs. Pass the real
      mime type (or rely on the file extension) to route to the right
      preview — video, image, Excel, or a plain "open file" fallback for
      anything else (PPT, DOC, ...) that can't be rendered inline. */
  mimeType?: string
  /** PDF only: show this URL instead of the stored file (e.g. the signed PDF). */
  sourceUrl?: string
  /** Optional label next to the title, e.g. "Bertanda tangan (QR)". */
  badge?: React.ReactNode
}) {
  useEscapeClose(open, onClose)
  // Full-screen view (wide documents such as the ISMS organisation chart).
  const [full, setFull] = useState(false)
  useEffect(() => { if (!open) setFull(false) }, [open])

  if (!open) return null

  const kind = kindOf(mimeType, filePath)
  const serveUrl = `${API_BASE_PATH}/api/files/serve?path=${encodeURIComponent(filePath)}`
  const isCompact = kind === 'video' || kind === 'other'

  return (
    // Opens with a fade + rise (.modal-backdrop / .modal-card in globals.css);
    // a click on the dimmed area closes it, like Escape.
    <div className={`modal-backdrop fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_oklch,_var(--p-950)_50%,_transparent)] ${full ? 'p-0' : 'p-4 max-[680px]:p-2'}`} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={fileName} onClick={(event) => event.stopPropagation()} className={`modal-card flex w-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_20px_50px_color-mix(in_oklch,_var(--p-950)_25%,_transparent)] ${isCompact ? 'max-w-[960px]' : full ? 'h-[100dvh] max-w-none rounded-none' : 'h-[94vh] max-w-[min(1400px,96vw)] max-[680px]:h-[92dvh]'}`}>
        <div className="flex items-center justify-between border-b border-[color:var(--p-border)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="truncate text-[14px] font-semibold text-[color:var(--p-800)]">{fileName}</h2>
            {badge}
          </div>
          <div className="flex flex-none items-center gap-1">
          {!isCompact && (
            <button
              type="button"
              onClick={() => setFull((v) => !v)}
              aria-label={full ? 'Perkecil tampilan' : 'Tampilan layar penuh'}
              title={full ? 'Perkecil tampilan' : 'Layar penuh'}
              className="grid h-8 w-8 place-items-center rounded-full text-[color:var(--p-muted2)] hover:bg-[color:var(--p-surface2)]"
            >
              {full ? <Minimize2 className="w-[17px]" /> : <Maximize2 className="w-[17px]" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="grid h-8 w-8 flex-none place-items-center rounded-full text-[color:var(--p-muted2)] hover:bg-[color:var(--p-surface2)]"
          >
            <X className="w-[18px]" />
          </button>
          </div>
        </div>
        {kind === 'video' && (
          <video controls autoPlay src={serveUrl} className="max-h-[80vh] w-full bg-black" />
        )}
        {kind === 'image' && (
          <div className="flex-1 overflow-auto bg-slate-50 p-4"><img src={serveUrl} alt={fileName} className="mx-auto max-w-full" /></div>
        )}
        {kind === 'pdf' && (
          <div className="flex-1 overflow-auto"><PDFViewer filePath={filePath} fileName={fileName} sourceUrl={sourceUrl} /></div>
        )}
        {kind === 'excel' && (
          <div className="flex-1 overflow-auto"><ExcelViewer filePath={filePath} fileName={fileName} /></div>
        )}
        {kind === 'other' && (
          <div className="flex flex-col items-center gap-4 px-6 py-16 text-center">
            <p className="text-sm text-[color:var(--p-ink2)]">Tipe file ini tidak dapat ditampilkan langsung di browser — silakan download untuk membukanya.</p>
            <a
              href={serveUrl}
              download={fileName}
              className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--p-800)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--p-750)]"
            >
              <Download className="size-4" /> Download File
            </a>
          </div>
        )}
      </div>
    </div>
  )
}