jest.mock('../../models', () => ({
  WorkSession: { findAll: jest.fn() },
  Employee: { findByPk: jest.fn() },
  SalaryRule: { findOne: jest.fn() },
  ScheduleType: {}
}));

const { Op } = require('sequelize');
const { WorkSession, Employee, SalaryRule } = require('../../models');
const { calculatePayroll } = require('../../services/payrollService');

//fixtures
const employee = (overrides = {}) => ({
  employeeID: 1,
  name: 'Jonas',
  surname: 'Jonaitis',
  readerID: '5',
  scheduleTypeID: 1,
  pay_rate: '10.00',
  overtime_rate: null,         
  baseSalary: '1500.00',
  ...overrides
});

const RULE = { overtime_mult: '1.50', night_mult: '1.50' };

// decimal columns come back from Sequelize as strings, so the fixtures use strings too
const session = (overrides = {}) => ({
  regular_hours: '0', overtime_hours: '0', weekly_ot_hours: '0', night_hours: '0', ...overrides
});

function arrange({ emp = employee(), rule = RULE, sessions = [] } = {}) {
  Employee.findByPk.mockResolvedValue(emp);
  SalaryRule.findOne.mockResolvedValue(rule);
  WorkSession.findAll.mockResolvedValue(sessions);
}

const payroll = () => calculatePayroll(1, '2026-03-01', '2026-03-31');

beforeEach(() => {
  jest.resetAllMocks();
});

// pay components
describe('calculatePayroll: pay', () => {
  it('160 regular hours at 10 EUR/h give 1600.00', async () => {
    arrange({ sessions: Array.from({ length: 20 }, () => session({ regular_hours: '8' })) });
    const result = await payroll();

    expect(result.hours.regular).toBe(160);
    expect(result.pay.regularPay).toBe(1600);
    expect(result.pay.grossPay).toBe(1600);
    expect(result.sessionCount).toBe(20);
  });

  it('overtime is paid with the flat overtime_rate of the employee', async () => {
    arrange({ emp: employee({ overtime_rate: '18.00' }), sessions: [session({ overtime_hours: '5' })] });
    const result = await payroll();

    expect(result.rates.overtimeRate).toBe(18);
    expect(result.pay.overtimePay).toBe(90); 
  });

  it('without overtime_rate, overtime uses pay rate x rule multiplier', async () => {
    arrange({ sessions: [session({ overtime_hours: '5' })] });
    const result = await payroll();

    expect(result.rates.overtimeRate).toBe(15);     
    expect(result.pay.overtimePay).toBe(75);     
  });

  it('weekly overtime is paid at the same rate as daily overtime', async () => {
    arrange({ sessions: [session({ overtime_hours: '2', weekly_ot_hours: '4' })] });
    const result = await payroll();

    expect(result.hours.overtime).toBe(2);
    expect(result.hours.weeklyOT).toBe(4);
    expect(result.pay.overtimePay).toBe(90);   // (2 + 4) h x 15
  });

  it('night hours add only the supplement on top of the base pay', async () => {
    // 8 regular hours, all of them at night: base 80.00 + supplement 8 x 10 x 0.5 = 40.00
    arrange({ sessions: [session({ regular_hours: '8', night_hours: '8' })] });
    const result = await payroll();

    expect(result.pay.regularPay).toBe(80);
    expect(result.pay.nightSupplement).toBe(40);
    expect(result.pay.grossPay).toBe(120);
  });

  it('adds all parts into the gross pay', async () => {
    arrange({
      sessions: [session({ regular_hours: '8', overtime_hours: '2', weekly_ot_hours: '1', night_hours: '4' })]
    });
    const result = await payroll();

    // regular 80 + overtime 3 x 15 = 45 + night 4 x 10 x 0.5 = 20
    expect(result.pay.grossPay).toBe(145);
  });

  it('reports the total hours as regular + overtime + weekly overtime (night is not added)', async () => {
    arrange({ sessions: [session({ regular_hours: '8', overtime_hours: '2', weekly_ot_hours: '1', night_hours: '4' })] });
    const result = await payroll();

    expect(result.hours.total).toBe(11);
    expect(result.hours.night).toBe(4);
  });

  it('rounds money to 2 decimals', async () => {
    arrange({ sessions: [session({ regular_hours: '0.3333' })] });
    const result = await payroll();

    expect(result.pay.regularPay).toBe(3.33);         // 0.3333 x 10 = 3.333
  });
});

