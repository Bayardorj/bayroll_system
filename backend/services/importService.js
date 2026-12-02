const XLSX = require('xlsx');
const { Op, fn, col, literal } = require('sequelize');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const isoWeek = require('dayjs/plugin/isoWeek');
dayjs.extend(isoWeek);
const { TimeLog, WorkSession, Employee, WorkSchedule, SalaryRule} = require('../models');


//Convert Excel serial number to JavaScript Date
function excelSerialToDate(serial) {
  if (!serial || isNaN(serial)) return null;
  // Excel's epoch starts Jan 1 1900, JS epoch starts Jan 1 1970
  // Difference is 25569 days, also correct for Excel's 1900 leap year bug
  const ms_per_day = 24 * 60 * 60 * 1000;
  const date = new Date((serial - 25569) * ms_per_day);
  return date;
}
// 1.Parsel Excel row
function parseExcel(buffer) {
  const wb    = XLSX.read(buffer, { type: 'buffer' }); 
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows  = XLSX.utils.sheet_to_json(sheet, {
    header: ['reader_id', 'from', 'to', 'total'],
    defval: null
  });

  // it convert serial numbers to JS Dates
  return rows.map(row => ({
    ...row,
    from:  excelSerialToDate(row.from),
    to:    excelSerialToDate(row.to),
    total: parseFloat(row.total) || 0
  }));
}

// 2.Classify and validate each row
function classifyRow(row){
    // Detect group header rows like "sk, 1 kov"
    if(!row.from && !row.to) return 'header';
    if(!row.from) return 'flagged';
    const hours = parseFloat(row.total) || 0;
    if(hours === 0) return 'zero_duration';
    if(hours > 24) return 'long_shift';
    if(!row.to) return 'missing_checkout';
    return 'valid';
}

// 3.Split session at midnight
function splitAtMidnight(checkIn, checkOut){
    const inDay = dayjs.utc(checkIn).format('YYYY-MM-DD');
    const outDay = dayjs.utc(checkOut).format('YYYY-MM-DD');

    if(inDay === outDay){
        // Same day, no split needed 
        return[{ checkIn, checkOut, date:inDay }];
    }

    // Different day, split at midnight
    const midnight = dayjs.utc(checkOut).startOf('day').toDate();
    const sessions = [
        { checkIn, checkOut: midnight, date: inDay },
        { checkIn: midnight, checkOut, date: outDay}
    ];

    // if remainder less than 1 minute, drop the remainder
    return sessions.filter(s => {
        const diff = dayjs.utc(s.checkOut).diff(dayjs.utc(s.checkIn), 'minute');
        return diff >= 1;
    });
}

// defining milliseconds since midnight
function timeToMs(time) {
  const [hour, minute, second] = String(time).split(':').map(Number);
  return ((hour * 60 + minute) * 60 + (second || 0)) * 1000;
}

// 4.Calculate night hour in a session
function calcNightHours(checkIn, checkOut, nightStart, nightEnd) {
  const start   = dayjs.utc(checkIn);
  const end     = dayjs.utc(checkOut);
  const dayStart = start.startOf('day');
  const day_ms   = 24 * 60 * 60 * 1000;

  const startMs = start.diff(dayStart, 'millisecond');
  const endMs   = end.diff(dayStart, 'millisecond');

  const start_night = timeToMs(nightStart);
  const end_night = timeToMs(nightEnd);

  // window crossing midnight from the defined range
  let windows;
  if (start_night === end_night) windows = [];
  else if (start_night > end_night) windows = [[0, end_night], [start_night, day_ms]];
  else windows = [[start_night, end_night]];

  let nightMs = 0;
  for (const [window_start, window_end] of windows) {
    nightMs += Math.max(0, Math.min(endMs, window_end) - Math.max(startMs, window_start));
  }

  return parseFloat((nightMs / 3_600_000).toFixed(4));
}

// 5. apply daily overtime
function applyDailyGate(totalHours, dailyLimit){
    const regular = Math.min(totalHours, dailyLimit);
    const overtime = Math.max(0, totalHours - dailyLimit);
    return { regular, overtime };
}

