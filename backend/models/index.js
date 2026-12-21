const Employee = require('./Employee');
const ScheduleType = require('./ScheduleType');
const SalaryRule  = require('./SalaryRule');
const WorkSchedule = require('./WorkSchedule');
const TimeLog     = require('./TimeLog');
const WorkSession = require('./WorkSession');
const User = require('./User');
const AuditLog = require('./AuditLog');
const ImportLog = require('./ImportLog');
const PublicHoliday = require('./PublicHoliday');
const ViewTemplate = require('./ViewTemplate');
const UserLastTemplate = require('./UserLastTemplate');
const PasswordResetToken = require('./PasswordResetToken');
const EmailVerification = require('./EmailVerification');
// Associations
// ScheduleType to SalaryRule
ScheduleType.hasMany(SalaryRule, { foreignKey: 'scheduleTypeID' });
SalaryRule.belongsTo(ScheduleType, { foreignKey: 'scheduleTypeID' });

ScheduleType.hasMany(WorkSchedule,  { foreignKey: 'scheduleTypeID' });
WorkSchedule.belongsTo(ScheduleType, { foreignKey: 'scheduleTypeID' });

ScheduleType.hasMany(Employee,  { foreignKey: 'scheduleTypeID' });
Employee.belongsTo(ScheduleType, { foreignKey: 'scheduleTypeID' });

// Employee to TimeLog via readerID — card reader identifier
Employee.hasMany(TimeLog, { foreignKey: 'readerID', sourceKey: 'readerID' });
TimeLog.belongsTo(Employee, { foreignKey: 'readerID', targetKey: 'readerID' });


TimeLog.hasMany(WorkSession, { foreignKey: 'time_logID' });
WorkSession.belongsTo(TimeLog, { foreignKey: 'time_logID' });
 

Employee.hasMany(WorkSession, { foreignKey: 'employeeID' });
WorkSession.belongsTo(Employee, { foreignKey: 'employeeID' });
 

WorkSchedule.hasMany(WorkSession, { foreignKey: 'scheduleID' });
WorkSession.belongsTo(WorkSchedule, { foreignKey: 'scheduleID' });

// A template belongs to the user who created it 
ViewTemplate.belongsTo(User, { foreignKey: 'ownerID' });

module.exports = { ScheduleType, SalaryRule, WorkSchedule, Employee, TimeLog, WorkSession, User, AuditLog, ImportLog, ViewTemplate, UserLastTemplate, PasswordResetToken, PublicHoliday, EmailVerification };