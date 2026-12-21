const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define('User', {
    userID:   { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    password: { type: DataTypes.STRING(255), allowNull: false },
    role:     { type: DataTypes.ENUM('admin', 'user'), allowNull: false, defaultValue: 'user' },
    email:    { type: DataTypes.STRING(150), allowNull: true, unique: true },
    emailVerifiedAt: { type: DataTypes.DATE, allowNull: true },
    deletedAt: { type: DataTypes.DATE, allowNull: true },
    passwordChangedAt: { type: DataTypes.DATE, allowNull: true }
}, { tableName: 'users', timestamps: false });

module.exports = User;