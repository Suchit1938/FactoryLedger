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

    req.user = user;
    next();
  } catch (error) {
    error.statusCode = 401;
    error.message = error.name === 'TokenExpiredError' ? 'Session expired' : error.message;
    next(error);
  }
}

module.exports = requireAuth;
