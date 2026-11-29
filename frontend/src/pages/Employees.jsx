import { useState } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber,
         Select, Popconfirm, message } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

export default function Employees() {
  const { isAdmin } = useAuth();
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(null);
  const [form]                = Form.useForm();
  const queryClient           = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['employees'],
    queryFn:  () => api.get('/employees').then(r => r.data)
  });
  const { data: scheduleTypes } = useQuery({
    queryKey: ['schedule-types'],
    queryFn:  () => api.get('/schedule-types').then(r => r.data)
  });

  const save = useMutation({
    mutationFn: (values) => editing
      ? api.put(`/employees/${editing.employeeID}`, values)
      : api.post('/employees', values),
    onSuccess: () => {
      queryClient.invalidateQueries(['employees']);
      message.success('Saved'); setOpen(false);
      form.resetFields(); setEditing(null);
    },
    onError: (err) => message.error(err.response?.data?.error || 'Error')
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/employees/${id}`),
    onSuccess:  () => queryClient.invalidateQueries(['employees'])
  });

  const openCreate = () => { setEditing(null); form.resetFields(); setOpen(true); };
  const openEdit   = (row) => { setEditing(row); form.setFieldsValue(row); setOpen(true); };

  const columns = [
    { title: 'ID',       dataIndex: 'employeeID', width: 60 },
    { title: 'Name',     render: (_, r) => `${r.name} ${r.surname}` },
    { title: 'Reader ID',dataIndex: 'readerID',   width: 100 },
    { title: 'Schedule', render: (_, r) => r.ScheduleType?.name },
    { title: 'Status',   dataIndex: 'status',     width: 100 },
    { title: 'Pay Rate', dataIndex: 'pay_rate',   width: 100 },
    
    ...(isAdmin ? [{
      title: 'Actions', width: 120,
      render: (_, row) => <>
        <Button icon={<EditOutlined />} size="small"
          onClick={() => openEdit(row)} style={{ marginRight: 8 }} />
        <Popconfirm title="Delete this employee?"
          onConfirm={() => remove.mutate(row.employeeID)}>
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
          Add Employee
        </Button>
      )}
      <Table rowKey="employeeID" columns={columns} dataSource={data}
        loading={isLoading} pagination={{ pageSize: 10 }} />
      <Modal title={editing ? 'Edit Employee' : 'Add Employee'}
        open={open} onOk={() => form.submit()}
        onCancel={() => { setOpen(false); setEditing(null); form.resetFields(); }}
        confirmLoading={save.isPending} width={600}>
        <Form form={form} layout="vertical" onFinish={save.mutate}>
          <Form.Item name="name" label="First Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="surname" label="Surname" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="readerID" label="Reader ID" rules={[{ required: true }]}>
            <Input placeholder="e.g. emp1616" />
          </Form.Item>
          <Form.Item name="scheduleTypeID" label="Schedule Type"
            rules={[{ required: true }]}>
            <Select options={stOptions} />
          </Form.Item>
          <Form.Item name="email" label="Email">
            <Input />
          </Form.Item>
          <Form.Item name="phone" label="Phone">
            <Input />
          </Form.Item>
          <Form.Item name="address" label="Address">
            <Input />
          </Form.Item>
          <Form.Item name="status" label="Status" initialValue="active">
            <Select options={[
              { value: 'active',     label: 'Active' },
              { value: 'inactive',   label: 'Inactive' },
              { value: 'on_leave',   label: 'On Leave' },
              { value: 'terminated', label: 'Terminated' }
            ]} />
          </Form.Item>
          <Form.Item name="baseSalary" label="Base Salary" initialValue={0}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="pay_rate" label="Pay Rate (per hour)" initialValue={0}>
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="overtime_rate" label="Overtime Rate (optional)">
            <InputNumber min={1} step={0.1} style={{ width: '100%' }}
              placeholder="Leave empty to use salary rule multiplier" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}