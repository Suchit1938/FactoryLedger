const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function ensureOwnerUser() {
  const name = process.env.OWNER_NAME || 'Factory Owner';
  const email = process.env.OWNER_EMAIL;
  const password = process.env.OWNER_PASSWORD;

  if (!email || !password) {
    throw new Error('OWNER_EMAIL and OWNER_PASSWORD are required in server/.env');
  }

  const existingOwner = await User.findOne({ email: email.toLowerCase().trim() });
  if (existingOwner) {
    if (existingOwner.role !== 'owner' || existingOwner.isActive === false) {
      existingOwner.role = 'owner';
      existingOwner.isActive = true;
      await existingOwner.save();
    }
    return existingOwner;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  return User.create({
    name,
    email,
    passwordHash,
    role: 'owner',
    isActive: true,
  });
}

module.exports = { ensureOwnerUser };
