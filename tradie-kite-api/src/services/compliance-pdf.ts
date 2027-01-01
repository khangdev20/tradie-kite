import PDFDocument from 'pdfkit'
import type { PublicCompliance } from '@tradiemate/contracts'

/** A static, single-page summary. Never embed the bearer link in the PDF. */
export function compliancePdf(data: PublicCompliance): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: 'A4', margin: 0, info: { Title: 'Compliance profile' } })
    const chunks: Buffer[] = []
    pdf.on('data', chunk => chunks.push(chunk))
    pdf.on('error', reject)
    pdf.on('end', () => resolve(Buffer.concat(chunks)))
    pdf.registerFont('body', require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'))
    pdf.registerFont('bold', require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'))
    const green = '#0F5142', muted = '#526660'
    function line(text: string, x: number, y: number, width: number, size: number, bold = false, color = green) {
      pdf.font(bold ? 'bold' : 'body').fontSize(size).fillColor(color)
        .text(text.replace(/[\r\n]+/g, ' '), x, y, { width, height: size * 1.55, ellipsis: true })
    }
    const date = new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeZone: data.timezone })
    line('TradieKite', 40, 36, 220, 14, true)
    line('COMPLIANCE PROFILE', 421, 40, 136, 10, true, muted)
    line(data.businessName, 40, 80, 515, 23, true)
    line('ABN  ' + (data.abn || 'Not provided'), 40, 118, 515, 11, false, muted)
    line('Certificate holder', 40, 160, 280, 10, false, muted)
    line(data.holder, 40, 179, 515, 15, true)
    pdf.roundedRect(40, 222, 515, 34, 6).fill('#E6F7F1')
    line('Verified & unexpired', 52, 232, 300, 11, true)
    line('Expires', 428, 232, 115, 11, true)
    const ordered = [...data.documents].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
    ordered.slice(0, 7).forEach((doc, n) => {
      const y = 272 + n * 62
      line(doc.label, 52, y, 210, 11, true)
      line(doc.number ?? 'Number withheld', 270, y, 146, 10, false, muted)
      line(date.format(new Date(doc.expiresAt)), 428, y, 115, 11)
      line(doc.issuer || 'Issuer not listed', 52, y + 19, 491, 10, false, muted)
      pdf.rect(40, y + 46, 515, 0.6).fill('#DBE4E1')
    })
    if (ordered.length > 7) line('Showing the 7 earliest expiries of ' + ordered.length + ' records. See the live profile for all records.', 40, 710, 515, 10, true)
    line('Snapshot on ' + date.format(new Date()) + '  ·  ' + data.timezone, 40, 753, 515, 10, true)
    line('Check the live profile for current verification. This summary is not an original certificate.', 40, 775, 515, 10, false, muted)
    pdf.end()
  })
}