// 6. weekly overtime reclassification
// it reclassifies excess above weekly_limit_hour into weekly_ot_hours
async function applyWeeklyGate(employeeIDs, dateFrom, dateTo){
  for(const employeeID of employeeIDs) {

    // get the employee's salary rule via scheduleTypeID
    const employee = await Employee.findByPk(employeeID);
    if(!employee) continue;

    const rule = await SalaryRule.findOne({
      where: { scheduleTypeID: employee.scheduleTypeID },
      order: [['valid_from', 'DESC']]
    });
    if(!rule) continue;

    const weeklyLimit = parseFloat(rule.weekly_limit_hour);

    // it fetches all sessions in the import date range for the employee
    const sessions = await WorkSession.findAll({
      where: {
        employeeID,
        work_date: { [Op.between]: [dateFrom, dateTo] }
      },
      order: [['work_date', 'ASC']]
    });

    // Group sessions by ISO week
    const weekMap = {};
    for(const session of sessions){
      const weekKey = dayjs.utc(session.work_date).startOf('isoWeek').format('YYYY-MM-DD');
      if(!weekMap[weekKey]) weekMap[weekKey] = [];
      weekMap[weekKey].push(session);
    }

    /* For each week, it will check, if accumulated
    regular_hours exceeds weekly limit
    */
   for (const weekKey of Object.keys(weekMap)) {
    const weekSessions = weekMap[weekKey];
    let accumulatedRegular = 0;

    for(const session of weekSessions) {
      // regular + already reclassified hours, so running the gate twice gives the same result
      const sessionRegular = (parseFloat(session.regular_hours) || 0) + (parseFloat(session.weekly_ot_hours) || 0);

      if(accumulatedRegular >= weeklyLimit) {
        await session.update({ weekly_ot_hours: parseFloat(sessionRegular.toFixed(4)), regular_hours: 0 });
      } else if(accumulatedRegular + sessionRegular > weeklyLimit){
        const remainingRegular = weeklyLimit - accumulatedRegular;
        const weeklyOT = sessionRegular - remainingRegular;
        await session.update({
          weekly_ot_hours: parseFloat(weeklyOT.toFixed(4)),
          regular_hours: parseFloat(remainingRegular.toFixed(4))
        });
        accumulatedRegular = weeklyLimit;
      } else {
        await session.update({ weekly_ot_hours: 0, regular_hours: parseFloat(sessionRegular.toFixed(4)) });
        accumulatedRegular += sessionRegular;
      }
    }
   } 
  }
}

// importing process
async function processImport(buffer){
    const rows = parseExcel(buffer);
    const results = { imported: 0, sessions: 0, skipped: 0, errors: [] };

    // it will track which employees and dates were processed
    const processedEmployeeIDs = new Set();
    let minDate = null;
    let maxDate = null;

    for(const row of rows){
        const flag = classifyRow(row);

        // Skip group header row
        if(flag === 'header') continue;

        // Save to timelog regardless of flag
        const checkIn = row.from ? new Date(row.from) : null;
        const checkOut = row.to ? new Date(row.to) : null;
        const rawHours = parseFloat(row.total) || 0;

        const timeLog  = await TimeLog.create({
            readerID: String(row.reader_id),
            check_in: checkIn,
            check_out: checkOut,
            raw_hours: rawHours,
            flag
        });

        results.imported++;

        // Only process valid records into work_sessions
        if(flag !== 'valid') { results.skipped++; continue; }

        // Resolve employee
        const employee = await Employee.findOne({
            where: { readerID: String(row.reader_id) } 
        });
        if(!employee){
            results.errors.push(`Unknown readerID: ${row.reader_id}`);
            continue;
        }

        //Get schedule and salary rule
        const schedule = await WorkSchedule.findOne({
          where: { scheduleTypeID: employee.scheduleTypeID }
        });
        const rule = await SalaryRule.findOne({
          where: { scheduleTypeID: employee.scheduleTypeID },
          order: [['valid_from', 'DESC']] // most recent rule
        });

        if(!schedule || !rule){
            results.errors.push(`Missing schedule/rule for employee ${employee.readerID}`);
            continue;
        }

        // Split at midnight
        const segments = splitAtMidnight(checkIn, checkOut);

        for(const seg of segments) {
            const segHours = parseFloat(
              (dayjs.utc(seg.checkOut).diff(dayjs.utc(seg.checkIn), 'millisecond') / 3_600_000).toFixed(4)
            );

            const nightHours = calcNightHours(seg.checkIn, seg.checkOut, rule.night_start, rule.night_end);
            const { regular, overtime } = applyDailyGate(segHours, rule.daily_limit_hour);

            await WorkSession.create({
                time_logID:     timeLog.time_logID,
                employeeID:     employee.employeeID,
                scheduleID:     schedule.scheduleID,
                work_date:      seg.date,
                regular_hours:  regular,
                overtime_hours: overtime,
                weekly_ot_hours: 0,      // calculated separately at end of week
                night_hours:    nightHours,
                total_hours:    segHours,
                is_holiday:     false
                });

                results.sessions++;

                // it tracks for weekly gate
                processedEmployeeIDs.add(employee.employeeID);
                if (!minDate || seg.date < minDate) minDate = seg.date;
                if (!maxDate || seg.date > maxDate) maxDate = seg.date;
        }
    }

    //it apply weekly overtime gate after all sessions are created
    if(processedEmployeeIDs.size > 0 && minDate && maxDate) {
      await applyWeeklyGate([...processedEmployeeIDs], minDate, maxDate);
      results.weeklyGateApplied = true;
    }


    return results;
}

