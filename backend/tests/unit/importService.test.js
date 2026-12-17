jest.mock('../../models', () => ({
  TimeLog: { create: jest.fn(), findAll: jest.fn() },
  WorkSession: { findAll: jest.fn(), create: jest.fn() },
  Employee: { findByPk: jest.fn(), findOne: jest.fn() },
  WorkSchedule: { findOne: jest.fn() },
  SalaryRule: { findOne: jest.fn() },
  PublicHoliday: { findAll: jest.fn() }
}));

const XLSX = require('xlsx');
const { Op } = require('sequelize');
const { TimeLog, WorkSession, Employee, WorkSchedule, SalaryRule, PublicHoliday } = require('../../models');
const svc = require('../../services/importService');

// shared fixtures
// Rule used in all tests: 8 h per day, 40 h per week, night window 22:00-06:00
const RULE = {
  scheduleTypeID: 1, daily_limit_hour: '8.00', weekly_limit_hour: '40.00', night_start: '22:00:00', night_end: '06:00:00'
};

const at = (iso) => new Date(iso); // all timestamps are UTC
const hoursBetween = (a, b) => (b.getTime() - a.getTime()) / 3_600_000;
const sum = (list, key) => list.reduce((total, item) => total + Number(item[key]), 0);

// the diff of a failing run shows which label differs
function expectTable(rows) {
  expect(Object.fromEntries(rows.map(([label, actual]) => [label, actual])))
    .toEqual(Object.fromEntries(rows.map(([label, , expected]) => [label, expected])));
}

