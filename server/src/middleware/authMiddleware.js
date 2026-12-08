const User = require('../models/User');
const { verifyAuthToken } = require('../utils/tokens');

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      const error = new Error('Authentication required');
      error.statusCode = 401;
      throw error;
    }

    const payload = verifyAuthToken(token);
    const user = await User.findById(payload.sub).select('-passwordHash');

    if (!user) {
      const error = new Error('User no longer exists');
      error.statusCode = 401;
      throw error;
    }

    if (user.isActive === false) {
      const error = new Error('Account is inactive');
      error.statusCode = 403;
      throw error;
    }

    req.user = user;
    next();
  } catch (error) {
    error.statusCode = error.statusCode || 401;
    error.message = error.name === 'TokenExpiredError' ? 'Session expired' : error.message;
    next(error);
  }
}

function requireOwner(req, _res, next) {
  const role = req.user?.role || 'owner';
  if (role !== 'owner') {
    const error = new Error('Owner permission is required for this action');
    error.statusCode = 403;
    return next(error);
  }
  return next();
}

requireAuth.requireOwner = requireOwner;
module.exports = requireAuth;