async function processSegments(timeLog, existingSessions = []) {
  const employee = await Employee.findOne({
    where: { readerID: String(timeLog.readerID) }
  });
  if (!employee) throw new Error(`Unknown readerID: ${timeLog.readerID}`);

  const schedule = await WorkSchedule.findOne({
    where: { scheduleTypeID: employee.scheduleTypeID }
  });
  const rule = await SalaryRule.findOne({
    where: { scheduleTypeID: employee.scheduleTypeID },
    order: [['valid_from', 'DESC']]
  });
  if (!schedule || !rule)
    throw new Error(`Missing schedule/rule for ${timeLog.readerID}`);

  const checkIn  = new Date(timeLog.check_in);
  const checkOut = new Date(timeLog.check_out);
  const segments = splitAtMidnight(checkIn, checkOut);

  let sessionCount = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];

    const segHours = parseFloat(
      (dayjs.utc(seg.checkOut).diff(dayjs.utc(seg.checkIn), 'millisecond') / 3_600_000).toFixed(4)
    );

    const nightHours            = calcNightHours(seg.checkIn, seg.checkOut, rule.night_start, rule.night_end);
    const { regular, overtime } = applyDailyGate(segHours, rule.daily_limit_hour);

    const sessionData = {
      time_logID:      timeLog.time_logID,
      employeeID:      employee.employeeID,
      scheduleID:      schedule.scheduleID,
      work_date:       seg.date,
      regular_hours:   regular,
      overtime_hours:  overtime,
      weekly_ot_hours: 0,
      night_hours:     nightHours,
      total_hours:     segHours,
      is_holiday:      false
    };

    if (existingSessions[i]) {
      // if previous log and new log have same amount of sessions, keeps the same sessionID
      await existingSessions[i].update(sessionData);
    } else {
      // If previous log had less sessions than new log, add extra sessions
      await WorkSession.create(sessionData);
    }

    sessionCount++;
  }

  // If previous log had more sessions than new log, remove extra sessions
  if (existingSessions.length > segments.length) {
    const extraSessions = existingSessions.slice(segments.length);
    for (const extra of extraSessions) {
      await extra.destroy();
    }
  }

  // it applies weekly gate for this employee after reprocessing
  const weekFrom = dayjs.utc(segments[0].date).startOf('isoWeek').format('YYYY-MM-DD');
  const weekTo   = dayjs.utc(segments[segments.length - 1].date).endOf('isoWeek').format('YYYY-MM-DD');
  await applyWeeklyGate([employee.employeeID], weekFrom, weekTo);

  return sessionCount;
} 
module.exports = { processImport, processSegments, excelSerialToDate, parseExcel, classifyRow, splitAtMidnight, timeToMs, calcNightHours, applyDailyGate, applyWeeklyGate };