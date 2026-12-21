const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const EmailVerification = sequelize.define('EmailVerification', {
    verificationID: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    purpose:      { type: DataTypes.ENUM('register', 'email'), allowNull: false },
    userID:       { type: DataTypes.INTEGER, allowNull: true },
    username:     { type: DataTypes.STRING(100), allowNull: true },
    email:        { type: DataTypes.STRING(150), allowNull: false },
    passwordHash: { type: DataTypes.STRING(255), allowNull: true },
    role:         { type: DataTypes.ENUM('admin', 'user'), allowNull: false, defaultValue: 'user' },
    codeHash:     { type: DataTypes.STRING(64), allowNull: false },
    attempts:     { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    expiresAt:    { type: DataTypes.DATE, allowNull: false },
    lastSentAt:   { type: DataTypes.DATE, allowNull: false },
    createdAt:    { type: DataTypes.DATE, allowNull: false }
}, { tableName: 'email_verifications', timestamps: false });

module.exports = EmailVerification;
