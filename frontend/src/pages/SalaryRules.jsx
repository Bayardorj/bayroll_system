import { useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber,
         Select, Popconfirm, message, DatePicker } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

export default function SalaryRules() {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['salary-rules'],
    queryFn: () => api.get('/salary-rules').then(r => r.data)
  });
  const { data: scheduleTypes } = useQuery({
    queryKey: ['schedule-types'],
    queryFn: () => api.get('/schedule-types').then(r => r.data)
  });

  const save = useMutation({
    mutationFn: (values) => {
      const payload = { ...values,
        valid_from: values.valid_from?.format('YYYY-MM-DD') };
      return editing
        ? api.put(`/salary-rules/${editing.ruleID}`, payload)
        : api.post('/salary-rules', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries(['salary-rules']);
      message.success('Saved'); setOpen(false);
      form.resetFields(); setEditing(null);
    },
    onError: (err) => message.error(err.response?.data?.error || 'Error')
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/salary-rules/${id}`),
    onSuccess: () => queryClient.invalidateQueries(['salary-rules'])
  });

  const openCreate = () => { setEditing(null); form.resetFields(); setOpen(true); };
  const openEdit  = (row) => {
    setEditing(row);
    form.setFieldsValue({ ...row, valid_from: dayjs(row.valid_from) });
    setOpen(true);
  };

  const columns = [
    { title: 'ID', dataIndex: 'ruleID', width: 60 },
    { title: 'Rule Name', dataIndex: 'rule_name' },
    { title: 'Schedule Type',render: (_, r) => r.ScheduleType?.name },
    { title: 'OT Mult', dataIndex: 'overtime_mult', width: 90 },
    { title: 'Night Mult', dataIndex: 'night_mult', width: 100 },
    { title: 'Holiday Mult', dataIndex: 'holiday_mult', width: 120 },
    { title: 'Daily Limit', dataIndex: 'daily_limit_hour', width: 100 },
    { title: 'Weekly Limit', dataIndex: 'weekly_limit_hour', width: 110 },
    { title: 'Valid From', dataIndex: 'valid_from', width: 110 },
    { title: 'Night Start', dataIndex: 'night_start', width: 100, render: v => v?.slice(0, 5) },
    { title: 'Night End', dataIndex: 'night_end', width: 100, render: v => v?.slice(0, 5) },
    ...(isAdmin ? [{
      title: 'Actions', width: 120, 
      render: (_, row) => <>
        <Button icon={<EditOutlined />} size="small"
          onClick={() => openEdit(row)} style={{ marginRight: 8 }} />
        <Popconfirm title="Delete?" onConfirm={() => remove.mutate(row.ruleID)}>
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
          Add Salary Rule
        </Button>
      )}
      <Table rowKey="ruleID" columns={columns} dataSource={data}
        loading={isLoading} pagination={{ pageSize: 10 }}
        scroll={{ x: 900 }} />
      <Modal title={editing ? 'Edit Salary Rule' : 'Add Salary Rule'}
        open={open} onOk={() => form.submit()}
        onCancel={() => { setOpen(false); setEditing(null); form.resetFields(); }}
        confirmLoading={save.isPending} width={600}>
        <Form form={form} layout="vertical" onFinish={save.mutate}>
          <Form.Item name="schedule_typeID" label="Schedule Type"
            rules={[{ required: true }]}>
            <Select options={stOptions} />
          </Form.Item>
          <Form.Item name="rule_name" label="Rule Name"
            rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="overtime_mult" label="Overtime Multiplier"
            initialValue={1.5}>
            <InputNumber min={1} step={0.1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="night_mult" label="Night Multiplier"
            initialValue={1.5}>
            <InputNumber min={1} step={0.1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="holiday_mult" label="Holiday Multiplier"
            tooltip="Total pay multiplier for work on public holidays (Labour Code minimum: 2.0). Applied as an additive supplement."
            initialValue={2}>
            <InputNumber min={1} step={0.1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="daily_limit_hour" label="Daily Limit (hours)"
            initialValue={8}>
            <InputNumber min={1} max={24} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="weekly_limit_hour" label="Weekly Limit (hours)"
            initialValue={40}>
            <InputNumber min={1} max={168} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="valid_from" label="Valid From"
            rules={[{ required: true }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="night_start" label="Night Work Start (HH:mm)" initialValue="22:00"
            rules={[{ required: true }, { pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'Use HH:mm' }]}>
            <Input placeholder="22:00" />
          </Form.Item>
          <Form.Item name="night_end" label="Night Work End (HH:mm)" initialValue="06:00"
            rules={[{ required: true }, { pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: 'Use HH:mm' }]}>
            <Input placeholder="06:00" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}