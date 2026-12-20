import { performance } from 'node:perf_hooks';

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const normalizePaymentMethod = (raw) => {
  const val = String(raw || 'EPAYMENT').toUpperCase().trim();
  return val.includes('COD') || val.includes('CASH') ? 'COD' : 'EPAYMENT';
};

const normalizeStatus = (raw) => String(raw || 'DELIVERED').toUpperCase().trim();

/**
 * Computes exact platform fee deductions (matches Moglix/Amazon schedule from prototype):
 *  - Referral commission: 10% of gross invoice value
 *  - Flat closing fee: ₹20
 *  - Shipping & logistics: ₹65 (COD) / ₹45 (E-Payment)
 *  - Payment gateway / COD handling: 1.5% (COD) / 2.0% (E-Payment)
 *  - GST on total platform fees: 18%
 */
export const calculateFeeDeductions = (grossAmount, paymentMethod, invoiceNumber, orderId) => {
  const gross = round2(Math.max(0, Number(grossAmount) || 0));
  const pm = normalizePaymentMethod(paymentMethod);

  const referralFee = round2(gross * 0.1);
  const closingFee = 20.0;
  const shippingLogisticsFee = pm === 'COD' ? 65.0 : 45.0;
  const paymentGatewayFee = round2(gross * (pm === 'COD' ? 0.015 : 0.02));

  const baseFees = referralFee + closingFee + shippingLogisticsFee + paymentGatewayFee;
  const gstOnPlatformFee = round2(baseFees * 0.18);
  const totalPlatformDeductions = round2(baseFees + gstOnPlatformFee);
  const netPayableToVendor = round2(Math.max(0, gross - totalPlatformDeductions));

  return {
    invoiceNumber: String(invoiceNumber || 'UNKNOWN'),
    orderId: String(orderId || 'UNKNOWN'),
    grossInvoiceValue: gross,
    paymentMethod: pm,
    referralFee,
    closingFee,
    shippingLogisticsFee,
    paymentGatewayFee,
    gstOnPlatformFee,
    totalPlatformDeductions,
    netPayableToVendor,
  };
};

/**
 * Normalizes flat CSV rows into the full 3-way reconciliation structure.
 * Supports optional PO/GRN columns so CSV uploads can trigger every audit check.
 */
export const buildDatasetFromFlatRows = (rows) => {
  const rawSalesRecords = [];
  const purchaseOrders = {};
  const goodsReceiptNotes = {};
  const supplierInvoices = {};

  rows.forEach((row, idx) => {
    const pick = (...keys) => {
      for (const k of keys) {
        if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
          return row[k];
        }
      }
      return undefined;
    };

    const orderId = String(pick('order_id', 'orderId', 'Order ID') || `ORD-${idx + 1}`).trim();
    const invoiceNumber = String(pick('invoice_number', 'invoiceNumber', 'Invoice Number') || `INV-${idx + 1}`).trim();
    const poNumber = String(pick('po_number', 'poNumber', 'PO Number') || `PO-${idx + 1}`).trim();
    const customerName = String(pick('customer_name', 'customerName', 'Customer') || 'B2B Customer').trim();
    const platformName = String(pick('platform_name', 'platformName', 'Platform') || 'Moglix').trim();
    const orderStatus = normalizeStatus(pick('order_status', 'orderStatus', 'Status') || 'DELIVERED');
    const paymentMethod = normalizePaymentMethod(pick('payment_method', 'paymentMethod', 'Payment Method') || 'EPAYMENT');
    const grossAmount = round2(Number(pick('gross_amount', 'grossAmount', 'invoice_amount', 'Amount') || 0));

    const itemId = String(pick('item_id', 'itemId', 'SKU') || `ITEM-${idx + 1}`).trim();
    const description = String(pick('item_description', 'description', 'Description') || 'Industrial Supply').trim();
    const invQty = Number(pick('inv_qty', 'invoice_qty', 'quantity', 'Quantity') ?? 1);
    const invPrice = Number(pick('inv_unit_price', 'unit_price', 'Unit Price') ?? (invQty > 0 ? grossAmount / invQty : grossAmount));
    const lineTotal = round2(Number(pick('line_total', 'Line Total') ?? grossAmount));

    rawSalesRecords.push({
      order_id: orderId,
      invoice_number: invoiceNumber,
      po_number: poNumber,
      customer_name: customerName,
      platform_name: platformName,
      order_status: orderStatus,
      payment_method: paymentMethod,
      gross_amount: grossAmount,
    });

    supplierInvoices[invoiceNumber] = {
      invoice_number: invoiceNumber,
      po_number: poNumber,
      order_id: orderId,
      total_amount: grossAmount,
      items: [{ item_id: itemId, description, quantity: invQty, unit_price: invPrice, line_total: lineTotal }],
    };

    const poMissingFlag = String(pick('po_missing', 'missing_po') || '').toLowerCase() === 'true';
    if (!poMissingFlag) {
      const poQty = Number(pick('po_qty', 'PO Qty') ?? invQty);
      const poPrice = Number(pick('po_unit_price', 'PO Unit Price') ?? invPrice);
      purchaseOrders[poNumber] = {
        po_number: poNumber,
        items: [{ item_id: itemId, description, quantity: poQty, unit_price: poPrice, line_total: round2(poQty * poPrice) }],
      };
    }

    const grnMissingFlag = String(pick('grn_missing', 'missing_grn') || '').toLowerCase() === 'true';
    const rawGrnQty = pick('grn_qty', 'GRN Qty');
    if (!grnMissingFlag && String(rawGrnQty || '').toUpperCase() !== 'MISSING') {
      const grnQty = rawGrnQty !== undefined ? Number(rawGrnQty) : invQty;
      goodsReceiptNotes[poNumber] = {
        grn_number: `GRN-${poNumber}`,
        po_number: poNumber,
        items: [{ item_id: itemId, description, quantity: grnQty, unit_price: invPrice, line_total: round2(grnQty * invPrice) }],
      };
    }
  });

  return { rawSalesRecords, purchaseOrders, goodsReceiptNotes, supplierInvoices };
};

