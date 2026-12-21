const rateLimit = require('express-rate-limit');

const limiter = (minutes, limit, message, options = {}) => rateLimit({
    windowMs : minutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
    ...options
});

module.exports = {
    // only failed login will be counted
    loginLimiter: limiter(15, 10, 'Too many failed logins. Try again in 15 minutes.',{ skipSuccessfulRequests: true }),
    forgotLimiter: limiter(15, 5, 'Too many requests. Try again in 15 minutes.'),
    resetLimiter: limiter(15, 10, 'Too many attempts. Try again in 15 minutes.'),
    registerLimiter: limiter(15, 20, 'Too many registration attempts. Try again in 15 minutes.'),
    verifyLimiter: limiter(15, 20, 'Too many code requests. Try again in 15 minutes.')
};