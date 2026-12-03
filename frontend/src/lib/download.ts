export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
}

export function saveCsv(fileName: string, headers: string[], rows: unknown[][]) {
  // BOM so Excel opens UTF-8 (Malayalam names) correctly.
  saveBlob(new Blob(['﻿' + toCsv(headers, rows)], { type: 'text/csv;charset=utf-8' }), fileName)
}
