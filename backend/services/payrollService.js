const { WorkSession, Employee, SalaryRule, ScheduleType } = require('../models');
const { Op } = require('sequelize');

async function calculatePayroll(employeeID, dateFrom, dateTo){
    // fetch employee directly
    const employee = await Employee.findByPk(employeeID);
    if (!employee) throw new Error('Employee not found');

    // fetch salary rule using employee's scheduleTypeID directly
  const scheduleTypeID = employee.scheduleTypeID;
  if (!scheduleTypeID)
    throw new Error(`Employee ${employeeID} has no scheduleTypeID assigned`);

    const rule = await SalaryRule.findOne({
        where: { scheduleTypeID: scheduleTypeID },
        order: [['valid_from', 'DESC']]
    });
    if (!rule) throw new Error('No salary rule found');

    // If employee's ovrtime mult is given, use it
    // if not, use rule's multiplier
    const overtimeRate = employee.overtime_rate !== null && employee.overtime_rate !== undefined
      ? parseFloat(employee.overtime_rate)
      : parseFloat(rule.overtime_mult) * parseFloat(employee.pay_rate);

    const nightMult = parseFloat(rule.night_mult);
    const holidayMult = rule.holiday_mult !== null && rule.holiday_mult !== undefined
      ? parseFloat(rule.holiday_mult)
      : 1;
    const payRate = parseFloat(employee.pay_rate);
    const baseSalary = parseFloat(employee.baseSalary);

    const sessions = await WorkSession.findAll({
        where: {
            employeeID,
            work_date: { [Op.between]: [dateFrom, dateTo] }
        }
    });
    
    // aggregate hours
    let totalRegular = 0;
    let totalOvertime = 0;
    let totalWeeklyOT = 0;
    let totalNight = 0;
    let totalHoliday = 0;

    sessions.forEach(s => {
        const regular = parseFloat(s.regular_hours) || 0;
        const overtime = parseFloat(s.overtime_hours) || 0;
        const weeklyOT = parseFloat(s.weekly_ot_hours) || 0;

        totalRegular += parseFloat(s.regular_hours) || 0;
        totalOvertime += parseFloat(s.overtime_hours) || 0;
        totalWeeklyOT += parseFloat(s.weekly_ot_hours) || 0;
        totalNight += parseFloat(s.night_hours) || 0;
        if (s.is_holiday) totalHoliday += regular + overtime + weeklyOT;
    });

    // Night hour is counted in regular or overtime hour beside as night hour
    // So, i apply the night supplement on top
    const regularPay = totalRegular * payRate;
    const overtimePay = (totalOvertime + totalWeeklyOT) *  overtimeRate;
    const nightSupplement = totalNight * payRate * (nightMult - 1);
    const holidaySupplement = totalHoliday * payRate * (holidayMult - 1);
    const grossPay = regularPay + overtimePay + nightSupplement + holidaySupplement;

    return {
        employee: {
            employeeID,
            name: `${employee.name} ${employee.surname}`,
            readerID: employee.readerID
        },
        period: { from: dateFrom, to: dateTo },
        hours: {
            regular: totalRegular,
            overtime: totalOvertime,
            weeklyOT: totalWeeklyOT,
            night: totalNight,
            holiday: totalHoliday,
            total: totalRegular + totalOvertime + totalWeeklyOT
        },
        rates: {
            payRate, overtimeRate, nightMult
        },
        pay: {
            regularPay: parseFloat(regularPay.toFixed(2)),
            overtimePay: parseFloat(overtimePay.toFixed(2)),
            nightSupplement: parseFloat(nightSupplement.toFixed(2)),
            holidaySupplement: parseFloat(holidaySupplement.toFixed(2)),
            grossPay: parseFloat(grossPay.toFixed(2)),
            baseSalary
        },
        sessionCount: sessions.length
    };
}

module.exports = { calculatePayroll };