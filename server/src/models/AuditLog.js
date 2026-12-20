import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['RUN_CREATED', 'RUN_UPDATED', 'RUN_DELETED', 'EMAIL_SENT', 'EMAIL_FAILED', 'SYSTEM_ERROR'],
      required: true,
      index: true,
    },
    runId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReconciliationRun', default: null },
    summary: { type: String, required: true, maxlength: 500 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    strict: true,
    versionKey: false,
  }
);

auditLogSchema.index({ createdAt: -1 });
// Automatically expire routine audit logs after 90 days to bound storage growth
auditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

export const logAuditEvent = async ({ action, runId = null, summary, metadata = {} }) => {
  try {
    await AuditLog.create({ action, runId, summary, metadata });
  } catch (err) {
    // Non-blocking: audit log failure must not break primary API flow
    console.warn('[AUDIT] Failed to write audit log:', err.message);
  }
};
