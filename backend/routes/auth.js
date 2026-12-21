const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const { User, PasswordResetToken, EmailVerification } = require('../models');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { loginLimiter, forgotLimiter, resetLimiter,
        registerLimiter, verifyLimiter } = require('../middleware/rateLimits');
const { passwordError } = require('../services/passwordPolicy');
const { sendPasswordResetEmail, sendVerificationCodeEmail } = require('../services/mailService');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

const token_lifetime_minutes = 30;
const resend_cooldown_ms = 60 * 1000;
const bcrypt_rounds = 10;
const code_lifetime_minutes = 10;
const max_code_attempts = 5;
const code_pattern = /^\d{6}$/;
const username_pattern = /^[A-Za-z0-9._-]{3,50}$/;
const email_pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// if the user does not exist, so the response time does not give it away
const dummy_hash = bcrypt.hashSync('not-a-real-password', bcrypt_rounds);

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
// whole seconds, because a JWT "iat" has no fractions
const nowInWholeSeconds = () => dayjs.utc().startOf('second').toDate();

// 6-digit code. Only a keyed hash of it is stored.
const makeCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
const hashCode = (code) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(String(code)).digest('hex');
function codeMatches(code, storedHash) {
  const a = Buffer.from(hashCode(code), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const codeExpiry = () => new Date(Date.now() + code_lifetime_minutes * 60 * 1000);
const cooldownActive = (record) =>
  Boolean(record) && Date.now() - new Date(record.lastSentAt).getTime() < resend_cooldown_ms;

// Checks the code of a pending record. Sends the error reply itself and returns false when it fails.
async function checkCode(record, code, res, retryHint) {
  if (!record || new Date(record.expiresAt) < new Date()) {
    if (record) await record.destroy();
    res.status(400).json({ error: `The code has expired. ${retryHint}` });
    return false;
  }
  if (!code_pattern.test(String(code || '').trim()) || !codeMatches(String(code).trim(), record.codeHash)) {
    const attempts = record.attempts + 1;
    if (attempts >= max_code_attempts) {
      await record.destroy();
      res.status(400).json({ error: `Too many wrong codes. ${retryHint}` });
    } else {
      await record.update({ attempts });
      res.status(400).json({
        error: `Wrong code. ${max_code_attempts - attempts} attempt(s) left.`
      });
    }
    return false;
  }
  return true;
}

function signToken(user) {
  return jwt.sign(
    { userID: user.userID, username: user.username, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

// register
// when admin register user, the account is created and email could be confirmed later
// for self registration, account isn't be created until the verification
router.post('/register', registerLimiter, optionalAuth, async (req, res) => {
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
    // this prefix is used for deleted accounts
    if (/^deleted_/i.test(username)) {
      return res.status(400).json({ error: 'This username is reserved. Choose another one.' });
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

    const passwordHash = await bcrypt.hash(password, bcrypt_rounds);

    if (isAdmin) {
      const user = await User.create({ username, email, password: passwordHash, role });
      return res.status(201).json({ message: 'User created', userID: user.userID });
    }

    // only real accounts owns name or email, pending ones are replaced
    await EmailVerification.destroy({ where: { expiresAt: { [Op.lt]: new Date() } } });
    await EmailVerification.destroy({ where: { purpose: 'register', [Op.or]: [{ username }, { email }] } });

    const code = makeCode();
    const record = await EmailVerification.create({
      purpose: 'register', username, email, passwordHash, role: 'user',
      codeHash: hashCode(code), expiresAt: codeExpiry(),
      lastSentAt: new Date(), createdAt: new Date()
    });
    try {
      await sendVerificationCodeEmail({ to: email, username, code, minutes: code_lifetime_minutes });
    } catch (mailErr) {
      await record.destroy();
      console.error('verification mail failed:', mailErr.message);
      return res.status(500).json({ error: 'Could not send the verification email. Try again later.' });
    }

    res.status(202).json({ pending: true, email, minutes: code_lifetime_minutes });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'Username or email is already registered' });
    }
    console.error('register failed:', err.message);
    res.status(400).json({ error: 'Registration failed' });
  }
});

// finish self-registration with the code
router.post('/register/verify', verifyLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const record = await EmailVerification.findOne({ where: { purpose: 'register', email } });

    if (!(await checkCode(record, req.body?.code, res, 'Register again.'))) return;

    try {
      await sequelize.transaction(async (transaction) => {
        await User.create({
          username: record.username,
          email: record.email,
          password: record.passwordHash,
          role: 'user',
          emailVerifiedAt: new Date()
        }, { transaction });
        await record.destroy({ transaction });
      });
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        await record.destroy();
        return res.status(400).json({
          error: 'This username or email was registered in the meantime. Register again.'
        });
      }
      throw err;
    }

    res.status(201).json({ message: 'Account created. You can log in now.' });
  } catch (err) {
    console.error('register verify failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// send a new code for a pending self-registration
router.post('/register/resend', verifyLimiter, async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const record = await EmailVerification.findOne({ where: { purpose: 'register', email } });

    if (!record || new Date(record.expiresAt) < new Date()) {
      if (record) await record.destroy();
      return res.status(400).json({ error: 'Registration expired. Register again.' });
    }
    if (cooldownActive(record)) {
      return res.status(429).json({ error: 'Wait a minute before asking for another code.' });
    }

    const code = makeCode();
    await record.update({
      codeHash: hashCode(code), attempts: 0,
      expiresAt: codeExpiry(), lastSentAt: new Date()
    });
    await sendVerificationCodeEmail({
      to: record.email, username: record.username, code, minutes: code_lifetime_minutes
    });
    res.json({ pending: true, email, minutes: code_lifetime_minutes });
  } catch (err) {
    console.error('register resend failed:', err.message);
    res.status(500).json({ error: 'Could not send the verification email. Try again later.' });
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
      email: user.email,
      emailVerified: Boolean(user.emailVerifiedAt)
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

    // only a verified email may receive a reset link
    const user = await User.findOne({ where: { email, emailVerifiedAt: { [Op.ne]: null } } });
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

// reset password by email link)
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
      if (claimed === 0) return false; 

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

// change password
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
      attributes: ['userID', 'username', 'role', 'email', 'emailVerifiedAt']
    });
    res.json({
      userID: user.userID, username: user.username, role: user.role,
      email: user.email, emailVerified: Boolean(user.emailVerifiedAt)
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Ask for a code with a new email. it changes the email,
// without a body it verifies the email already saved on the account.
router.post('/me/email/request', authenticate, verifyLimiter, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userID);
    const requested = normalizeEmail(req.body?.email);
    const changing = Boolean(requested) && requested !== normalizeEmail(user.email);
    let target;

    if (changing) {
      if (!email_pattern.test(requested)) {
        return res.status(400).json({ error: 'Enter a valid email address' });
      }
      if (!(await bcrypt.compare(String(req.body?.currentPassword || ''), user.password))) {
        return res.status(400).json({ error: 'Current password is incorrect' });
      }
      if (await User.findOne({ where: { email: requested, userID: { [Op.ne]: user.userID } } })) {
        return res.status(400).json({ error: 'This email is already used by another account' });
      }
      target = requested;
    } else {
      if (!user.email) return res.status(400).json({ error: 'Add an email first' });
      if (user.emailVerifiedAt) return res.status(400).json({ error: 'Your email is already verified' });
      target = user.email;
    }

    const existing = await EmailVerification.findOne({ where: { purpose: 'email', userID: user.userID } });
    if (cooldownActive(existing)) {
      return res.status(429).json({ error: 'Wait a minute before asking for another code.' });
    }
    await EmailVerification.destroy({ where: { purpose: 'email', userID: user.userID } });

    const code = makeCode();
    const record = await EmailVerification.create({
      purpose: 'email', userID: user.userID, email: target,
      codeHash: hashCode(code), expiresAt: codeExpiry(),
      lastSentAt: new Date(), createdAt: new Date()
    });
    try {
      await sendVerificationCodeEmail({
        to: target, username: user.username, code, minutes: code_lifetime_minutes
      });
    } catch (mailErr) {
      await record.destroy();
      console.error('verification mail failed:', mailErr.message);
      return res.status(500).json({ error: 'Could not send the verification email. Try again later.' });
    }

    res.json({ pending: true, email: target, minutes: code_lifetime_minutes });
  } catch (err) {
    console.error('email request failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// if verification is confirmed, the email is saved and marked as verified
router.post('/me/email/verify', authenticate, verifyLimiter, async (req, res) => {
  try {
    const record = await EmailVerification.findOne({
      where: { purpose: 'email', userID: req.user.userID }
    });
    if (!(await checkCode(record, req.body?.code, res, 'Request a new code.'))) return;

    const user = await User.findByPk(req.user.userID);
    try {
      await sequelize.transaction(async (transaction) => {
        await user.update({ email: record.email, emailVerifiedAt: new Date() }, { transaction });
        await record.destroy({ transaction });
      });
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        await record.destroy();
        return res.status(400).json({ error: 'This email is already used by another account' });
      }
      throw err;
    }

    res.json({ email: user.email, emailVerified: true });
  } catch (err) {
    console.error('email verify failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

// delete own account
router.delete('/me', authenticate, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.userID);
    if (!user || user.deletedAt) return res.status(401).json({ error: 'Invalid token' });

    if (!(await bcrypt.compare(String(req.body?.currentPassword || ''), user.password ))) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const unusablePassword = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), bcrypt_rounds);

    const done = await sequelize.transaction(async (transaction) => {
      // the last admin cannot leave
      if (user.role === 'admin') {
        const admins = await User.findAll({
          where: { role: 'admin', deletedAt: null },
          attributes: ['userID'], transaction, lock: transaction.LOCK.UPDATE
        });
        if (!admins.some(a => a.userID !== user.userID)) return false;
      }

      await user.update({
        username: `deleted_${user.userID}`,
        email: null,
        emailVerifiedAt: null,
        password: unusablePassword,
        passwordChangedAt: nowInWholeSeconds(),
        deletedAt: new Date()
      }, { transaction });

      await PasswordResetToken.destroy({ where: { userID: user.userID }, transaction });
      await EmailVerification.destroy({ where: { userID: user.userID }, transaction });
      return true;
    });

    if (!done) {
      return res.status(400).json({
        error: 'You are the only admin. Make another user an admin before deleting this account.'
      });
    }
    res.json({ message: 'Account deleted' });
  } catch (err) {
    console.error('delete account failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;