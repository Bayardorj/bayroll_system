const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const TimeLog = sequelize.define('TimeLog',{
    time_logID:    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    readerID:      {type: DataTypes.STRING(50), allowNull: false, unique: true},
    check_in:      {type: DataTypes.DATE, allowNull: false},
    check_out:     {type: DataTypes.DATE, allowNull: true, defaultValue: null},
    raw_hours:     {type: DataTypes.DECIMAL(6,4), allowNull: true, defaultValue: null},
    flag:          {type: DataTypes.ENUM('valid','zero_duration','missing_checkout','long_shift','flagged'),
                allowNull: false,  defaultValue: 'valid'},
    imported_at:   {type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW}
}, { tableName: 'time_logs', timestamps: false, indexes: [{ unique: true, name: 'uq_time_logs_reader_checkin', fields: ['readerID', 'check_in'] }] });

module.exports = TimeLog;