const { Op, Sequelize } = require('sequelize');
const dayjs = require('dayjs');
const utc   = require('dayjs/plugin/utc');
dayjs.extend(utc);
const { TimeLog, WorkSession, Employee, WorkSchedule } = require('../models');

const flag     = ['valid', 'zero_duration', 'missing_checkout', 'long_shift', 'flagged'];
// gte means greater than or equal, lte means less than or equal
const hours_filters = ['gte', 'lte', 'between'];
const hour_field_names = ['regular_hours', 'overtime_hours', 'weekly_ot_hours', 'night_hours', 'total_hours'];

const catalog = {
  time_logs: {
    label: 'Time Logs',
    model: TimeLog,
    include: [],
    primaryKey: 'time_logID',
    defaultColumns: ['time_logID', 'readerID', 'check_in', 'check_out','raw_hours', 'flag', 'imported_at'],
    defaultSort: { field: 'check_in', direction: 'DESC' },
    fields: {
      time_logID: { label: 'ID',        type: 'number',   sortable: true },
      readerID: { label: 'Reader ID', type: 'string',   sortable: true, ops: ['contains', 'eq'] },
      check_in: { label: 'Check In',  type: 'datetime', sortable: true, ops: ['between'] },
      check_out: { label: 'Check Out', type: 'datetime', sortable: true, ops: ['between'] },
      raw_hours: { label: 'Raw Hours', type: 'hours',    sortable: true, ops: hours_filters },
      flag: { label: 'Flag',      type: 'enum',     sortable: true, ops: ['in'], options: flag },
      imported_at: { label: 'Imported',  type: 'datetime', sortable: true, ops: ['between'] }
    },
    serialize: (row) => {
      const rowData = row.toJSON();
      rowData.raw_hours = rowData.raw_hours === null ? null : Number(rowData.raw_hours);
      return rowData;
    }
  },

  work_sessions: {
    label: 'Work Sessions',
    model: WorkSession,
    include: [Employee, WorkSchedule],
    primaryKey: 'sessionID',
    defaultColumns: ['sessionID', 'employee', 'work_date', 'regular_hours', 'overtime_hours', 'weekly_ot_hours', 'night_hours', 'total_hours', 'is_holiday'],
    defaultSort: { field: 'work_date', direction: 'DESC' },
    fields: {
      sessionID: { label: 'ID', type: 'number', sortable: true },
      employee: {
        label: 'Employee', type: 'employee', sortable: true,
        ops: ['in'], filterColumn: 'employeeID',
        sortExpr: dir => [[Employee, 'name', dir], [Employee, 'surname', dir]]
      },
      schedule: {
        label: 'Schedule', type: 'schedule', sortable: true,
        ops: ['in'], filterColumn: 'scheduleID',
        sortExpr: dir => [[WorkSchedule, 'name', dir]]
      },
      work_date:       { label: 'Date',       type: 'date',  sortable: true, ops: ['between'] },
      regular_hours:   { label: 'Regular',    type: 'hours', sortable: true, ops: hours_filters },
      overtime_hours:  { label: 'Overtime',   type: 'hours', sortable: true, ops: hours_filters },
      weekly_ot_hours: { label: 'Weekly OT',  type: 'hours', sortable: true, ops: hours_filters },
      night_hours:     { label: 'Night',      type: 'hours', sortable: true, ops: hours_filters },
      total_hours:     { label: 'Total',      type: 'hours', sortable: true, ops: hours_filters },
      // Predefined derived field (not a user formula): sortable, not filterable
      overtime_total: {
        label: 'Total Overtime', type: 'hours', sortable: true,
        sortExpr: dir => [[Sequelize.literal(
          '`WorkSession`.`overtime_hours` + `WorkSession`.`weekly_ot_hours`'), dir]]
      },
      is_holiday: { label: 'Holiday', type: 'boolean', sortable: true, ops: ['eq'] }
    },
    serialize: (row) => {
      const rowData = row.toJSON();
      hour_field_names.forEach(fieldName => { rowData[fieldName] = Number(rowData[fieldName]); });
      rowData.overtime_total = parseFloat((rowData.overtime_hours + rowData.weekly_ot_hours).toFixed(4));
      rowData.employee = rowData.Employee ? `${rowData.Employee.name} ${rowData.Employee.surname}` : null;
      rowData.schedule = rowData.WorkSchedule ? rowData.WorkSchedule.name : null;
      rowData.is_holiday = !!rowData.is_holiday;
      return rowData;
    }
  }
};

// Value parsing 
const isDateOnly = text => /^\d{4}-\d{2}-\d{2}$/.test(String(text));

function parseDateTime(value, isEnd) {
  const parsedDate = dayjs.utc(value);
  if (!parsedDate.isValid()) throw new Error(`Invalid date "${value}"`);
  if (isDateOnly(value)) return (isEnd ? parsedDate.endOf('day') : parsedDate.startOf('day')).toDate();
  return parsedDate.toDate();
}

function parseScalar(field, value, isEnd = false) {
  switch (field.type) {
    case 'number':
    case 'hours': {
      const number = Number(value);
      if (value === '' || value === null || Number.isNaN(number))
        throw new Error(`"${field.label}" needs a number`);
      return number;
    }
    case 'date':
      if (!isDateOnly(value)) throw new Error(`"${field.label}" needs a date (YYYY-MM-DD)`);
      return String(value);
    case 'datetime':
      return parseDateTime(value, isEnd);
    case 'boolean':
      return (value === true || value === 'true' || value === 1) ? 1 : 0;
    case 'employee':
    case 'schedule': {
      const id = parseInt(value, 10);
      if (Number.isNaN(id)) throw new Error(`"${field.label}" needs an ID`);
      return id;
    }
    default:
      return String(value);
  }
}

