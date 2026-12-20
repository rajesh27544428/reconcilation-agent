import test from 'node:test';
import assert from 'node:assert/strict';
import { getDemoBenchmarkDataset } from '../src/services/sampleData.js';
import {
  buildDatasetFromFlatRows,
  calculateFeeDeductions,
  runReconciliationPipeline,
} from '../src/services/reconciliationEngine.js';
import { buildCsvExport, buildHtmlExport, escapeHtml } from '../src/services/exportService.js';

test('calculateFeeDeductions computes exact COD fees and 18% GST', () => {
  const result = calculateFeeDeductions(5000, 'COD', 'INV-1', 'ORD-1');
  assert.equal(result.referralFee, 500);
  assert.equal(result.closingFee, 20);
  assert.equal(result.shippingLogisticsFee, 65);
  assert.equal(result.paymentGatewayFee, 75);
  assert.equal(result.gstOnPlatformFee, 118.8);
  assert.equal(result.totalPlatformDeductions, 778.8);
  assert.equal(result.netPayableToVendor, 4221.2);
});

test('calculateFeeDeductions computes exact E-Payment fees and 18% GST', () => {
  const result = calculateFeeDeductions(8000, 'EPAYMENT', 'INV-2', 'ORD-2');
  assert.equal(result.referralFee, 800);
  assert.equal(result.closingFee, 20);
  assert.equal(result.shippingLogisticsFee, 45);
  assert.equal(result.paymentGatewayFee, 160);
  assert.equal(result.gstOnPlatformFee, 184.5);
  assert.equal(result.totalPlatformDeductions, 1209.5);
  assert.equal(result.netPayableToVendor, 6790.5);
});

test('runReconciliationPipeline matches Moglix benchmark dataset exactly', () => {
  const dataset = getDemoBenchmarkDataset();
  const result = runReconciliationPipeline({ ...dataset, tolerance: 0.01, minPayoutThreshold: 1000 });

  assert.equal(result.overallStatus, 'REQUIRES_REVIEW');
  assert.equal(result.metrics.totalRawOrders, 7);
  assert.equal(result.metrics.deliveredCount, 6);
  assert.equal(result.metrics.discardedCount, 1);
  assert.equal(result.metrics.totalGrossDelivered, 27350);
  assert.equal(result.metrics.totalDeductions, 4310.84);
  assert.equal(result.metrics.totalNetPayable, 23039.16);
  assert.equal(result.metrics.codTotalNet, 9954.92);
  assert.equal(result.metrics.epaymentTotalNet, 13084.24);
  assert.equal(result.metrics.isThresholdMet, true);

  const types = new Set(result.discrepancies.map((d) => d.discrepancyType));
  assert.ok(types.has('PARTIAL_DELIVERY'));
  assert.ok(types.has('OVERBILLING'));
  assert.ok(types.has('PRICE_MISMATCH'));
  assert.ok(types.has('MISSING_GRN'));
});

test('runReconciliationPipeline marks clean low-value orders HELD_BELOW_THRESHOLD', () => {
  const dataset = buildDatasetFromFlatRows([
    {
      order_id: 'ORD-LOW-1',
      invoice_number: 'INV-LOW-1',
      po_number: 'PO-LOW-1',
      order_status: 'DELIVERED',
      payment_method: 'EPAYMENT',
      gross_amount: 500,
      item_id: 'ITEM-1',
      inv_qty: 1,
      inv_unit_price: 500,
      po_qty: 1,
      po_unit_price: 500,
      grn_qty: 1,
    },
  ]);

  const result = runReconciliationPipeline({ ...dataset, minPayoutThreshold: 1000 });
  assert.equal(result.overallStatus, 'HELD_BELOW_THRESHOLD');
  assert.equal(result.discrepancies.length, 0);
  assert.equal(result.metrics.isThresholdMet, false);
});

test('runReconciliationPipeline returns MATCHED when clean and above threshold', () => {
  const dataset = buildDatasetFromFlatRows([
    {
      order_id: 'ORD-OK-1',
      invoice_number: 'INV-OK-1',
      po_number: 'PO-OK-1',
      order_status: 'DELIVERED',
      payment_method: 'EPAYMENT',
      gross_amount: 5000,
      item_id: 'ITEM-OK',
      inv_qty: 5,
      inv_unit_price: 1000,
      po_qty: 5,
      po_unit_price: 1000,
      grn_qty: 5,
    },
  ]);

  const result = runReconciliationPipeline({ ...dataset, minPayoutThreshold: 1000 });
  assert.equal(result.overallStatus, 'MATCHED');
  assert.equal(result.discrepancies.length, 0);
  assert.equal(result.metrics.isThresholdMet, true);
  assert.equal(result.output1InvoiceMatches[0].paymentVoucherId, 'VCHR-EPM-INV-OK-1');
});

test('exportService escapes XSS HTML and guards CSV formula injection', () => {
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');

  const fakeRun = {
    _id: 'abc123',
    runName: '<img src=x onerror=alert(1)>',
    createdAt: new Date('2026-10-01T00:00:00Z'),
    overallStatus: 'MATCHED',
    reviewState: 'OPEN',
    config: { minPayoutThreshold: 1000 },
    metrics: { totalGrossDelivered: 1000, totalDeductions: 100, totalNetPayable: 900, isThresholdMet: false },
    discrepancies: [],
    summaryText: 'Safe summary',
    summarySource: 'DETERMINISTIC_FALLBACK',
    output1InvoiceMatches: [
      {
        invoiceNumber: 'INV-1',
        orderId: 'ORD-1',
        poNumber: 'PO-1',
        customerName: '=HYPERLINK("http://evil")',
        paymentMethod: 'COD',
        grossInvoiceAmount: 1000,
        netRemittancePayable: 900,
        paymentVoucherId: 'VCHR-COD-INV-1',
        reconciliationStatus: 'MATCHED',
        auditFlags: [],
      },
    ],
    output2FeeDeductions: [],
  };

  const csv = buildCsvExport(fakeRun);
  assert.ok(csv.includes('"\'=HYPERLINK(""http://evil"")"'));

  const html = buildHtmlExport(fakeRun);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});
