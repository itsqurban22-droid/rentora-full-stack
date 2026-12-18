import PDFDocument from 'pdfkit'

export function downloadReceipt(Property) {
  return async (req, res) => {
    const { id } = req.params
    const missing = () => res.status(404).json({ error: 'Receipt not found.' })
    if (!/^[a-f0-9]{24}$/.test(id)) return missing()
    const unit = await Property.findOne({ 'payments._id': id })
    const payment = unit?.payments.id(id)
    if (!payment || payment.voidedAt) return missing()
    const lease = unit.leases.id(payment.leaseId)
    const allowed = (req.user.role === 'tenant' && lease?.tenantId?.equals(req.user._id)) ||
      (req.user.role === 'landlord' && unit.owner.equals(req.user._id))
    if (!allowed) return missing()

    res.attachment('Rentora-' + payment.month + '-' + id + '.pdf')
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: 'Rentora rent receipt' } })
    doc.pipe(res)
    doc.font('Helvetica-Bold').fontSize(24).fillColor('#145ff1').text('Rentora')
    doc.moveDown(1.3).fontSize(13).fillColor('#425a7d').text('RENT RECEIPT')
    doc.moveDown(.4).fontSize(31).fillColor('#0b1c3f').text(
      (payment.amount / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' }) + ' USD')
    let y = 215
    for (const [label, value] of [
      ['Receipt ID', id], ['Received from', payment.payer], ['Recorded by', payment.landlord],
      ['Property', payment.property], ['Address', payment.address], ['Rent month', payment.month],
      ['Date received', payment.date], ['Payment method', payment.method], ['Reference', payment.reference],
    ]) {
      if (!value) continue
      doc.moveTo(48, y - 12).lineTo(547, y - 12).strokeColor('#dfe6f1').stroke()
      doc.font('Helvetica').fontSize(11).fillColor('#425a7d').text(label, 48, y)
      doc.font('Helvetica-Bold').fillColor('#0b1c3f').text(value.replace(/\s+/g, ' '), 205, y, { width: 342 })
      y = doc.y + 27
    }
    doc.font('Helvetica').fontSize(10).fillColor('#425a7d').text('This receipt reflects a payment recorded by the landlord.', 48, y)
    doc.end()
  }
}
