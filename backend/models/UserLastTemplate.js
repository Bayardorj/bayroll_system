const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const UserLastTemplate = sequelize.define('UserLastTemplate', {
  userID: { type: DataTypes.INTEGER, primaryKey: true },
  source: { type: DataTypes.ENUM('time_logs', 'work_sessions'), primaryKey: true },
  templateID: { type: DataTypes.INTEGER, allowNull: false }
}, { tableName: 'user_last_templates', timestamps: false });

module.exports = UserLastTemplate;