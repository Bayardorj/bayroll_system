const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const SalaryRule = sequelize.define('SalaryRule',{
    ruleID:    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    scheduleTypeID:{ type: DataTypes.INTEGER, allowNull: false },
    rule_name:          { type: DataTypes.STRING(100), allowNull: false },
    overtime_mult:      { type: DataTypes.DECIMAL(4,2), allowNull: false, defaultValue: 1.50 },
    night_mult:      { type: DataTypes.DECIMAL(4,2), allowNull: false, defaultValue: 1.50 },
    holiday_mult:    { type: DataTypes.DECIMAL(4,2), allowNull: false, defaultValue: 2.00 },
    valid_from: { type: DataTypes.DATEONLY, allowNull: false},
    daily_limit_hour:      { type: DataTypes.DECIMAL(4,2), allowNull: false, defaultValue: 8.00 },
    weekly_limit_hour:      { type: DataTypes.DECIMAL(5,2), allowNull: false, defaultValue: 40.00 },
    night_start: { type: DataTypes.TIME, allowNull: false, defaultValue: '22:00:00' },
    night_end: { type: DataTypes.TIME, allowNull: false, defaultValue: '06:00:00' },
}, { tableName: 'salary_rules', timestamps: false });

module.exports = SalaryRule;