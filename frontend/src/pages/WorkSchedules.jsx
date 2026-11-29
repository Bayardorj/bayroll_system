import { useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber,
         Select, Popconfirm, message } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

const DAY_OPTIONS = [
  { value: 1, label: 'Monday' },    { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' }, { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },    { value: 6, label: 'Saturday' },
  { value: 7, label: 'Sunday' }
];

export default function WorkSchedules() {
  const { isAdmin } = useAuth();
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(null);
  const [form]                = Form.useForm();
  const queryClient           = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['work-schedules'],
    queryFn:  () => api.get('/work-schedules').then(r => r.data)
  });
  const { data: scheduleTypes } = useQuery({
    queryKey: ['schedule-types'],
    queryFn:  () => api.get('/schedule-types').then(r => r.data)
  });

  const save = useMutation({
    mutationFn: (values) => editing
      ? api.put(`/work-schedules/${editing.scheduleID}`, values)
      : api.post('/work-schedules', values),
    onSuccess: () => {
      queryClient.invalidateQueries(['work-schedules']);
      message.success('Saved'); setOpen(false);
      form.resetFields(); setEditing(null);
    },
    onError: (err) => message.error(err.response?.data?.error || 'Error')
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/work-schedules/${id}`),
    onSuccess:  () => queryClient.invalidateQueries(['work-schedules'])
  });

  const openCreate = () => { setEditing(null); form.resetFields(); setOpen(true); };
  const openEdit   = (row) => { setEditing(row); form.setFieldsValue(row); setOpen(true); };

  const columns = [
    { title: 'ID',            dataIndex: 'scheduleID',          width: 60 },
    { title: 'Name',          dataIndex: 'name' },
    { title: 'Schedule Type', render: (_, r) => r.ScheduleType?.name },
    { title: 'Shift',         dataIndex: 'shift',               width: 90 },
    { title: 'Start Day',     dataIndex: 'start_day',           width: 90,
      render: v => DAY_OPTIONS.find(d => d.value === v)?.label },
    { title: 'End Day',       dataIndex: 'end_day',             width: 90,
      render: v => DAY_OPTIONS.find(d => d.value === v)?.label },
    { title: 'Daily Hours',   dataIndex: 'daily_hour',          width: 100 },
    { title: 'Days/Week',     dataIndex: 'working_days_perWeek',width: 100 },
    ...(isAdmin ? [{
      title: 'Actions', width: 120,
      render: (_, row) => <>
        <Button icon={<EditOutlined />} size="small"
          onClick={() => openEdit(row)} style={{ marginRight: 8 }} />
        <Popconfirm title="Delete?" onConfirm={() => remove.mutate(row.scheduleID)}>
          <Button icon={<DeleteOutlined />} size="small" danger />
        </Popconfirm>
      </>
    }] : [])
  ];

  const stOptions = (scheduleTypes || []).map(s => ({
    value: s.schedule_typeID, label: s.name
  }));

  return (
    <>
      {isAdmin && (
        <Button type="primary" icon={<PlusOutlined />}
          onClick={openCreate} style={{ marginBottom: 16 }}>
          Add Work Schedule
        </Button>
      )}
      <Table rowKey="scheduleID" columns={columns} dataSource={data}
        loading={isLoading} pagination={{ pageSize: 10 }} scroll={{ x: 900 }} />
      <Modal title={editing ? 'Edit Work Schedule' : 'Add Work Schedule'}
        open={open} onOk={() => form.submit()}
        onCancel={() => { setOpen(false); setEditing(null); form.resetFields(); }}
        confirmLoading={save.isPending} width={600}>
        <Form form={form} layout="vertical" onFinish={save.mutate}>
          <Form.Item name="scheduleTypeID" label="Schedule Type"
            rules={[{ required: true }]}>
            <Select options={stOptions} />
          </Form.Item>
          <Form.Item name="name" label="Schedule Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="shift" label="Shift Type">
            <Select options={[
              { value: 'day', label: 'Day' }, { value: 'shift', label: 'Shift' }
            ]} />
          </Form.Item>
          <Form.Item name="start_day" label="Start Day" initialValue={1}>
            <Select options={DAY_OPTIONS} />
          </Form.Item>
          <Form.Item name="end_day" label="End Day" initialValue={5}>
            <Select options={DAY_OPTIONS} />
          </Form.Item>
          <Form.Item name="daily_hour" label="Daily Hours" initialValue={8}>
            <InputNumber min={1} max={24} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="working_days_perWeek" label="Working Days per Week"
            initialValue={5}>
            <InputNumber min={1} max={7} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}