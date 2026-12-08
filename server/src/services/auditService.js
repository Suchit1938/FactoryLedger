const AuditLog = require('../models/AuditLog');

async function recordAudit({ req, user, action, entityType, entityId = '', summary, details = {} }) {
  try {
    const actor = user || req?.user;
    await AuditLog.create({
      action,
      entityType,
      entityId: entityId ? String(entityId) : '',
      summary,
      details,
      actorId: actor?._id || null,
      actorName: actor?.name || 'System',
      actorRole: actor?.role || 'owner',
    });
  } catch (_error) {
    // Never fail core operations if audit logging encounters a secondary write error
  }
}

module.exports = {
  recordAudit,
};
