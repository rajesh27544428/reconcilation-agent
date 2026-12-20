import { Router } from 'express';
import { asyncHandler, requireDatabase } from '../middleware/errorHandler.js';
import { heavyOperationLimiter } from '../middleware/rateLimiter.js';
import { reportUpload } from '../middleware/upload.js';
import {
  deleteRun,
  emailRunSummary,
  exportRun,
  getAuditLogs,
  getDashboardStats,
  getRunById,
  listRuns,
  runDemoReconciliation,
  runManualReconciliation,
  updateRun,
  uploadAndReconcile,
} from '../controllers/reconciliationController.js';

const router = Router();

router.use(requireDatabase);

// Aggregations & Audit Trail
router.get('/stats/dashboard', asyncHandler(getDashboardStats));
router.get('/audit-logs', asyncHandler(getAuditLogs));

// CRUD on Reconciliation Runs
router.get('/runs', asyncHandler(listRuns));
router.get('/runs/:id', asyncHandler(getRunById));
router.patch('/runs/:id', asyncHandler(updateRun));
router.delete('/runs/:id', asyncHandler(deleteRun));

// Execution Pipelines (stricter rate limits)
router.post('/runs/demo', heavyOperationLimiter, asyncHandler(runDemoReconciliation));
router.post('/runs/manual', heavyOperationLimiter, asyncHandler(runManualReconciliation));
router.post('/runs/upload', heavyOperationLimiter, reportUpload.single('file'), asyncHandler(uploadAndReconcile));

// Exports & Optional Email Delivery
router.get('/runs/:id/export', asyncHandler(exportRun));
router.post('/runs/:id/email', heavyOperationLimiter, asyncHandler(emailRunSummary));

export default router;
