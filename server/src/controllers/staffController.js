const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { recordAudit } = require('../services/auditService');
const { httpError } = require('../utils/controllerHelpers');
const { badRequest, normalizeText, requireObjectId } = require('../utils/validation');

function serializeStaff(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive !== false,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function listStaff(_req, res, next) {
  try {
    const users = await User.find({ role: 'staff' }).sort({ createdAt: -1 }).select('-passwordHash');
    res.json({ staff: users.map(serializeStaff) });
  } catch (error) {
    next(error);
  }
}

async function createStaff(req, res, next) {
  try {
    const name = normalizeText(req.body.name, 80, 'Staff name', { required: true });
    const email = normalizeText(req.body.email, 120, 'Email', { required: true }).toLowerCase();
    const password = String(req.body.password || '');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw badRequest('Enter a valid email address');
    }

    if (password.length < 8 || password.length > 100) {
      throw badRequest('Password must be between 8 and 100 characters');
    }

    const existing = await User.findOne({ email });
    if (existing) {
      throw httpError(409, 'A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const staff = await User.create({
      name,
      email,
      passwordHash,
      role: 'staff',
      isActive: true,
    });

    await recordAudit({
      req,
      action: 'staff_created',
      entityType: 'user',
      entityId: staff._id,
      summary: `Created staff account for ${staff.name} (${staff.email})`,
    });

    res.status(201).json({ staff: serializeStaff(staff) });
  } catch (error) {
    next(error);
  }
}

async function updateStaff(req, res, next) {
  try {
    const staffId = requireObjectId(req.params.id, 'Staff id');
    const staff = await User.findOne({ _id: staffId, role: 'staff' });

    if (!staff) {
      throw httpError(404, 'Staff account not found');
    }

    if (req.body.name !== undefined) {
      staff.name = normalizeText(req.body.name, 80, 'Staff name', { required: true });
    }

    if (req.body.isActive !== undefined) {
      staff.isActive = Boolean(req.body.isActive);
    }

    if (req.body.password) {
      const password = String(req.body.password);
      if (password.length < 8 || password.length > 100) {
        throw badRequest('Password must be between 8 and 100 characters');
      }
      staff.passwordHash = await bcrypt.hash(password, 12);
    }

    await staff.save();

    await recordAudit({
      req,
      action: 'staff_updated',
      entityType: 'user',
      entityId: staff._id,
      summary: `Updated staff ${staff.name} (${staff.isActive ? 'Active' : 'Inactive'})`,
    });

    res.json({ staff: serializeStaff(staff) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createStaff,
  listStaff,
  updateStaff,
};
