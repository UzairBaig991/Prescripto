import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: String, required: true },
    actorName: { type: String, default: '' },
    actorRole: { type: String, default: '' },
    action: { type: String, required: true, index: true },
    summary: { type: String, required: true, maxlength: 400 },
    targetId: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
auditLogSchema.index({ createdAt: -1 });

const auditLogModel = mongoose.models.auditlog || mongoose.model('auditlog', auditLogSchema);

export default auditLogModel;
