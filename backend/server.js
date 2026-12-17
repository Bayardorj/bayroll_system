require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sequelize = require('./config/database');
const { authenticate, adminOnly } = require('./middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

//Routes
// public route
app.use('/api/auth', require('./routes/auth'));

// routes that any authenticated user can access
app.use('/api/schedule-types', require('./routes/scheduleTypes'));
app.use('/api/salary-rules', require('./routes/salaryRules'));
app.use('/api/work-schedules', require('./routes/workSchedule'));
app.use('/api/employees', require('./routes/employees'));
app.use('/api/time-logs', require('./routes/timeLogs'));
app.use('/api/work-sessions', authenticate, require('./routes/workSessions'));
app.use('/api/payroll', require('./routes/payroll'));
app.use('/api/dashboard', authenticate, require('./routes/dashboard'));
app.use('/api/views', authenticate, require('./routes/views'));
app.use('/api/view-templates', authenticate, require('./routes/viewTemplates'));
app.use('/api/holidays', authenticate, require('./routes/holidays'));
// routes that only admin can access
app.use('/api/import', authenticate, adminOnly, require('./routes/import'));
app.use('/api/audit-logs', authenticate, require('./routes/auditLogs'));
sequelize.authenticate().then(() => {
    console.log('MySQL connected');
    app.listen(process.env.PORT || 3001,
        () => console.log(`Server running on port ${process.env.PORT}`));
}).catch(err => console.error('DB connection failed: ', err));

