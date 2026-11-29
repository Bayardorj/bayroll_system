import { useState } from 'react';
import { Table, Select, Input, Button, Space,
         DatePicker, Tag, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import api from '../api';

dayjs.extend(utc);

const { RangePicker } = DatePicker;
const { Text } = Typography;

const formatFieldLabel = (key) => key
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/_/g, ' ')
  .replace(/\b\w/g, letter => letter.toUpperCase());

const formatFieldValue = (value) => {
  if (value === null) return 'None';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

const renderAuditValue = (value) => {
  if (value == null) return <Text type="secondary">—</Text>;

  const entries = typeof value === 'object' && !Array.isArray(value)
    ? Object.entries(value)
    : [['Value', value]];

  if (entries.length === 0) return <Text type="secondary">—</Text>;

  return (
    <div style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
      {entries.map(([key, fieldValue]) => (
        <div key={key}>
          <Text strong>{formatFieldLabel(key)}:</Text>{' '}
          <Text>{formatFieldValue(fieldValue)}</Text>
        </div>
      ))}
    </div>
  );
};

const action_colors = {
  CREATE: 'green',
  UPDATE: 'blue',
  DELETE: 'red'
};

const table_options = [
  'schedule_types', 'salary_rules', 'work_schedule',
  'employees', 'time_logs', 'work_sessions', 'users', 'import_event'
].map(t => ({ value: t, label: t }));

export default function AuditLogs() {
  const [filters, setFilters] = useState({});

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['audit-logs', filters],
    queryFn:  () => {
      const params = new URLSearchParams();
      if (filters.tableName) params.append('tableName', filters.tableName);
      if (filters.action)    params.append('action',    filters.action);
      if (filters.username)  params.append('username',  filters.username);
      if (filters.dates) {
        params.append('from', filters.dates[0].toISOString());
        params.append('to',   filters.dates[1].toISOString());
      }
      return api.get(`/audit-logs?${params}`).then(r => r.data);
    }
  });

  const columns = [
    {
      title: 'When', dataIndex: 'changedAt', width: 160,
      render: v => dayjs.utc(v).format('YYYY-MM-DD HH:mm:ss')
    },
    { title: 'User', dataIndex: 'username', width: 120 },
    {
      title: 'Action', dataIndex: 'action', width: 90,
      render: v => <Tag color={action_colors[v]}>{v}</Tag>
    },
    { title: 'Table',     dataIndex: 'tableName', width: 130 },
    { title: 'Record ID', dataIndex: 'recordID',  width: 100 },
    {
      title: 'Previous Value', dataIndex: 'previousValue', width: 250,
      render: value => renderAuditValue(value)
    },
    {
      title: 'New Value', dataIndex: 'newValue', width: 250,
      render: value => renderAuditValue(value)
    }
  ];

  return (
    <>
      {/* Filters */}
      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          allowClear placeholder="All tables"
          style={{ width: 160 }}
          options={table_options}
          onChange={v => setFilters(f => ({ ...f, tableName: v }))}
        />
        <Select
          allowClear placeholder="All actions"
          style={{ width: 140 }}
          options={[
            { value: 'CREATE', label: 'Create' },
            { value: 'UPDATE', label: 'Update' },
            { value: 'DELETE', label: 'Delete' }
          ]}
          onChange={v => setFilters(f => ({ ...f, action: v }))}
        />
        <Input
          placeholder="Search by username"
          style={{ width: 180 }}
          onChange={e => setFilters(f => ({ ...f, username: e.target.value }))}
          allowClear
        />
        <RangePicker
          showTime
          onChange={dates => setFilters(f => ({
            ...f,
            dates: dates
              ? [dates[0].toDate(), dates[1].toDate()]
              : null
          }))}
        />
        <Button type="primary" onClick={() => refetch()}>
          Search
        </Button>
      </Space>

      <Table
        rowKey="logID"
        columns={columns}
        dataSource={data}
        loading={isLoading}
        pagination={{ pageSize: 20 }}
        scroll={{ x: 1200 }}
        size="small"
      />
    </>
  );
}