function workbookBuffer(rows) {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Sheet1');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

beforeEach(() => {
  jest.resetAllMocks();
  PublicHoliday.findAll.mockResolvedValue([]);  // no holidays unless a test adds one
});

// environment
it('runs in the Vilnius time zone, so local-time bugs would be visible', () => {
  // Vilnius is UTC+3 in summer. getTimezoneOffset() is negative east of UTC.
  expect(new Date('2026-07-01T12:00:00Z').getTimezoneOffset()).toBe(-180);
});

// reading the Excel file
describe('reading the Excel file', () => {
  it('Converts Excel serial numbers to UTC dates', () => {
    expectTable([
      ['date only', svc.excelSerialToDate(45292).toISOString(), '2024-01-01T00:00:00.000Z'],
      ['with time', svc.excelSerialToDate(45292.5).toISOString(), '2024-01-01T12:00:00.000Z'],
      ['empty', svc.excelSerialToDate(null), null],
      ['text', svc.excelSerialToDate('abc'), null]
    ]);
  });

  it('ParseExcel reads the columns and a group header row is classified as "header"', () => {
    const rows = svc.parseExcel(workbookBuffer([
      ['sk, 1 kov', null, null, null],  // group header row
      ['12', 45292 + 8 / 24, 45292 + 17 / 24, 9]  // 08:00 - 17:00, 9 h
    ]));

    expect(rows).toHaveLength(2);
    expect(svc.classifyRow(rows[0])).toBe('header');
    expect(svc.classifyRow(rows[1])).toBe('valid');
    expect(rows[1].total).toBe(9);
    // Excel serials are floating point numbers, so allow a tolerance of 1 second
    expect(Math.abs(rows[1].from - at('2024-01-01T08:00:00Z'))).toBeLessThan(1000);
    expect(Math.abs(rows[1].to - at('2024-01-01T17:00:00Z'))).toBeLessThan(1000);
  });
});

// classifyRow
describe('classifyRow', () => {
  const from = at('2026-03-02T08:00:00Z');
  const to = at('2026-03-02T17:00:00Z');

  it('Gives the right flag for each kind of row', () => {
    expectTable([
      ['Normal 9 h shift', svc.classifyRow({ from, to, total: 9 }), 'valid'],
      ['Exactly 24 h is still valid', svc.classifyRow({ from, to, total: 24 }), 'valid'],
      ['More than 24 h', svc.classifyRow({ from, to, total: 25 }), 'long_shift'],
      ['Zero total', svc.classifyRow({ from, to: from, total: 0 }), 'zero_duration'],
      ['No check-out', svc.classifyRow({ from, to: null, total: 5 }), 'missing_checkout'],
      ['No dates at all (group header)', svc.classifyRow({ from: null, to: null, total: null }), 'header']
    ]);
  });

  it('a row with a check-out but no check-in must not be valid', () => {
    expect(svc.classifyRow({ from: null, to, total: 8 })).not.toBe('valid');
  });
});

// splitAtMidnight
describe('splitAtMidnight', () => {
  it('U-07..U-11 splits at midnight, drops parts shorter than 1 minute, and works in UTC', () => {
    // each segment is summarized as "date hours"
    const summary = (checkIn, checkOut) =>
      svc.splitAtMidnight(at(checkIn), at(checkOut))
        .map((s) => `${s.date} ${hoursBetween(s.checkIn, s.checkOut)}h`);

    expectTable([
      ['Same-day shift', summary('2026-03-02T08:00:00Z', '2026-03-02T16:00:00Z'), ['2026-03-02 8h']],
      ['Night shift gives two segments', summary('2026-03-02T22:00:00Z', '2026-03-03T06:00:00Z'),
        ['2026-03-02 2h', '2026-03-03 6h']],
      ['Ends exactly at midnight', summary('2026-03-02T20:00:00Z', '2026-03-03T00:00:00Z'), ['2026-03-02 4h']],
      ['30 s after midnight is dropped', summary('2026-03-02T22:00:00Z', '2026-03-03T00:00:30Z'), ['2026-03-02 2h']],
      ['30 s before midnight is dropped', summary('2026-03-02T23:59:30Z', '2026-03-03T02:00:00Z'), ['2026-03-03 2h']],
      // 22:30 UTC is already the next day in Vilnius, but the system works in UTC
      ['Date is taken in UTC', summary('2026-03-02T22:30:00Z', '2026-03-02T23:30:00Z'), ['2026-03-02 1h']]
    ]);
  });
});

// calcNightHours
describe('calcNightHours (window 22:00-06:00)', () => {
  it('Counts only the hours inside the night window', () => {
    const night = (from, to, start = '22:00:00', end = '06:00:00') =>
      svc.calcNightHours(at(from), at(to), start, end);

    expectTable([
      ['Day shift', night('2026-03-02T08:00:00Z', '2026-03-02T16:00:00Z'), 0],
      ['20:00-23:00', night('2026-03-02T20:00:00Z', '2026-03-02T23:00:00Z'), 1],
      ['00:00-06:00', night('2026-03-03T00:00:00Z', '2026-03-03T06:00:00Z'), 6],
      ['05:00-07:00 (window end)', night('2026-03-03T05:00:00Z', '2026-03-03T07:00:00Z'), 1],
      ['22:00-24:00 (ends at midnight)', night('2026-03-02T22:00:00Z', '2026-03-03T00:00:00Z'), 2],
      ['uses the rule window (21:00-05:00)',
        night('2026-03-02T20:00:00Z', '2026-03-02T23:00:00Z', '21:00:00', '05:00:00'), 2],
      ['window inside one day (01:00-05:00)',
        night('2026-03-03T00:00:00Z', '2026-03-03T06:00:00Z', '01:00:00', '05:00:00'), 4]
    ]);
  });
});

// applyDailyGate
describe('applyDailyGate (limit 8 h)', () => {
  it('Splits a day into regular and overtime hours', () => {
    expectTable([
      ['Exactly 8 h', svc.applyDailyGate(8, 8), { regular: 8, overtime: 0 }],
      ['10 h', svc.applyDailyGate(10, 8), { regular: 8, overtime: 2 }],
      ['Fractions of an hour', svc.applyDailyGate(8.5, 8), { regular: 8, overtime: 0.5 }]
    ]);
  });

  it('A 10 h night shift split at midnight has no overtime and 8 night hours', () => {
    const segments = svc.splitAtMidnight(at('2026-03-02T20:00:00Z'), at('2026-03-03T06:00:00Z'));
    const parts = segments.map((s) => ({
      ...svc.applyDailyGate(hoursBetween(s.checkIn, s.checkOut), 8),
      night: svc.calcNightHours(s.checkIn, s.checkOut, '22:00:00', '06:00:00')
    }));

    expect(sum(parts, 'regular')).toBe(10);
    expect(sum(parts, 'overtime')).toBe(0);
    expect(sum(parts, 'night')).toBe(8);   // 2 h before midnight + 6 h after
  });
});

// applyWeeklyGate
describe('applyWeeklyGate (limit 40 h, week Monday-Sunday)', () => {
  function session(date, regular) {
    return {
      work_date: date,
      regular_hours: String(regular),
      weekly_ot_hours: '0',
      update: jest.fn(async function (values) { Object.assign(this, values); })
    };
  }

  async function runGate(sessions) {
    Employee.findByPk.mockResolvedValue({ employeeID: 1, scheduleTypeID: 1 });
    SalaryRule.findOne.mockResolvedValue(RULE);
    WorkSession.findAll.mockResolvedValue(sessions);
    await svc.applyWeeklyGate([1], '2026-03-02', '2026-03-15');
  }

  const week = (hoursPerDay) => hoursPerDay.map((h, i) => session(`2026-03-0${2 + i}`, h)); // Mon, Tue, ...

  it('The first 40 h stay regular, the sixth day becomes weekly overtime', async () => {
    const sessions = week([8, 8, 8, 8, 8, 8]);  // Mon-Sat will be 48 hour
    await runGate(sessions);

    expect(sessions.slice(0, 5).map((s) => Number(s.regular_hours))).toEqual([8, 8, 8, 8, 8]);
    expect(Number(sessions[5].regular_hours)).toBe(0); // the latest session is reclassified
    expect(Number(sessions[5].weekly_ot_hours)).toBe(8);
    expect(sum(sessions, 'regular_hours')).toBe(40);
  });

  it('a session that crosses the limit is split between regular and weekly overtime', async () => {
    const sessions = week([8, 8, 8, 8, 6, 8]); // 38 h after Friday, Saturday adds 8 h
    await runGate(sessions);

    expect(Number(sessions[5].regular_hours)).toBe(2);
    expect(Number(sessions[5].weekly_ot_hours)).toBe(6);
  });

  it('Sunday and the following Monday belong to different weeks', async () => {
    const sessions = [
      session('2026-03-02', 8), session('2026-03-03', 8), session('2026-03-04', 8),
      session('2026-03-05', 8), session('2026-03-06', 8),
      session('2026-03-08', 8), // Sunday: 6th day of week 1
      session('2026-03-09', 8)  // Monday: first day of week 2
    ];
    await runGate(sessions);

    expect(Number(sessions[5].weekly_ot_hours)).toBe(8); // Sunday is overtime
    expect(Number(sessions[6].weekly_ot_hours)).toBe(0); // Monday starts a new week
    expect(Number(sessions[6].regular_hours)).toBe(8);
  });

  it('Running the gate twice gives the same result', async () => {
    const sessions = week([8, 8, 8, 8, 8, 8]);
    await runGate(sessions);
    await runGate(sessions);

    expect(sum(sessions, 'regular_hours')).toBe(40);
    expect(sum(sessions, 'weekly_ot_hours')).toBe(8);
  });

  it('skips an employee that does not exist or has no salary rule', async () => {
    Employee.findByPk.mockResolvedValue(null);
    await svc.applyWeeklyGate([99], '2026-03-02', '2026-03-08');

    Employee.findByPk.mockResolvedValue({ employeeID: 1, scheduleTypeID: 1 });
    SalaryRule.findOne.mockResolvedValue(null);
    await svc.applyWeeklyGate([1], '2026-03-02', '2026-03-08');

    expect(WorkSession.findAll).not.toHaveBeenCalled();
  });
});

// processSegments incase of re-processing after an edit
describe('processSegments', () => {
  const timeLog = {
    time_logID: 10,
    readerID: '5',
    check_in: '2026-03-02T22:00:00.000Z', 
    check_out: '2026-03-03T06:00:00.000Z'
  };

  function arrange() {
    Employee.findOne.mockResolvedValue({ employeeID: 1, scheduleTypeID: 1 });
    Employee.findByPk.mockResolvedValue({ employeeID: 1, scheduleTypeID: 1 });
    WorkSchedule.findOne.mockResolvedValue({ scheduleID: 1 });
    SalaryRule.findOne.mockResolvedValue(RULE);
    WorkSession.findAll.mockResolvedValue([]);
    WorkSession.create.mockResolvedValue({});
  }

  const existing = () => ({ update: jest.fn().mockResolvedValue(), destroy: jest.fn().mockResolvedValue() });

  it('Creates two sessions for a night shift, with correct hours and night hours', async () => {
    arrange();
    const count = await svc.processSegments(timeLog, []);

    expect(count).toBe(2);
    const [first, second] = WorkSession.create.mock.calls.map((call) => call[0]);
    expect(first).toMatchObject({ work_date: '2026-03-02', total_hours: 2, night_hours: 2 });
    expect(second).toMatchObject({ work_date: '2026-03-03', total_hours: 6, night_hours: 6 });
  });

  it('Marks only the sessions that fall on a public holiday', async () => {
    arrange();
    // the shift runs from 2026-03-02 22:00 into 2026-03-03; only the 3rd is a holiday
    PublicHoliday.findAll.mockResolvedValue([{ holiday_date: '2026-03-03' }]);

    await svc.processSegments(timeLog, []);

    const [first, second] = WorkSession.create.mock.calls.map((call) => call[0]);
    expect(first.is_holiday).toBe(false);
    expect(second.is_holiday).toBe(true);
  });

  it('keeps the session IDs when the segment count is the same, and adds or deletes only the difference', async () => {
    const sameDay = { ...timeLog, check_in: '2026-03-02T08:00:00.000Z', check_out: '2026-03-02T16:00:00.000Z' };

    // same count: both rows updated in place, nothing created
    arrange();
    let rows = [existing(), existing()];
    await svc.processSegments(timeLog, rows);
    expect(rows.map((r) => r.update.mock.calls.length)).toEqual([1, 1]);
    expect(WorkSession.create).not.toHaveBeenCalled();

    // fewer segments: the extra row is deleted
    jest.clearAllMocks(); arrange();
    rows = [existing(), existing()];
    await svc.processSegments(sameDay, rows);
    expect(rows[0].update).toHaveBeenCalledTimes(1);
    expect(rows[1].destroy).toHaveBeenCalledTimes(1);

    // more segments: one extra row is created
    jest.clearAllMocks(); arrange();
    rows = [existing()];
    await svc.processSegments(timeLog, rows);
    expect(rows[0].update).toHaveBeenCalledTimes(1);
    expect(WorkSession.create).toHaveBeenCalledTimes(1);
  });

  it('Applies the weekly gate to the whole week, not to a single day', async () => {
    arrange();
    await svc.processSegments(timeLog, []);  // Monday 2026-03-02

    const range = WorkSession.findAll.mock.calls[0][0].where.work_date[Op.between];
    expect(range).toEqual(['2026-03-02', '2026-03-08']);  // Monday to Sunday
  });
});

// processImport
describe('processImport', () => {
  it('Skips header rows, stores flagged rows without sessions, and reports unknown readers', async () => {
    TimeLog.findAll.mockResolvedValue([]); // nothing stored yet
    TimeLog.create.mockResolvedValue({ time_logID: 1 });
    Employee.findOne.mockResolvedValue(null); // nobody matches the reader id

    const result = await svc.processImport(workbookBuffer([
      ['sk, 1 kov', null, null, null],  // header row -> ignored
      ['99', 45292 + 8 / 24, 45292 + 16 / 24, 8], // valid row, unknown reader
      ['99', 45292 + 18 / 24, 45292 + 18 / 24, 0] // zero duration row, later that day
    ]));

    expect(TimeLog.create).toHaveBeenCalledTimes(2); // header row is not stored
    expect(result).toMatchObject({ imported: 2, skipped: 1, sessions: 0, errors: ['Unknown readerID: 99'] });
    expect(result.weeklyGateApplied).toBeUndefined();
  });

  it('Rejects duplicates and overlaps, against the database and inside the same file', async () => {
    // already stored for reader 99: 08:00-16:00 on 2024-01-01 (Excel serial 45292 = 2024-01-01)
    TimeLog.findAll.mockResolvedValue([{
      readerID: '99',
      check_in: at('2024-01-01T08:00:00Z'),
      check_out: at('2024-01-01T16:00:00Z')
    }]);
    TimeLog.create.mockResolvedValue({ time_logID: 1 });
    Employee.findOne.mockResolvedValue(null);

    const result = await svc.processImport(workbookBuffer([
      ['99', 45292 + 8 / 24, 45292 + 16 / 24, 8], // same as stored -> duplicate
      ['99', 45292 + 11 / 24, 45292 + 14 / 24, 3], // inside the stored shift -> overlap
      ['99', 45292 + 17 / 24, 45292 + 20 / 24, 3], // free time -> saved
      ['99', 45292 + 17 / 24, 45292 + 20 / 24, 3], // same row again in the file -> duplicate
      ['99', null, 45292 + 21 / 24, 0] // no check-in -> rejected
    ]));

    expect(TimeLog.create).toHaveBeenCalledTimes(1);
    expect(result.imported).toBe(1);
    expect(result.duplicates).toBe(2);
    expect(result.overlaps).toBe(1);
    expect(result.rejected.map(r => r.reason)).toEqual(['duplicate', 'overlap', 'duplicate', 'missing_check_in']);
  });

  it('Treats a unique-index error as a duplicate and keeps importing', async () => {
    TimeLog.findAll.mockResolvedValue([]);
    TimeLog.create.mockRejectedValueOnce(Object.assign(new Error('dup'), { name: 'SequelizeUniqueConstraintError' }));
    TimeLog.create.mockResolvedValue({ time_logID: 2 });
    Employee.findOne.mockResolvedValue(null);

    const result = await svc.processImport(workbookBuffer([
      ['99', 45292 + 8 / 24, 45292 + 16 / 24, 8],
      ['99', 45292 + 18 / 24, 45292 + 20 / 24, 2]
    ]));

    expect(result.duplicates).toBe(1);
    expect(result.imported).toBe(1);
  });
});

// duplicate / overlap rule
describe('findConflict', () => {
  const log = (inIso, outIso) => ({ start: at(inIso).getTime(), end: outIso ? at(outIso).getTime() : null });
  const stored = [log('2024-01-01T08:00:00Z', '2024-01-01T16:00:00Z'), log('2024-01-02T08:00:00Z', null)];
  const check = (inIso, outIso) => svc.findConflict(stored, at(inIso), outIso ? at(outIso) : null);

  it('Classifies a new log against stored logs', () => {
    expectTable([
      ['identical', check('2024-01-01T08:00:00Z', '2024-01-01T16:00:00Z'), 'duplicate'],
      ['inside stored shift', check('2024-01-01T11:00:00Z', '2024-01-01T14:00:00Z'), 'overlap'],
      ['contains stored shift', check('2024-01-01T07:00:00Z', '2024-01-01T17:00:00Z'), 'overlap'],
      ['partial overlap', check('2024-01-01T15:00:00Z', '2024-01-01T20:00:00Z'), 'overlap'],
      ['same check-in, other end', check('2024-01-01T08:00:00Z', '2024-01-01T12:00:00Z'), 'overlap'],
      ['touching end (no overlap)', check('2024-01-01T16:00:00Z', '2024-01-01T20:00:00Z'), null],
      ['split shift, same day', check('2024-01-01T17:00:00Z', '2024-01-01T20:00:00Z'), null],
      ['open log, same check-in', check('2024-01-02T08:00:00Z', null),                   'duplicate'],
      ['closes an open log', check('2024-01-02T08:00:00Z', '2024-01-02T16:00:00Z'), 'overlap'],
      ['rounding to the minute', svc.findConflict(stored, new Date(at('2024-01-01T08:00:00Z').getTime() + 400),
                                      new Date(at('2024-01-01T16:00:00Z').getTime() - 300)), 'duplicate']
    ]);
  });
});
