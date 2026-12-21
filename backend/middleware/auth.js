const jwt = require('jsonwebtoken');
const { User } = require('../models');

function readBearerToken(req){
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    return scheme === 'Bearer' && token ? token : null;
}

async function userFromToken(token) {
    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }

    const user = await User.findByPk(payload.userID, {
        attributes: ['userID', 'username', 'role', 'passwordChangedAt', 'deletedAt']
    });
    if(!user || user.deletedAt) return null;

    // The token that issued for the password change, is not valid now
    if(user.passwordChangedAt) {
        const changedAtSeconds = Math.floor(user.passwordChangedAt.getTime() / 1000);
        if(payload.iat < changedAtSeconds) return null;
    }
    return { userID: user.userID, username: user.username, role: user.role };
}


// Verify JWT token
const authenticate = async (req, res, next) => {
  const token = readBearerToken(req);
  if (!token) return res.status(401).json({ error: 'No token' });

  try {
    const user = await userFromToken(token);
    if (!user) return res.status(401).json({ error: 'Invalid token' });
    req.user = user;
    next();
  } catch (err) {
    console.error('authenticate failed:', err.message);
    res.status(500).json({ error: 'Server error' });
  }
};

// 
const optionalAuth = async (req, res, next) => {
  const token = readBearerToken(req);
  if (token) {
    try {
      req.user = (await userFromToken(token)) || undefined;
    } catch {
      //  the request continues as an anonymous visitor
    }
  }
  next();
};

// Only allow admin role
const adminOnly = (req, res, next) => {
    if(req.user?.role !== 'admin'){
        return res.status(403).json({ error: 'Admin access required' });
    }
    next();
};

module.exports = { authenticate, adminOnly, optionalAuth };
