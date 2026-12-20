/**
 * Security-hardened export generators for CSV, Plain Text, and HTML reports.
 *  - Escapes HTML entities to prevent XSS in downloadable/emailed HTML.
 *  - Neutralizes CSV formula injection (=, +, -, @, \t, \r) on text cells.
 */

export const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const safeCsvCell = (value) => {
  const str = String(value ?? '');
  const needsPrefix = /^[=+\-@\t\r]/.test(str);
  const sanitized = needsPrefix ? `'${str}` : str;
  return `"${sanitized.replaceAll('"', '""')}"`;
};

const formatINR = (val) =>
  `INR ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const buildCsvExport = (run) => {
  const headers = [
    'Invoice Number',
    'Order ID',
    'PO Number',
    'Customer',
    'Payment Method',
    'Gross Amount',
    'Referral Fee (10%)',
    'Closing Fee',
    'Shipping Fee',
    'Gateway Fee',
    'GST (18%)',
    'Total Deductions',
    'Net Payable',
    'Payment Voucher',
    'Status',
    'Audit Flags',
  ];

  const dedByInv = new Map((run.output2FeeDeductions || []).map((d) => [d.invoiceNumber, d]));
  const rows = (run.output1InvoiceMatches || []).map((m) => {
    const d = dedByInv.get(m.invoiceNumber) || {};
    return [
      m.invoiceNumber,
      m.orderId,
      m.poNumber,
      m.customerName,
      m.paymentMethod,
      m.grossInvoiceAmount,
      d.referralFee ?? 0,
      d.closingFee ?? 0,
      d.shippingLogisticsFee ?? 0,
      d.paymentGatewayFee ?? 0,
      d.gstOnPlatformFee ?? 0,
      d.totalPlatformDeductions ?? 0,
      m.netRemittancePayable,
      m.paymentVoucherId,
      m.reconciliationStatus,
      (m.auditFlags || []).join('; '),
    ]
      .map(safeCsvCell)
      .join(',');
  });

  return [headers.map(safeCsvCell).join(','), ...rows].join('\r\n');
};

export const buildTextExport = (run) => {
  const m = run.metrics;
  const lines = [
    '='.repeat(72),
    `RECONFLOW B2B SALES RECONCILIATION REPORT`,
    `Run Name: ${run.runName}`,
    `Run ID:   ${run._id}`,
    `Date:     ${new Date(run.createdAt).toISOString()}`,
    '='.repeat(72),
    `OVERALL STATUS: ${run.overallStatus} (Review State: ${run.reviewState})`,
    `Orders: ${m.deliveredCount} Delivered | ${m.discardedCount} Discarded | ${m.totalRawOrders} Total`,
    `Gross Delivered:     ${formatINR(m.totalGrossDelivered)}`,
    `Platform Deductions: ${formatINR(m.totalDeductions)}`,
    `Net Payable:         ${formatINR(m.totalNetPayable)}`,
    `COD Net:             ${formatINR(m.codTotalNet)} (${m.codCount} orders)`,
    `E-Payment Net:       ${formatINR(m.epaymentTotalNet)} (${m.epaymentCount} orders)`,
    `Threshold (${formatINR(run.config.minPayoutThreshold)}): ${m.isThresholdMet ? 'MET' : 'NOT MET'}`,
    '-'.repeat(72),
    'INVOICE-TO-PAYMENT MATCHES:',
    ...run.output1InvoiceMatches.map(
      (i) =>
        `  ${i.invoiceNumber} | ${i.paymentMethod} | Gross ${formatINR(i.grossInvoiceAmount)} | Net ${formatINR(i.netRemittancePayable)} | ${i.paymentVoucherId} | ${i.reconciliationStatus}`
    ),
    '-'.repeat(72),
    'DISCREPANCIES:',
    ...(run.discrepancies.length
      ? run.discrepancies.map((d, idx) => `  ${idx + 1}. [${d.discrepancyType}] ${d.invoiceNumber || ''} ${d.itemId ? `(${d.itemId})` : ''}: ${d.description}`)
      : ['  None — all matched cleanly.']),
    '-'.repeat(72),
    `EXECUTIVE SUMMARY (${run.summarySource}):`,
    run.summaryText || 'N/A',
    '='.repeat(72),
  ];
  return lines.join('\n');
};

export const buildHtmlExport = (run) => {
  const m = run.metrics;
  const matchRows = (run.output1InvoiceMatches || [])
    .map(
      (i) => `
      <tr>
        <td>${escapeHtml(i.invoiceNumber)}</td>
        <td>${escapeHtml(i.poNumber)}</td>
        <td>${escapeHtml(i.paymentMethod)}</td>
        <td style="text-align:right">${escapeHtml(formatINR(i.grossInvoiceAmount))}</td>
        <td style="text-align:right">${escapeHtml(formatINR(i.netRemittancePayable))}</td>
        <td><code>${escapeHtml(i.paymentVoucherId)}</code></td>
        <td><strong>${escapeHtml(i.reconciliationStatus)}</strong></td>
      </tr>`
    )
    .join('');

  const discItems = (run.discrepancies || []).length
    ? `<ul>${run.discrepancies
        .map(
          (d) =>
            `<li><strong>${escapeHtml(d.discrepancyType)}</strong>${d.invoiceNumber ? ` (${escapeHtml(d.invoiceNumber)})` : ''}: ${escapeHtml(d.description)}</li>`
        )
        .join('')}</ul>`
    : '<p style="color:#065f46">No discrepancies detected — all matched cleanly.</p>';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>ReconFlow Report - ${escapeHtml(run.runName)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #1f2937; max-width: 900px; margin: 24px auto; padding: 0 16px; line-height: 1.5; }
    .header { background: #0f172a; color: #fff; padding: 20px 24px; border-radius: 10px; }
    .cards { display: flex; gap: 12px; margin: 16px 0; flex-wrap: wrap; }
    .card { flex: 1; min-width: 160px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; }
    .label { font-size: 12px; color: #64748b; text-transform: uppercase; }
    .val { font-size: 18px; font-weight: bold; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    pre { background: #f8fafc; border: 1px solid #e2e8f0; padding: 14px; border-radius: 8px; white-space: pre-wrap; }
  </style>
</head>
<body>
  <div class="header">
    <h1 style="margin:0;font-size:20px;">ReconFlow B2B Sales Reconciliation Report</h1>
    <p style="margin:6px 0 0;opacity:0.85;">${escapeHtml(run.runName)} &bull; Status: <strong>${escapeHtml(run.overallStatus)}</strong></p>
  </div>
  <div class="cards">
    <div class="card"><div class="label">Gross Delivered</div><div class="val">${escapeHtml(formatINR(m.totalGrossDelivered))}</div></div>
    <div class="card"><div class="label">Platform Deductions</div><div class="val">${escapeHtml(formatINR(m.totalDeductions))}</div></div>
    <div class="card"><div class="label">Net Payable</div><div class="val">${escapeHtml(formatINR(m.totalNetPayable))}</div></div>
    <div class="card"><div class="label">Threshold (${escapeHtml(formatINR(run.config.minPayoutThreshold))})</div><div class="val">${m.isThresholdMet ? 'MET' : 'HELD'}</div></div>
  </div>
  <h2>Output 1: Invoice-to-Payment Voucher Matches</h2>
  <table>
    <thead><tr><th>Invoice</th><th>PO</th><th>Method</th><th>Gross</th><th>Net Payable</th><th>Voucher</th><th>Status</th></tr></thead>
    <tbody>${matchRows}</tbody>
  </table>
  <h2>Flagged Discrepancies (${escapeHtml(run.discrepancies.length)})</h2>
  ${discItems}
  <h2>Executive Summary (${escapeHtml(run.summarySource)})</h2>
  <pre>${escapeHtml(run.summaryText)}</pre>
</body>
</html>`;
};
