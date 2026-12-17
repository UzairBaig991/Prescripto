import auditLogModel from '../models/auditLogModel.js';

/** Record who did what. A logging failure never blocks the action itself. */
export const logAudit = async (actor, action, summary, targetId = '') => {
  try {
    await auditLogModel.create({
      actorId: String(actor?.id || 'system'),
      actorName: actor?.name || 'System',
      actorRole: actor?.role || 'system',
      action,
      summary: String(summary).slice(0, 400),
      targetId: String(targetId || ''),
    });
  } catch (error) {
    console.error('Audit log failed:', action, error.message);
  }
};
