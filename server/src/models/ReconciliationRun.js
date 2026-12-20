import mongoose from 'mongoose';

const discrepancySchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, default: null },
    itemId: { type: String, default: null },
    discrepancyType: { type: String, required: true },
    description: { type: String, required: true },
    severity: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'HIGH' },
  },
  { _id: false }
);

const invoiceMatchSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true },
    orderId: { type: String, required: true },
    poNumber: { type: String, default: '' },
    customerName: { type: String, default: '' },
    platformName: { type: String, default: 'Moglix' },
    paymentMethod: { type: String, enum: ['COD', 'EPAYMENT'], required: true },
    grossInvoiceAmount: { type: Number, required: true },
    netRemittancePayable: { type: Number, required: true },
    paymentVoucherId: { type: String, required: true },
    reconciliationStatus: {
      type: String,
      enum: ['MATCHED', 'REQUIRES_REVIEW', 'HELD_BELOW_THRESHOLD'],
      required: true,
    },
    auditFlags: { type: [String], default: [] },
  },
  { _id: false }
);

const feeDeductionSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true },
    orderId: { type: String, required: true },
    grossInvoiceValue: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['COD', 'EPAYMENT'], required: true },
    referralFee: { type: Number, required: true },
    closingFee: { type: Number, required: true },
    shippingLogisticsFee: { type: Number, required: true },
    paymentGatewayFee: { type: Number, required: true },
    gstOnPlatformFee: { type: Number, required: true },
    totalPlatformDeductions: { type: Number, required: true },
    netPayableToVendor: { type: Number, required: true },
  },
  { _id: false }
);

const discardedRecordSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true },
    invoiceNumber: { type: String, default: '' },
    poNumber: { type: String, default: '' },
    customerName: { type: String, default: '' },
    orderStatus: { type: String, required: true },
    paymentMethod: { type: String, default: 'EPAYMENT' },
    grossAmount: { type: Number, default: 0 },
    exclusionReason: { type: String, required: true },
  },
  { _id: false }
);

const reconciliationRunSchema = new mongoose.Schema(
  {
    runName: { type: String, required: true, trim: true, maxlength: 140 },
    sourceType: {
      type: String,
      enum: ['DEMO_BENCHMARK', 'CSV_UPLOAD', 'JSON_UPLOAD', 'MANUAL_ENTRY'],
      default: 'DEMO_BENCHMARK',
    },
    sourceFileName: { type: String, default: null, maxlength: 200 },
    idempotencyKey: { type: String, default: undefined, maxlength: 128 },
    overallStatus: {
      type: String,
      enum: ['MATCHED', 'REQUIRES_REVIEW', 'HELD_BELOW_THRESHOLD'],
      required: true,
      index: true,
    },
    reviewState: {
      type: String,
      enum: ['OPEN', 'APPROVED', 'ON_HOLD', 'RESOLVED'],
      default: 'OPEN',
    },
    reviewNotes: { type: String, default: '', maxlength: 2000 },
    config: {
      tolerance: { type: Number, default: 0.01 },
      minPayoutThreshold: { type: Number, default: 1000 },
    },
    metrics: {
      totalRawOrders: { type: Number, required: true },
      deliveredCount: { type: Number, required: true },
      discardedCount: { type: Number, required: true },
      totalGrossDelivered: { type: Number, required: true },
      totalDeductions: { type: Number, required: true },
      totalNetPayable: { type: Number, required: true },
      codGross: { type: Number, default: 0 },
      codDeductions: { type: Number, default: 0 },
      codTotalNet: { type: Number, required: true },
      codCount: { type: Number, default: 0 },
      epaymentGross: { type: Number, default: 0 },
      epaymentDeductions: { type: Number, default: 0 },
      epaymentTotalNet: { type: Number, required: true },
      epaymentCount: { type: Number, default: 0 },
      isThresholdMet: { type: Boolean, required: true },
      discrepancyCount: { type: Number, default: 0 },
      executionTimeMs: { type: Number, default: 0 },
    },
    auditFlags: { type: [String], default: [] },
    discrepancies: { type: [discrepancySchema], default: [] },
    output1InvoiceMatches: { type: [invoiceMatchSchema], default: [] },
    output2FeeDeductions: { type: [feeDeductionSchema], default: [] },
    discardedRecords: { type: [discardedRecordSchema], default: [] },
    summaryText: { type: String, default: '' },
    summarySource: { type: String, enum: ['GROQ_AI', 'DETERMINISTIC_FALLBACK'], default: 'DETERMINISTIC_FALLBACK' },
    summaryModel: { type: String, default: null },
  },
  {
    timestamps: true,
    strict: true,
    versionKey: false,
  }
);

// Compound indexes for fast pagination, filtering, and idempotency at scale
reconciliationRunSchema.index({ createdAt: -1 });
reconciliationRunSchema.index({ overallStatus: 1, createdAt: -1 });
reconciliationRunSchema.index({ reviewState: 1, createdAt: -1 });
reconciliationRunSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
reconciliationRunSchema.index({ runName: 'text' });

export const ReconciliationRun = mongoose.model('ReconciliationRun', reconciliationRunSchema);
