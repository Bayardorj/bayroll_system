const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PasswordResetToken = sequelize.define('PasswordResetToken', {
  tokenID:   { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userID:    { type: DataTypes.INTEGER, allowNull: false },
  tokenHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
  expiresAt: { type: DataTypes.DATE, allowNull: false },
  usedAt:    { type: DataTypes.DATE, allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, { tableName: 'password_reset_tokens', timestamps: false });

module.exports = PasswordResetToken;