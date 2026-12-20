import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { ReconciliationRun } from '../models/ReconciliationRun.js';
import { AuditLog, logAuditEvent } from '../models/AuditLog.js';
import { getDemoBenchmarkDataset } from '../services/sampleData.js';
import { buildDatasetFromFlatRows, runReconciliationPipeline } from '../services/reconciliationEngine.js';
import { generateExecutiveSummary } from '../services/groqService.js';
import { buildCsvExport, buildHtmlExport, buildTextExport } from '../services/exportService.js';
import { sendReconciliationEmail } from '../services/emailService.js';
import {
  demoRunSchema,
  emailSchema,
  listQuerySchema,
  manualOrderSchema,
  updateRunSchema,
  uploadOptionsSchema,
} from '../validators/reconciliationValidator.js';

const MAX_UPLOAD_ROWS = 1000;

const extractIdempotencyKey = (req) => {
  const key = req.headers['idempotency-key'];
  if (!key || typeof key !== 'string') return undefined;
  const trimmed = key.trim().slice(0, 128);
  return trimmed || undefined;
};

const safeFileSlug = (name) =>
  String(name || 'reconciliation')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'reconciliation';

const persistRun = async ({ runName, sourceType, sourceFileName, idempotencyKey, dataset, tolerance, minPayoutThreshold }) => {
  // Check idempotency key before recomputing to prevent duplicate concurrent submissions
  if (idempotencyKey) {
    const existing = await ReconciliationRun.findOne({ idempotencyKey }).lean();
    if (existing) {
      return { run: existing, deduplicated: true };
    }
  }

  const pipelineOutput = runReconciliationPipeline({
    ...dataset,
    tolerance,
    minPayoutThreshold,
  });

  const aiSummary = await generateExecutiveSummary(pipelineOutput);

  const created = await ReconciliationRun.create({
    runName,
    sourceType,
    sourceFileName,
    idempotencyKey,
    ...pipelineOutput,
    ...aiSummary,
  });

  await logAuditEvent({
    action: 'RUN_CREATED',
    runId: created._id,
    summary: `Created reconciliation run '${runName}' (${sourceType}) — Status: ${created.overallStatus}`,
    metadata: {
      delivered: created.metrics.deliveredCount,
      discarded: created.metrics.discardedCount,
      netPayable: created.metrics.totalNetPayable,
      discrepancies: created.metrics.discrepancyCount,
    },
  });

  return { run: created.toObject(), deduplicated: false };
};

export const getDashboardStats = async (_req, res) => {
  const [agg] = await ReconciliationRun.aggregate([
    {
      $group: {
        _id: null,
        totalRuns: { $sum: 1 },
        totalGrossDelivered: { $sum: '$metrics.totalGrossDelivered' },
        totalDeductions: { $sum: '$metrics.totalDeductions' },
        totalNetPayable: { $sum: '$metrics.totalNetPayable' },
        codTotalNet: { $sum: '$metrics.codTotalNet' },
        epaymentTotalNet: { $sum: '$metrics.epaymentTotalNet' },
        codCount: { $sum: '$metrics.codCount' },
        epaymentCount: { $sum: '$metrics.epaymentCount' },
        totalDeliveredOrders: { $sum: '$metrics.deliveredCount' },
        totalDiscardedOrders: { $sum: '$metrics.discardedCount' },
        totalDiscrepancies: { $sum: '$metrics.discrepancyCount' },
      },
    },
  ]);

  const statusBuckets = await ReconciliationRun.aggregate([
    { $group: { _id: '$overallStatus', count: { $sum: 1 } } },
  ]);

  const recentRuns = await ReconciliationRun.find({})
    .sort({ createdAt: -1 })
    .limit(5)
    .select('runName sourceType overallStatus reviewState metrics createdAt')
    .lean();

  const statusCounts = { MATCHED: 0, REQUIRES_REVIEW: 0, HELD_BELOW_THRESHOLD: 0 };
  for (const b of statusBuckets) {
    if (b._id in statusCounts) statusCounts[b._id] = b.count;
  }

  return res.json({
    totals: agg || {
      totalRuns: 0,
      totalGrossDelivered: 0,
      totalDeductions: 0,
      totalNetPayable: 0,
      codTotalNet: 0,
      epaymentTotalNet: 0,
      codCount: 0,
      epaymentCount: 0,
      totalDeliveredOrders: 0,
      totalDiscardedOrders: 0,
      totalDiscrepancies: 0,
    },
    statusCounts,
    recentRuns,
  });
};

