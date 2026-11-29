const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const WorkSchedule = sequelize.define('WorkSchedule',{
    scheduleID:    { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    scheduleTypeID:{ type: DataTypes.INTEGER, allowNull: false },
    name:          { type: DataTypes.STRING(100), allowNull: false },
    shift:         {type: DataTypes.STRING(50), allowNull: true},
    start_day:     {type: DataTypes.TINYINT, allowNull: false, defaultValue: 1},
    end_day:       {type: DataTypes.TINYINT, allowNull: false, defaultValue: 5},
    working_days_perWeek: {type: DataTypes.TINYINT, allowNull: false, defaultValue: 5}

}, { tableName: 'work_schedule', timestamps: false });

module.exports = WorkSchedule;