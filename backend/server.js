require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sequelize = require('./config/database');
const { authenticate, adminOnly } = require('./middleware/auth');

const app = express();

app.set('trust proxy', 1);
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map(origin => origin.trim()).filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

// used by the hosting platform to check that the service is up
app.get('/api/health', (req, res) => res.json({ ok: true }));
//Routes
// public route
app.use('/api/auth', require('./routes/auth'));

// routes that any authenticated user can access
app.use('/api/schedule-types', authenticate, require('./routes/scheduleTypes'));
app.use('/api/salary-rules', authenticate, require('./routes/salaryRules'));
app.use('/api/work-schedules', authenticate, require('./routes/workSchedule'));
app.use('/api/employees', authenticate, require('./routes/employees'));
app.use('/api/time-logs', authenticate, require('./routes/timeLogs'));
app.use('/api/work-sessions', authenticate, require('./routes/workSessions'));
app.use('/api/payroll', authenticate, require('./routes/payroll'));
app.use('/api/dashboard', authenticate, require('./routes/dashboard'));
app.use('/api/views', authenticate, require('./routes/views'));
app.use('/api/view-templates', authenticate, require('./routes/viewTemplates'));
app.use('/api/holidays', authenticate, require('./routes/holidays'));
// routes that only admin can access
app.use('/api/import', authenticate, adminOnly, require('./routes/import'));
app.use('/api/audit-logs', authenticate, adminOnly, require('./routes/auditLogs'));
sequelize.authenticate().then(() => {
    console.log('MySQL connected');
    app.listen(process.env.PORT || 3001,
        () => console.log(`Server running on port ${process.env.PORT || 3001}`));

    const shutdown = (signal) => {
        console.log(`${signal} received, closing connections`);
        server.close(async () => {
            try { await sequelize.close(); } catch { /* already closed */ }
            process.exit(0);
        });
        setTimeout(() => process.exit(1), 10000).unref();   // do not hang forever
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

}).catch(err => console.error('DB connection failed: ', err));

