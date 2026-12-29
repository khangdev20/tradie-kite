import { createHash } from 'node:crypto'
import PDFDocument from 'pdfkit'
import type { TaxReportResponse } from '@tradiemate/contracts'
import type { ResolvedOrg } from './internal-org.service'
import { GSTService } from './gst.service'
import { getSignedS3Url, uploadToS3 } from './s3.service'

export async function exportTaxReport(org: ResolvedOrg, report: TaxReportResponse) {
  const doc = new PDFDocument({ size: 'A4', margin: 52 })
  const chunks: Buffer[] = []
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })
  const { from, to, totals, bas } = report
  const heading = (name: string, first: string, last: string) => {
    doc.moveDown().font('Helvetica-Bold').fontSize(15).text(name)
    doc.font('Helvetica').fontSize(11).text(`${first} to ${last}   /   ${org.timezone}`).moveDown()
  }
  const line = (label: string, cents: number) => {
    const y = doc.y
    doc.text(label, 52, y, { width: 310 })
    doc.text(GSTService.toAUD(cents), 363, y, { align: 'right', width: 180 })
    doc.moveDown(0.45)
  }
  doc.font('Helvetica-Bold').fontSize(20).text('Tax report   /   AUD')
  doc.font('Helvetica').fontSize(12).text(org.name)
  heading(report.period === 'year' ? 'Financial year to date' : report.period === 'month' ? 'Month to date' : 'Quarter to date', from, to)
  line('Income received', totals.incomeCents)
  line('Expenses', totals.expensesCents)
  line('GST collected', totals.gstCollectedCents)
  line('GST on expenses', totals.gstOnExpensesCents)
  line('Period GST balance', totals.gstBalanceCents)
  if (bas) {
    heading('Current quarter BAS estimate', bas.from, bas.to)
    line('Sales including GST', bas.salesInclGstCents)
    line('GST collected', bas.gstCollectedCents)
    line('GST on expenses', bas.gstOnExpensesCents)
    line(bas.basGstToPayCents < 0 ? 'Estimated refund' : 'Estimated GST to pay', Math.abs(bas.basGstToPayCents))
  }
  doc.fontSize(10).text(report.exclusions.join('. ') + '.', 52, doc.y + 20, { width: 491 })
  doc.moveDown().text('This is an estimate based on your payment history. It is not tax or legal advice. Check your figures with a registered tax agent.')
  doc.end()

  const digest = createHash('sha256').update(JSON.stringify({ org: org.name, report })).digest('hex')
  const key = `tax-reports/${org.orgId}/${digest}.pdf`
  await uploadToS3(key, await result, 'application/pdf')
  return { url: await getSignedS3Url(key, 60, {
    responseContentType: 'application/pdf',
    responseContentDisposition: `inline; filename="tax-report-${from}-to-${to}.pdf"`,
  }) }
}
