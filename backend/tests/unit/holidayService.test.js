jest.mock('../../models', () => ({
  PublicHoliday: { findAll: jest.fn(), create: jest.fn() },
  WorkSession: { update: jest.fn() }
}));

const { PublicHoliday, WorkSession } = require('../../models');
const svc = require('../../services/holidayService');

const entry = (overrides = {}) => ({
  type: 'Public', nationwide: true, temporalScope: 'FullDay',
  startDate: '2026-04-05', endDate: '2026-04-05',
  name: [{ language: 'EN', text: 'Easter Sunday' }],
  ...overrides
});

function mockApi(list, ok = true, status = 200) {
  global.fetch = jest.fn().mockResolvedValue({ ok, status, json: async () => list });
}

beforeEach(() => {
  jest.resetAllMocks();
  WorkSession.update.mockResolvedValue([0]);
});

describe('parseHolidays', () => {
  it('Keeps national full-day public holidays and expands multi-day entries', () => {
    const parsed = svc.parseHolidays([
      entry(),
      entry({ startDate: '2026-12-24', endDate: '2026-12-26', name: [{ language: 'EN', text: 'Christmas' }] }),
      entry({ type: 'Bank', startDate: '2026-01-02', endDate: '2026-01-02' }),          // not public
      entry({ nationwide: false, startDate: '2026-01-03', endDate: '2026-01-03' }),     // regional
      entry({ temporalScope: 'HalfDay', startDate: '2026-01-04', endDate: '2026-01-04' }) // not a full day
    ]);

    expect(parsed).toEqual([
      { date: '2026-04-05', name: 'Easter Sunday' },
      { date: '2026-12-24', name: 'Christmas' },
      { date: '2026-12-25', name: 'Christmas' },
      { date: '2026-12-26', name: 'Christmas' }
    ]);
  });

  it('ignores bad input without throwing', () => {
    expect(svc.parseHolidays(null)).toEqual([]);
    expect(svc.parseHolidays([entry({ startDate: 'not a date' })])).toEqual([]);
  });
});

describe('syncYear', () => {
  it('Adds only the days that are not stored yet, and flags their sessions', async () => {
    mockApi([entry(), entry({ startDate: '2026-05-01', endDate: '2026-05-01', name: [{ language: 'EN', text: 'Labour Day' }] })]);
    // 2026-04-05 is already stored (for example removed by an admin)
    PublicHoliday.findAll.mockResolvedValue([{ holiday_date: '2026-04-05' }]);
    PublicHoliday.create.mockResolvedValue({});

    const result = await svc.syncYear(2026);

    expect(result).toEqual({ year: 2026, found: 2, added: 1, updated: 0 });
    expect(PublicHoliday.create).toHaveBeenCalledTimes(1);
    expect(PublicHoliday.create).toHaveBeenCalledWith(
      { holiday_date: '2026-05-01', name: 'Labour Day', source: 'api', excluded: false });
    expect(WorkSession.update).toHaveBeenCalledWith({ isHoliday: true }, { where: { work_date: '2026-05-01' } });
  });

  it('Reports an error when the holiday service fails and stores nothing', async () => {
    mockApi([], false, 503);

    await expect(svc.syncYear(2026)).rejects.toThrow('status 503');
    expect(PublicHoliday.create).not.toHaveBeenCalled();
  });
});