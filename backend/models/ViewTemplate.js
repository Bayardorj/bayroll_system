const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ViewTemplate = sequelize.define('ViewTemplate', {
  templateID: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(100), allowNull: false },
  source: { type: DataTypes.ENUM('time_logs', 'work_sessions'), allowNull: false },
  ownerID: { type: DataTypes.INTEGER, allowNull: false },
  isShared: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  config: { type: DataTypes.JSON, allowNull: false }
}, { tableName: 'view_templates', timestamps: true });

module.exports = ViewTemplate;