import { useState } from 'react';
import { Calendar as AntCalendar, Select, Button, Modal, Form, Input, DatePicker,
         Table, Tag, Space, Popconfirm, message, } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined, SyncOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayLabel = (n) => weekdays[(n - 1) % 7] || n;

// start_day and end_day are weekdays (1 = Monday ... 7 = Sunday)
function isWorkingDay(date, schedule) {
  if (!schedule) return true;
  const day = date.day() === 0 ? 7 : date.day();
  const { start_day: start, end_day: end } = schedule;
  return start <= end ? day >= start && day <= end : day >= start || day <= end;
}

export default function Calendar() {
  const { isAdmin } = useAuth(); 
  const queryClient = useQueryClient();
  const [year, setYear] = useState(dayjs().year());
  const [scheduleID, setScheduleID] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [form] = Form.useForm();

  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays', year],
    queryFn: () => api.get('/holidays', { params: { year } }).then(r => r.data)
  });
  const { data: schedules = [] } = useQuery({
    queryKey: ['work-schedules'],
    queryFn: () => api.get('/work-schedules').then(r => r.data)
  });

  const schedule = schedules.find(s => s.scheduleID === scheduleID) || null;
  const activeHolidays = holidays.filter(h => !h.excluded);
  const holidayByDate = Object.fromEntries(activeHolidays.map(h => [h.holiday_date, h]));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['holidays'] });
  const onError = (err) => message.error(err.response?.data?.error || 'Error');

  const sync = useMutation({
    mutationFn: () => api.post('/holidays/sync', { year }).then(r => r.data),
    onSuccess: (result) => {
      refresh();
      message.success(result.added > 0
        ? `${result.added} holiday(s) added for ${result.year}`
        : `No new holidays for ${result.year}`);
    },
    onError
  });

  const add = useMutation({
    mutationFn: (values) => api.post('/holidays', {
      holiday_date: values.date.format('YYYY-MM-DD'),
      name: values.name
    }),
    onSuccess: () => { refresh(); message.success('Holiday added'); setAddOpen(false); form.resetFields(); },
    onError
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/holidays/${id}`),
    onSuccess: () => { refresh(); message.success('Holiday removed'); },
    onError
  });

  const restore = useMutation({
    mutationFn: (id) => api.put(`/holidays/${id}/restore`),
    onSuccess: () => { refresh(); message.success('Holiday restored'); },
    onError
  });

  const cellRender = (current, info) => {
    if (info.type !== 'date') return info.originNode;
    const holiday = holidayByDate[current.format('YYYY-MM-DD')];
    const off = !isWorkingDay(current, schedule);
    return (
      <div style={{ minHeight: 48, padding: 2, borderRadius: 4, background: off ? '#f5f5f5' : undefined }}>
        {holiday && <div style={{ color: '#cf1322', fontSize: 12, lineHeight: 1.3 }}>{holiday.name}</div>}
        {off && !holiday && <div style={{ color: '#bbb', fontSize: 11 }}>Day Off</div>}
      </div>
    );
  };

  const columns = [
    { title: 'Date', dataIndex: 'holiday_date', width: 130 },
    { title: 'Name', dataIndex: 'name' },
    { title: 'Source', dataIndex: 'source', width: 100,
      render: v => <Tag color={v === 'manual' ? 'blue' : 'default'}>{v}</Tag> },
    { title: 'Status', dataIndex: 'excluded', width: 110,
      render: v => v ? <Tag color="red">removed</Tag> : <Tag color="green">active</Tag> },
    ...(isAdmin ? [{
      title: 'Actions', width: 120,
      render: (_, row) => row.excluded
        ? <Button size="small" onClick={() => restore.mutate(row.holidayID)}>Restore</Button>
        : <Popconfirm title="Remove this holiday?" onConfirm={() => remove.mutate(row.holidayID)}>
            <Button size="small" danger>Remove</Button>
          </Popconfirm>
    }] : [])
  ];

  return (
    <>
      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          allowClear
          placeholder="Show a work schedule"
          style={{ width: 280, maxWidth: '100%' }}
          value={scheduleID}
          onChange={setScheduleID}
          options={schedules.map(s => ({
            value: s.scheduleID,
            label: `${s.name}${s.ScheduleType ? ` (${s.ScheduleType.name})` : ''}`
          }))}
        />
        {schedule && (
          <Tag color="geekblue">
            {dayLabel(schedule.start_day)}-{dayLabel(schedule.end_day)}
            {schedule.shift ? `, ${schedule.shift}` : ''}
            {`, ${schedule.working_days_perWeek} days/week`}
          </Tag>
        )}
        {isAdmin && (
          <>
            <Button icon={<SyncOutlined />} loading={sync.isPending} onClick={() => sync.mutate()}>
              Load {year} public holidays
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setAddOpen(true)}>
              Add holiday
            </Button>
          </>
        )}
      </Space>

      <AntCalendar
        cellRender={cellRender}
        onPanelChange={(date) => setYear(date.year())}
      />

      <h3 style={{ marginTop: 24 }}>Holidays in {year}</h3>
      <Table
        size="small"
        rowKey="holidayID"
        columns={columns}
        dataSource={holidays}
        pagination={false}
        scroll={{ x: 520 }}
        locale={{ emptyText: isAdmin
          ? `No holidays stored for ${year}. Use "Load ${year} public holidays".`
          : `No holidays stored for ${year}.` }}
      />

      <Modal
        title="Add holiday"
        open={addOpen}
        onOk={() => form.submit()}
        onCancel={() => { setAddOpen(false); form.resetFields(); }}
        confirmLoading={add.isPending}
      >
        <Form form={form} layout="vertical" onFinish={add.mutate}>
          <Form.Item name="date" label="Date" rules={[{ required: true, message: 'Select a date' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="name" label="Name"
            rules={[{ required: true, message: 'Enter a name' }, { max: 150 }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
