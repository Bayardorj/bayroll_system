const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { User, PasswordResetToken } = require('../models');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { loginLimiter, forgotLimiter, resetLimiter } = require('../middleware/rateLimits');
const { passwordError } = require('../services/passwordPolicy');
const { sendPasswordResetEmail } = require('../services/mailService');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const token_lifetime_minutes = 30;
const resend_cooldown_ms = 60 * 1000;
const bcrypt_rounds = 10;
const username_pattern = /^[A-Za-z0-9._-]{3,50}$/;
const email_pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// if the user does not exist, so the response time does not give it away
const dummy_hash = bcrypt.hashSync('not-a-real-password', bcrypt_rounds);

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
// whole seconds, because a JWT "iat" has no fractions
const nowInWholeSeconds = () => dayjs.utc().startOf('second').toDate();

function signToken(user) {
  return jwt.sign(
    { userID: user.userID, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

// register
router.post('/register', optionalAuth, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const email = normalizeEmail(req.body?.email);

    if (typeof username !== 'string' || !username_pattern.test(username)) {
      return res.status(400).json({
        error: 'Username must be 3-50 characters: letters, digits, dot, underscore or hyphen'
      });
    }
    if (!email_pattern.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    const problem = passwordError(password);
    if (problem) return res.status(400).json({ error: problem });

    // only a logged in admin may choose the role
    const isAdmin = req.user && req.user.role === 'admin';
    const role = isAdmin && req.body.role === 'admin' ? 'admin' : 'user';

    // case sensetivity for username
    if (await User.findOne({ where: { username } })) {
      return res.status(400).json({
        error: 'Username is already taken (names that differ only by letter case count as the same)'
      });
    }
    if (await User.findOne({ where: { email } })) {
      return res.status(400).json({ error: 'This email is already registered' });
    }

    const user = await User.create({
      username,
      email,
      password: await bcrypt.hash(password, bcrypt_rounds),
      role
    });

    res.status(201).json({ message: 'User created', userID: user.userID });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Username or email is already registered' });
    }
    console.error('register failed:', err.message);
    res.status(400).json({ error: 'Registration failed' });
  }
});

// login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = await User.findOne({ where: { username } });
    const exactMatch = Boolean(user) && user.username === username;
    const passwordOk = await bcrypt.compare(password, exactMatch ? user.password : dummy_hash);

    if (!exactMatch || !passwordOk) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    res.json({
      token: signToken(user),
      role: user.role,
      username: user.username,  
      email: user.email
    });
  } catch (err) {
    console.error('login failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// forgot password
router.post('/forgot-password', forgotLimiter, async (req, res) => {
  const reply = { message: 'If an account with that email exists, a reset link has been sent.' };

  try {
    const email = normalizeEmail(req.body?.email);
    if (!email_pattern.test(email)) return res.json(reply);

    const user = await User.findOne({ where: { email } });
    if (user) {
      // if request token was requested less than a minute ago, it will not send again
      const recent = await PasswordResetToken.findOne({
        where: {
          userID: user.userID,
          createdAt: { [Op.gt]: new Date(Date.now() - resend_cooldown_ms) }
        }
      });

      if (!recent) {
        const token = crypto.randomBytes(32).toString('hex');

        // earlier unused links of this user stop working
        await PasswordResetToken.update(
          { usedAt: new Date() },
          { where: { userID: user.userID, usedAt: null } }
        );
        await PasswordResetToken.create({
          userID: user.userID,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + token_lifetime_minutes * 60 * 1000),
          createdAt: new Date()
        });

        const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        await sendPasswordResetEmail({
          to: user.email,
          username: user.username,
          link: `${baseUrl}/reset-password?token=${token}`,
          minutes: token_lifetime_minutes
        });
      }
    }
    res.json(reply);
  } catch (err) {
    console.error('forgot-password failed:', err.message);
    res.json(reply);
  }
});

// reset password (from the email link)
router.post('/reset-password', resetLimiter, async (req, res) => {
  try {
    const { token, password } = req.body || {};
    const invalidLink = { error: 'This reset link is invalid or has expired. Request a new one.' };

    const problem = passwordError(password);
    if (problem) return res.status(400).json({ error: problem });
    if (typeof token !== 'string' || token.length !== 64) return res.status(400).json(invalidLink);

    const record = await PasswordResetToken.findOne({
      where: {
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { [Op.gt]: new Date() }
      }
    });
    if (!record) return res.status(400).json(invalidLink);

    const user = await User.findByPk(record.userID);
    if (!user) return res.status(400).json(invalidLink);

    const hash = await bcrypt.hash(password, bcrypt_rounds);

    // the link is used up and the password changes together
    const done = await sequelize.transaction(async (transaction) => {
      const [claimed] = await PasswordResetToken.update(
        { usedAt: new Date() },
        { where: { tokenID: record.tokenID, usedAt: null }, transaction }
      );
      if (claimed === 0) return false;   // the link was used a moment ago

      await user.update(
        { password: hash, passwordChangedAt: nowInWholeSeconds() },
        { transaction }
      );
      // other unused links will be removed
      await PasswordResetToken.update(
        { usedAt: new Date() },
        { where: { userID: user.userID, usedAt: null }, transaction }
      );
      return true;
    });
    if (!done) return res.status(400).json(invalidLink);

    res.json({ message: 'Password changed. You can log in now.' });
  } catch (err) {
    console.error('reset-password failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// change password (logged in)
router.post('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    const problem = passwordError(newPassword);
    if (problem) return res.status(400).json({ error: problem });

    const user = await User.findByPk(req.user.userID);

    if (!(await bcrypt.compare(String(currentPassword || ''), user.password))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    if (await bcrypt.compare(newPassword, user.password)) {
      return res.status(400).json({ error: 'The new password must be different from the current one' });
    }

    await user.update({
      password: await bcrypt.hash(newPassword, bcrypt_rounds),
      passwordChangedAt: nowInWholeSeconds()
    });

    // other sessions are now invalid, so this session gets a fresh token
    res.json({ message: 'Password changed', token: signToken(user) });
  } catch (err) {
    console.error('change-password failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// own account
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userID, {
      attributes: ['userID', 'username', 'role', 'email']
    });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

router.put('/me/email', authenticate, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email_pattern.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }

    const user = await User.findByPk(req.user.userID);
    if (!(await bcrypt.compare(String(req.body?.currentPassword || ''), user.password))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    if (await User.findOne({ where: { email, userID: { [Op.ne]: user.userID } } })) {
      return res.status(400).json({ error: 'This email is already used by another account' });
    }

    const previousEmail = user.email;
    await user.update({ email });

    res.json({ email });
  } catch (err) {
    console.error('update email failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;