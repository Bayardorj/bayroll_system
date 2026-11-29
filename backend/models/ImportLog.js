const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ImportLog = sequelize.define('ImportLog', {
  importID: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  filename: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  importedBy: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  importedByName: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  importedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  totalRows: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  validRows: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  flaggedRows: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  sessionCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  errorCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  }
}, {
  tableName:  'import_logs',
  timestamps: false
});

module.exports = ImportLog;