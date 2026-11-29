const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../models')

// Register
router.post('/register', async (req, res) => {
    try {
        const { username, password, role } = req.body;
        const hash = await bcrypt.hash(password, 10);
        const user = await User.create({ username, password: hash, role: role || 'hr'});
        await writeAuditLog({
          req, action: 'CREATE', tableName: 'users',
          recordID: user.userID,
          previousValue: null,
          newValue: { userID: user.userID, username: user.username, role: user.role }
          // it never log the password hash
        }); 
        res.status(201).json({ message: 'User created', userID: user.userID });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

// Login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ where: { username } });
        if (!user) return res.status(401).json({ error: 'Invalid credentials' });
        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(401).json({ error: 'Invalid credentials' });
        const token = jwt.sign(
            { userID: user.userID, username: user.username, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );
        res.json({ token, role: user.role, username: user.username });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