export const listRuns = async (req, res) => {
  const { page, limit, status, reviewState, search } = listQuerySchema.parse(req.query);

  const filter = {};
  if (status) filter.overallStatus = status;
  if (reviewState) filter.reviewState = reviewState;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.runName = { $regex: escaped, $options: 'i' };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    ReconciliationRun.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('runName sourceType sourceFileName overallStatus reviewState metrics summarySource createdAt updatedAt')
      .lean(),
    ReconciliationRun.countDocuments(filter),
  ]);

  return res.json({
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
};

export const getRunById = async (req, res) => {
  const run = await ReconciliationRun.findById(req.params.id).lean();
  if (!run) {
    return res.status(404).json({ error: 'Reconciliation run not found.', code: 'NOT_FOUND' });
  }
  return res.json(run);
};

export const runDemoReconciliation = async (req, res) => {
  const parsed = demoRunSchema.parse(req.body || {});
  const dataset = getDemoBenchmarkDataset();

  const { run, deduplicated } = await persistRun({
    runName: parsed.runName || `${dataset.runName} (${new Date().toLocaleDateString('en-IN')})`,
    sourceType: 'DEMO_BENCHMARK',
    sourceFileName: dataset.sourceFileName,
    idempotencyKey: extractIdempotencyKey(req),
    dataset,
    tolerance: parsed.tolerance,
    minPayoutThreshold: parsed.minPayoutThreshold,
  });

  return res.status(deduplicated ? 200 : 201).json({ run, deduplicated });
};

export const runManualReconciliation = async (req, res) => {
  const parsed = manualOrderSchema.parse(req.body);
  const dataset = buildDatasetFromFlatRows(parsed.orders);

  const { run, deduplicated } = await persistRun({
    runName: parsed.runName,
    sourceType: 'MANUAL_ENTRY',
    sourceFileName: 'manual-form-entry',
    idempotencyKey: extractIdempotencyKey(req),
    dataset,
    tolerance: parsed.tolerance,
    minPayoutThreshold: parsed.minPayoutThreshold,
  });

  return res.status(deduplicated ? 200 : 201).json({ run, deduplicated });
};

export const uploadAndReconcile = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a .csv or .json report file.', code: 'FILE_REQUIRED' });
  }

  const options = uploadOptionsSchema.parse(req.body || {});
  const originalName = path.basename(req.file.originalname || 'report.csv');
  const ext = path.extname(originalName).toLowerCase();
  const content = req.file.buffer.toString('utf8').replace(/^\uFEFF/, '');

  let dataset;
  let sourceType = 'CSV_UPLOAD';

  if (ext === '.json') {
    sourceType = 'JSON_UPLOAD';
    let parsedJson;
    try {
      parsedJson = JSON.parse(content);
    } catch {
      return res.status(400).json({ error: 'Uploaded JSON file is invalid or malformed.', code: 'INVALID_JSON' });
    }

    if (Array.isArray(parsedJson)) {
      if (parsedJson.length === 0) {
        return res.status(400).json({ error: 'Uploaded JSON array is empty.', code: 'EMPTY_FILE' });
      }
      if (parsedJson.length > MAX_UPLOAD_ROWS) {
        return res.status(400).json({ error: `Maximum ${MAX_UPLOAD_ROWS} rows allowed per upload.`, code: 'ROW_LIMIT_EXCEEDED' });
      }
      dataset = buildDatasetFromFlatRows(parsedJson);
    } else if (parsedJson && Array.isArray(parsedJson.rawSalesRecords)) {
      if (parsedJson.rawSalesRecords.length > MAX_UPLOAD_ROWS) {
        return res.status(400).json({ error: `Maximum ${MAX_UPLOAD_ROWS} rows allowed per upload.`, code: 'ROW_LIMIT_EXCEEDED' });
      }
      dataset = {
        rawSalesRecords: parsedJson.rawSalesRecords,
        purchaseOrders: parsedJson.purchaseOrders || {},
        goodsReceiptNotes: parsedJson.goodsReceiptNotes || {},
        supplierInvoices: parsedJson.supplierInvoices || {},
      };
    } else {
      return res.status(400).json({
        error: 'JSON file must be an array of order rows or contain a "rawSalesRecords" array.',
        code: 'INVALID_SCHEMA',
      });
    }
  } else {
    let rows;
    try {
      rows = parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
      });
    } catch (err) {
      return res.status(400).json({ error: `Failed to parse CSV file: ${err.message}`, code: 'INVALID_CSV' });
    }
    if (!rows.length) {
      return res.status(400).json({ error: 'Uploaded CSV file contains no data rows.', code: 'EMPTY_FILE' });
    }
    if (rows.length > MAX_UPLOAD_ROWS) {
      return res.status(400).json({ error: `Maximum ${MAX_UPLOAD_ROWS} rows allowed per upload.`, code: 'ROW_LIMIT_EXCEEDED' });
    }
    dataset = buildDatasetFromFlatRows(rows);
  }

  const baseName = path.basename(originalName, ext);
  const { run, deduplicated } = await persistRun({
    runName: options.runName || `Upload: ${baseName}`,
    sourceType,
    sourceFileName: originalName,
    idempotencyKey: extractIdempotencyKey(req),
    dataset,
    tolerance: options.tolerance,
    minPayoutThreshold: options.minPayoutThreshold,
  });

  return res.status(deduplicated ? 200 : 201).json({ run, deduplicated });
};

