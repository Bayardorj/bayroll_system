const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const PublicHoliday = sequelize.define('PublicHoliday',{
    holidayID: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    holiday_date: { type: DataTypes.DATEONLY, allowNull: false, unique: true },
    name: { type: DataTypes.STRING(150), allowNull: false },
    source: { type: DataTypes.ENUM('api','manual'), allowNull: false, defaultValue: 'api' },
    excluded: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, { tableName: 'public_holidays', timestamps: false });

module.exports = PublicHoliday;