// edge cases and errors
describe('calculatePayroll: edge cases', () => {
  it('an employee without sessions gets zero hours and zero pay', async () => {
    arrange({ sessions: [] });
    const result = await payroll();

    expect(result.sessionCount).toBe(0);
    expect(result.hours).toEqual({ regular: 0, overtime: 0, weeklyOT: 0, night: 0, holiday: 0, total: 0 });
    expect(result.pay.grossPay).toBe(0);
  });

  it('returns the employee name, reader id and the period', async () => {
    arrange();
    const result = await payroll();

    expect(result.employee).toEqual({ employeeID: 1, name: 'Jonas Jonaitis', readerID: '5' });
    expect(result.period).toEqual({ from: '2026-03-01', to: '2026-03-31' });
  });

  it('reads only the sessions of this employee inside the period', async () => {
    arrange();
    await payroll();

    const where = WorkSession.findAll.mock.calls[0][0].where;
    expect(where.employeeID).toBe(1);
    expect(where.work_date[Op.between]).toEqual(['2026-03-01', '2026-03-31']);
  });

  it('throws when the employee does not exist', async () => {
    Employee.findByPk.mockResolvedValue(null);
    await expect(payroll()).rejects.toThrow('Employee not found');
  });

  it('throws when the employee has no schedule type', async () => {
    Employee.findByPk.mockResolvedValue(employee({ scheduleTypeID: null }));
    await expect(payroll()).rejects.toThrow('has no scheduleTypeID');
  });

  it('throws when there is no salary rule for the schedule type', async () => {
    Employee.findByPk.mockResolvedValue(employee());
    SalaryRule.findOne.mockResolvedValue(null);
    await expect(payroll()).rejects.toThrow('No salary rule found');
  });
});

// holiday supplement
describe('calculatePayroll: public holidays', () => {
  const HOLIDAY_RULE = { ...RULE, holiday_mult: '2.00' };

  it('Holiday hours get the supplement on top of the base pay', async () => {
    // 8 holiday hours: base 80.00 + supplement 8 x 10 x (2 - 1) = 80.00
    arrange({ rule: HOLIDAY_RULE, sessions: [session({ regular_hours: '8', is_holiday: true })] });
    const result = await payroll();

    expect(result.hours.holiday).toBe(8);
    expect(result.pay.regularPay).toBe(80);
    expect(result.pay.holidaySupplement).toBe(80);
    expect(result.pay.grossPay).toBe(160);
  });
  it('Stacks with overtime and night: all hours of a holiday session count', async () => {
    // regular 8 h, overtime 2 h, weekly overtime 1 h, 4 night hours, all on a holiday
    arrange({
      emp: employee({ overtime_rate: '15.00' }),
      rule: HOLIDAY_RULE,
      sessions: [session({ regular_hours: '8', overtime_hours: '2', weekly_ot_hours: '1', night_hours: '4', is_holiday: true })]
    });
    const result = await payroll();

    // regular 80 + overtime 3 x 15 = 45 + night 4 x 10 x 0.5 = 20 + holiday 11 x 10 x 1 = 110
    expect(result.hours.holiday).toBe(11);
    expect(result.pay.holidaySupplement).toBe(110);
    expect(result.pay.grossPay).toBe(255);
  });
  it('Sessions on normal days are not changed, and a rule without holiday_mult adds nothing', async () => {
    const mixed = [session({ regular_hours: '8', is_holiday: true }), session({ regular_hours: '8', is_holiday: false })];

    arrange({ rule: HOLIDAY_RULE, sessions: mixed });
    const withRule = await payroll();
    expect(withRule.hours.holiday).toBe(8);               
    expect(withRule.pay.grossPay).toBe(240);              

    arrange({ rule: RULE, sessions: mixed });  
    const withoutRule = await payroll();
    expect(withoutRule.pay.holidaySupplement).toBe(0);
    expect(withoutRule.pay.grossPay).toBe(160);
  });
});