export const updateRun = async (req, res) => {
  const updates = updateRunSchema.parse(req.body);
  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'Provide at least one field to update.', code: 'EMPTY_UPDATE' });
  }

  const updated = await ReconciliationRun.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    return res.status(404).json({ error: 'Reconciliation run not found.', code: 'NOT_FOUND' });
  }

  await logAuditEvent({
    action: 'RUN_UPDATED',
    runId: updated._id,
    summary: `Updated run '${updated.runName}' -> reviewState=${updated.reviewState}`,
    metadata: updates,
  });

  return res.json(updated);
};

export const deleteRun = async (req, res) => {
  const deleted = await ReconciliationRun.findByIdAndDelete(req.params.id).lean();
  if (!deleted) {
    return res.status(404).json({ error: 'Reconciliation run not found.', code: 'NOT_FOUND' });
  }

  await logAuditEvent({
    action: 'RUN_DELETED',
    runId: deleted._id,
    summary: `Deleted reconciliation run '${deleted.runName}'`,
  });

  return res.json({ message: 'Reconciliation run deleted.', id: deleted._id });
};

export const exportRun = async (req, res) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  const run = await ReconciliationRun.findById(req.params.id).lean();
  if (!run) {
    return res.status(404).json({ error: 'Reconciliation run not found.', code: 'NOT_FOUND' });
  }

  const slug = safeFileSlug(run.runName);

  if (format === 'html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}.html"`);
    return res.send(buildHtmlExport(run));
  }
  if (format === 'txt') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${slug}.txt"`);
    return res.send(buildTextExport(run));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${slug}.csv"`);
  return res.send(buildCsvExport(run));
};

export const emailRunSummary = async (req, res) => {
  const { recipientEmail } = emailSchema.parse(req.body);
  const run = await ReconciliationRun.findById(req.params.id).lean();
  if (!run) {
    return res.status(404).json({ error: 'Reconciliation run not found.', code: 'NOT_FOUND' });
  }

  try {
    const result = await sendReconciliationEmail(run, recipientEmail);
    await logAuditEvent({
      action: 'EMAIL_SENT',
      runId: run._id,
      summary: `Sent report for '${run.runName}' to ${recipientEmail}`,
      metadata: { messageId: result.messageId },
    });
    return res.json({ message: `Report sent to ${recipientEmail}.`, ...result });
  } catch (err) {
    await logAuditEvent({
      action: 'EMAIL_FAILED',
      runId: run._id,
      summary: `Failed sending report for '${run.runName}' to ${recipientEmail}`,
      metadata: { error: err.message },
    });
    throw err;
  }
};

export const getAuditLogs = async (_req, res) => {
  const logs = await AuditLog.find({}).sort({ createdAt: -1 }).limit(25).lean();
  return res.json({ items: logs });
};
