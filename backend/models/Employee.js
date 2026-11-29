const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Employee = sequelize.define('Employee',{
    employeeID:    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    scheduleTypeID:{ type: DataTypes.INTEGER, allowNull: false },
    name:          { type: DataTypes.STRING(100), allowNull: false },
    surname:       { type: DataTypes.STRING(100), allowNull: false },
    email:         { type: DataTypes.STRING(150), unique: true },
    address:       { type: DataTypes.STRING(255) },
    phone:         { type: DataTypes.STRING(30) },
    status:        { type: DataTypes.ENUM('active','inactive','on_leave','terminated'),
                   defaultValue: 'active' },
    readerID:      { type: DataTypes.STRING(50), allowNull: false, unique: true },
    baseSalary:    { type: DataTypes.DECIMAL(10,2), defaultValue: 0 },
    pay_rate:      { type: DataTypes.DECIMAL(8,2), defaultValue: 0 },
    overtime_rate: { type: DataTypes.DECIMAL(4,2), allowNull: true }
}, { tableName: 'employees', timestamps: false });

module.exports = Employee;
