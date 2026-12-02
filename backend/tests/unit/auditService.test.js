jest.mock('../../models', () => ({
  AuditLog: { create: jest.fn() }
}));

const { AuditLog } = require('../../models');
const { changedAuditValues, writeAuditLog } = require('../../services/auditService');

beforeEach(() => {
  jest.resetAllMocks();
});

// changedAuditValues
describe('changedAuditValues', () => {
  it('returns only the fields that changed, with old and new values', () => {
    const result = changedAuditValues({ readerID: '5', raw_hours: 8, flag: 'valid' }, { readerID: '5', raw_hours: 9, flag: 'valid' });
    expect(result).toEqual({ previousValue: { raw_hours: 8 }, newValue: { raw_hours: 9 } });
  });

  it('returns empty objects when nothing changed', () => {
    const result = changedAuditValues({ a: 1, b: 'x' }, { a: 1, b: 'x' });
    expect(result).toEqual({ previousValue: {}, newValue: {} });
  });

  it('treats 8 and "8" as different values (strict comparison)', () => {
    const result = changedAuditValues({ hours: 8 }, { hours: '8' });
    expect(result).toEqual({ previousValue: { hours: 8 }, newValue: { hours: '8' } });
  });

  it('compares dates by value, not by object reference', () => {
    const same = changedAuditValues({ check_in: new Date('2026-03-02T08:00:00Z') }, { check_in: new Date('2026-03-02T08:00:00Z') });
    const different = changedAuditValues({ check_in: new Date('2026-03-02T08:00:00Z') }, { check_in: new Date('2026-03-02T09:00:00Z') });

    expect(same.newValue).toEqual({});
    expect(Object.keys(different.newValue)).toEqual(['check_in']);
  });

  it('a field that exists only in the new value appears only in newValue', () => {
    const result = changedAuditValues({}, { note: 'added' });
    expect(result).toEqual({ previousValue: {}, newValue: { note: 'added' } });
  });

  it('a field that exists only in the previous value appears only in previousValue', () => {
    const result = changedAuditValues({ note: 'removed' }, {});
    expect(result).toEqual({ previousValue: { note: 'removed' }, newValue: {} });
  });

  it('compares nested objects deeply', () => {
    const same = changedAuditValues({ config: { columns: ['a', 'b'] } }, { config: { columns: ['a', 'b'] } });
    const different = changedAuditValues({ config: { columns: ['a', 'b'] } }, { config: { columns: ['a'] } });

    expect(same.newValue).toEqual({});
    expect(different.newValue).toEqual({ config: { columns: ['a'] } });
  });
});

// writeAuditLog
describe('writeAuditLog', () => {
  it('stores the user from the request and converts the record id to text', async () => {
    AuditLog.create.mockResolvedValue({});
    await writeAuditLog({
      req: { user: { userID: 3, username: 'admin' } },
      action: 'UPDATE',
      tableName: 'time_logs',
      recordID: 42,
      previousValue: { raw_hours: 8 },
      newValue: { raw_hours: 9 }
    });

    expect(AuditLog.create).toHaveBeenCalledWith({
      userID: 3,
      username: 'admin',
      action: 'UPDATE',
      tableName: 'time_logs',
      recordID: '42',
      previousValue: { raw_hours: 8 },
      newValue: { raw_hours: 9 }
    });
  });

  it('uses "system" and a null user id when there is no logged-in user', async () => {
    AuditLog.create.mockResolvedValue({});
    await writeAuditLog({ req: {}, action: 'DELETE', tableName: 'time_logs', recordID: 7 });

    const saved = AuditLog.create.mock.calls[0][0];
    expect(saved.userID).toBeNull();
    expect(saved.username).toBe('system');
  });

  it('stores null when there is no previous or new value', async () => {
    AuditLog.create.mockResolvedValue({});
    await writeAuditLog({ req: {}, action: 'DELETE', tableName: 'time_logs', recordID: 7 });

    const saved = AuditLog.create.mock.calls[0][0];
    expect(saved.previousValue).toBeNull();
    expect(saved.newValue).toBeNull();
  });

  it('does not throw when the database write fails; it only logs the error', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    AuditLog.create.mockRejectedValue(new Error('db down'));

    await expect(
      writeAuditLog({ req: {}, action: 'UPDATE', tableName: 'time_logs', recordID: 1 })
    ).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalled();

    consoleError.mockRestore();
  });
});