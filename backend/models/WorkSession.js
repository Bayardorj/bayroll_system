const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
 
const WorkSession = sequelize.define('WorkSession', {
  sessionID: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  time_logID: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  employeeID: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  scheduleID: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  work_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  regular_hours: {
    type: DataTypes.DECIMAL(6, 4),
    allowNull: false,
    defaultValue: 0.0000
  },
  overtime_hours: {
    type: DataTypes.DECIMAL(6, 4),
    allowNull: false,
    defaultValue: 0.0000
  },
  weekly_ot_hours: {
    type: DataTypes.DECIMAL(6, 4),
    allowNull: false,
    defaultValue: 0.0000
  },
  night_hours: {
    type: DataTypes.DECIMAL(6, 4),
    allowNull: false,
    defaultValue: 0.0000
  },
  total_hours: {
    type: DataTypes.DECIMAL(6, 4),
    allowNull: false,
    defaultValue: 0.0000
  },
  is_holiday: {
    type: DataTypes.TINYINT(1),
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'work_sessions',
  timestamps: false
});
 
module.exports = WorkSession;