// it turns one filter {op, value} into a Sequelize condition
function parseFilter(field, key, filter) {
  if (!filter || typeof filter !== 'object')
    throw new Error(`Invalid filter on "${key}"`);
  const { op, value } = filter;
  if (!field.ops || !field.ops.includes(op))
    throw new Error(`Filter "${op}" is not allowed on "${field.label}"`);

  let condition;
  switch (op) {
    case 'eq':
      condition = parseScalar(field, value);
      break;
    case 'contains': {
      const searchText = String(value ?? '').trim();
      if (!searchText) throw new Error(`"${field.label}" needs a value`);
      condition = { [Op.like]: `%${searchText.replace(/[\\%_]/g, '\\$&')}%` };
      break;
    }
    case 'gte':
      condition = { [Op.gte]: parseScalar(field, value) };
      break;
    case 'lte':
      condition = { [Op.lte]: parseScalar(field, value, true) };
      break;
    case 'between': {
      if (!Array.isArray(value) || value.length !== 2)
        throw new Error(`"${field.label}" needs a from/to pair`);
      const [from, to] = value;
      const hasFrom = from !== null && from !== undefined && from !== '';
      const hasTo   = to   !== null && to   !== undefined && to   !== '';
      if (!hasFrom && !hasTo) throw new Error(`"${field.label}" needs at least one bound`);
      if (hasFrom && hasTo)
        condition = { [Op.between]: [parseScalar(field, from), parseScalar(field, to, true)] };
      else if (hasFrom) condition = { [Op.gte]: parseScalar(field, from) };
      else              condition = { [Op.lte]: parseScalar(field, to, true) };
      break;
    }
    case 'in': {
      if (!Array.isArray(value) || value.length === 0)
        throw new Error(`"${field.label}" needs at least one value`);
      if (field.options && value.some(v => !field.options.includes(v)))
        throw new Error(`"${field.label}" contains an invalid option`);
      condition = { [Op.in]: value.map(v => parseScalar(field, v)) };
      break;
    }
  }
  return { column: field.filterColumn || key, condition };
}

// Validate / clean a template config
// strict=true will throw on any problem. it is used when saving a template
// strict=false will drop bad parts and returns warnings 
function validateConfig(sourceKey, config = {}, { strict = false } = {}) {
  const def = catalog[sourceKey];
  if (!def) throw new Error(`Unknown data source "${sourceKey}"`);

  const warnings = [];
  const fail = (msg) => { if (strict) throw new Error(msg); warnings.push(msg); };
  const clean = { columns: [], filters: {}, sort: null };

  const requested = Array.isArray(config.columns) ? config.columns : [];
  if (strict && requested.length === 0) throw new Error('Select at least one column');
  for (const key of requested) {
    if (!def.fields[key]) { fail(`Column "${key}" no longer exists`); continue; }
    if (!clean.columns.includes(key)) clean.columns.push(key);
  }
  if (clean.columns.length === 0) clean.columns = [...def.defaultColumns];

  for (const [key, filter] of Object.entries(config.filters || {})) {
    const field = def.fields[key];
    if (!field) { fail(`Filter field "${key}" no longer exists`); continue; }
    try {
      parseFilter(field, key, filter);
      clean.filters[key] = filter;
    } catch (err) { fail(err.message); }
  }

  const requestedSort = config.sort;
  if (requestedSort && requestedSort.field) {
    const sortField   = def.fields[requestedSort.field];
    const dir = String(requestedSort.direction).toUpperCase();
    if (!sortField || !sortField.sortable)               fail(`Cannot sort by "${requestedSort.field}"`);
    else if (!['ASC', 'DESC'].includes(dir)) fail('Sort direction must be ASC or DESC');
    else clean.sort = { field: requestedSort.field, direction: dir };
  }
  if (!clean.sort) clean.sort = { ...def.defaultSort };

  return { config: clean, warnings };
}

// it runs a query (paginated, or all rows for export)
async function runQuery(sourceKey, config, { page = 1, pageSize = 20, all = false, maxRows = 50000 } = {}) {
  const def = catalog[sourceKey];
  const { config: clean, warnings } = validateConfig(sourceKey, config);

  const where = {};
  for (const [key, filter] of Object.entries(clean.filters)) {
    const { column, condition } = parseFilter(def.fields[key], key, filter);
    where[column] = condition;
  }

  const sortField = def.fields[clean.sort.field];
  const order = [
    ...(sortField.sortExpr
      ? sortField.sortExpr(clean.sort.direction)
      : [[clean.sort.field, clean.sort.direction]]),
    [def.primaryKey, 'ASC']          // stable pagination
  ];

  const options = { where, order, include: def.include };
  if (all) {
    options.limit = maxRows;
  } else {
    options.limit  = pageSize;
    options.offset = (page - 1) * pageSize;
  }

  const { rows, count } = await def.model.findAndCountAll(options);
  return { rows: rows.map(def.serialize), total: count, config: clean, warnings };
}

// Field metadata for the frontend (column chooser, filter bar)
function describe(sourceKey) {
  const def = catalog[sourceKey];
  return {
    source: sourceKey,
    label: def.label,
    defaultColumns: def.defaultColumns,
    defaultSort: def.defaultSort,
    fields: Object.entries(def.fields).map(([key, field]) => ({
      key, label: field.label, type: field.type, sortable: !!field.sortable,
      ops: field.ops || [], options: field.options || null
    }))
  };
}

module.exports = { catalog, validateConfig, runQuery, describe }; 