/**
 * Executes the full B2B Reconciliation & 3-Way Audit Pipeline:
 *   1. Fulfillment Status Filtering (Keep DELIVERED only)
 *   2. Payment Method Segmentation (COD vs EPAYMENT) & Fee Deductions
 *   3. 3-Way PO / GRN / Invoice Matching & Arithmetic Verification
 *   4. Minimum Payout Threshold Check & Output Generation
 */
export const runReconciliationPipeline = ({
  rawSalesRecords = [],
  purchaseOrders = {},
  goodsReceiptNotes = {},
  supplierInvoices = {},
  tolerance = 0.01,
  minPayoutThreshold = 1000,
}) => {
  const startTime = performance.now();

  // Stage 1: Filter delivered vs non-delivered/refunded
  const deliveredRecords = [];
  const discardedRecords = [];

  for (const rec of rawSalesRecords) {
    const status = normalizeStatus(rec.order_status);
    if (status === 'DELIVERED') {
      deliveredRecords.push({ ...rec, order_status: status, payment_method: normalizePaymentMethod(rec.payment_method) });
    } else {
      discardedRecords.push({
        orderId: String(rec.order_id || 'UNKNOWN'),
        invoiceNumber: String(rec.invoice_number || ''),
        poNumber: String(rec.po_number || ''),
        customerName: String(rec.customer_name || ''),
        orderStatus: status,
        paymentMethod: normalizePaymentMethod(rec.payment_method),
        grossAmount: round2(Number(rec.gross_amount) || 0),
        exclusionReason: `Status '${status}' is non-delivered/refunded — discarded from settlement`,
      });
    }
  }

  const deliveredByInvoice = new Map();
  for (const rec of deliveredRecords) {
    deliveredByInvoice.set(String(rec.invoice_number), rec);
  }

  // If no explicit supplierInvoices provided, auto-derive minimal invoices from delivered sales records
  const effectiveInvoices =
    Object.keys(supplierInvoices).length > 0
      ? supplierInvoices
      : Object.fromEntries(
          deliveredRecords.map((r) => [
            r.invoice_number,
            {
              invoice_number: r.invoice_number,
              po_number: r.po_number,
              order_id: r.order_id,
              total_amount: r.gross_amount,
              items: [],
            },
          ])
        );

  const output1InvoiceMatches = [];
  const output2FeeDeductions = [];
  const allDiscrepancies = [];
  const allFlags = new Set();

  let totalGrossDelivered = 0;
  let totalDeductions = 0;
  let totalNetPayable = 0;
  let codGross = 0;
  let codDeductions = 0;
  let codTotalNet = 0;
  let codCount = 0;
  let epaymentGross = 0;
  let epaymentDeductions = 0;
  let epaymentTotalNet = 0;
  let epaymentCount = 0;

  // Stage 2 & 3: Reconcile each invoice
  for (const [invNum, invData] of Object.entries(effectiveInvoices)) {
    const salesRecord = deliveredByInvoice.get(invNum);
    if (!salesRecord) {
      // Discarded / refunded order — record audit note without including in totals
      const isDiscarded = discardedRecords.some((d) => d.invoiceNumber === invNum);
      if (isDiscarded) {
        allFlags.add('ORDER_NOT_DELIVERED');
      }
      continue;
    }

    const orderId = String(salesRecord.order_id || invData.order_id || 'UNKNOWN');
    const poNum = String(invData.po_number || salesRecord.po_number || '');
    const paymentMethod = normalizePaymentMethod(salesRecord.payment_method);
    const grossVal = round2(Number(invData.total_amount ?? salesRecord.gross_amount) || 0);

    const invoiceDiscrepancies = [];
    const invoiceFlags = [];

    const poData = purchaseOrders[poNum];
    const grnData = goodsReceiptNotes[poNum];

    if (!poData) {
      invoiceDiscrepancies.push({
        invoiceNumber: invNum,
        itemId: null,
        discrepancyType: 'MISSING_PO',
        description: `Purchase Order ${poNum || 'N/A'} missing`,
        severity: 'HIGH',
      });
      invoiceFlags.push('MISSING_PO');
    }

    if (!grnData) {
      invoiceDiscrepancies.push({
        invoiceNumber: invNum,
        itemId: null,
        discrepancyType: 'MISSING_GRN',
        description: `GRN for PO ${poNum || 'N/A'} missing (requires warehouse confirmation)`,
        severity: 'HIGH',
      });
      invoiceFlags.push('MISSING_GRN');
    }

    if (poData && grnData && Array.isArray(invData.items)) {
      const poItems = new Map((poData.items || []).map((it) => [String(it.item_id), it]));
      const grnItems = new Map((grnData.items || []).map((it) => [String(it.item_id), it]));

      for (const invItem of invData.items) {
        const itemId = String(invItem.item_id || 'UNKNOWN');
        const poItem = poItems.get(itemId);
        const grnItem = grnItems.get(itemId);
        const invQty = Number(invItem.quantity || 0);
        const invPrice = Number(invItem.unit_price || 0);

        if (poItem) {
          const poQty = Number(poItem.quantity || 0);
          const poPrice = Number(poItem.unit_price || 0);

          if (Math.abs(invPrice - poPrice) > tolerance) {
            invoiceDiscrepancies.push({
              invoiceNumber: invNum,
              itemId,
              discrepancyType: 'PRICE_MISMATCH',
              description: `Unit price mismatch: Invoiced ₹${invPrice.toFixed(2)} != PO ₹${poPrice.toFixed(2)}`,
              severity: 'HIGH',
            });
            invoiceFlags.push('PRICE_MISMATCH');
          }

          if (grnItem) {
            const grnQty = Number(grnItem.quantity || 0);
            if (grnQty < poQty) {
              invoiceDiscrepancies.push({
                invoiceNumber: invNum,
                itemId,
                discrepancyType: 'PARTIAL_DELIVERY',
                description: `Ordered ${poQty}, Received ${grnQty}`,
                severity: 'MEDIUM',
              });
              invoiceFlags.push('PARTIAL_DELIVERY');
            }
            if (invQty > grnQty) {
              invoiceDiscrepancies.push({
                invoiceNumber: invNum,
                itemId,
                discrepancyType: 'OVERBILLING',
                description: `Invoiced ${invQty} > Received ${grnQty}`,
                severity: 'HIGH',
              });
              invoiceFlags.push('OVERBILLING');
            }
          }
        }
      }
    }

    // Line-item & header arithmetic check
    if (Array.isArray(invData.items) && invData.items.length > 0) {
      let lineSum = 0;
      for (const it of invData.items) {
        const calc = round2(Number(it.quantity || 0) * Number(it.unit_price || 0));
        const stated = round2(Number(it.line_total ?? calc));
        if (Math.abs(stated - calc) > tolerance) {
          invoiceDiscrepancies.push({
            invoiceNumber: invNum,
            itemId: String(it.item_id || 'UNKNOWN'),
            discrepancyType: 'LINE_ARITHMETIC_ERROR',
            description: `Line total ₹${stated.toFixed(2)} != calculated ₹${calc.toFixed(2)}`,
            severity: 'HIGH',
          });
          invoiceFlags.push('LINE_ARITHMETIC_ERROR');
        }
        lineSum += stated;
      }

      if (Math.abs(grossVal - round2(lineSum)) > tolerance) {
        invoiceDiscrepancies.push({
          invoiceNumber: invNum,
          itemId: null,
          discrepancyType: 'HEADER_TOTAL_MISMATCH',
          description: `Header ₹${grossVal.toFixed(2)} != line sum ₹${round2(lineSum).toFixed(2)}`,
          severity: 'HIGH',
        });
        invoiceFlags.push('HEADER_TOTAL_MISMATCH');
      }
    }

    const deductions = calculateFeeDeductions(grossVal, paymentMethod, invNum, orderId);
    output2FeeDeductions.push(deductions);

    totalGrossDelivered += deductions.grossInvoiceValue;
    totalDeductions += deductions.totalPlatformDeductions;
    totalNetPayable += deductions.netPayableToVendor;

    if (paymentMethod === 'COD') {
      codGross += deductions.grossInvoiceValue;
      codDeductions += deductions.totalPlatformDeductions;
      codTotalNet += deductions.netPayableToVendor;
      codCount += 1;
    } else {
      epaymentGross += deductions.grossInvoiceValue;
      epaymentDeductions += deductions.totalPlatformDeductions;
      epaymentTotalNet += deductions.netPayableToVendor;
      epaymentCount += 1;
    }

    const invoiceStatus = invoiceDiscrepancies.length > 0 ? 'REQUIRES_REVIEW' : 'MATCHED';
    const pmCode = paymentMethod === 'COD' ? 'COD' : 'EPM';
    const voucherId = `VCHR-${pmCode}-${invNum}`;

    output1InvoiceMatches.push({
      invoiceNumber: invNum,
      orderId,
      poNumber: poNum,
      customerName: String(salesRecord.customer_name || ''),
      platformName: String(salesRecord.platform_name || 'Moglix'),
      paymentMethod,
      grossInvoiceAmount: deductions.grossInvoiceValue,
      netRemittancePayable: deductions.netPayableToVendor,
      paymentVoucherId: voucherId,
      reconciliationStatus: invoiceStatus,
      auditFlags: [...new Set(invoiceFlags)],
    });

    allDiscrepancies.push(...invoiceDiscrepancies);
    invoiceFlags.forEach((f) => allFlags.add(f));
  }

  // Stage 4: Payout Threshold & Overall Status
  const roundedNet = round2(totalNetPayable);
  const isThresholdMet = roundedNet >= minPayoutThreshold;
  if (!isThresholdMet) {
    allFlags.add(`BELOW_THRESHOLD (Net ₹${roundedNet.toFixed(2)} < Threshold ₹${round2(minPayoutThreshold).toFixed(2)})`);
  }

  let overallStatus = 'MATCHED';
  if (allDiscrepancies.length > 0) {
    overallStatus = 'REQUIRES_REVIEW';
  } else if (!isThresholdMet) {
    overallStatus = 'HELD_BELOW_THRESHOLD';
  }

  const executionTimeMs = round2(performance.now() - startTime);

  return {
    overallStatus,
    config: {
      tolerance: Number(tolerance),
      minPayoutThreshold: Number(minPayoutThreshold),
    },
    metrics: {
      totalRawOrders: rawSalesRecords.length,
      deliveredCount: output2FeeDeductions.length,
      discardedCount: discardedRecords.length,
      totalGrossDelivered: round2(totalGrossDelivered),
      totalDeductions: round2(totalDeductions),
      totalNetPayable: roundedNet,
      codGross: round2(codGross),
      codDeductions: round2(codDeductions),
      codTotalNet: round2(codTotalNet),
      codCount,
      epaymentGross: round2(epaymentGross),
      epaymentDeductions: round2(epaymentDeductions),
      epaymentTotalNet: round2(epaymentTotalNet),
      epaymentCount,
      isThresholdMet,
      discrepancyCount: allDiscrepancies.length,
      executionTimeMs,
    },
    auditFlags: [...allFlags],
    discrepancies: allDiscrepancies,
    output1InvoiceMatches,
    output2FeeDeductions,
    discardedRecords,
  };
};
