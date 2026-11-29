import { useState } from 'react';
import { Table, Button, Modal, Form, Input, Select,
         Popconfirm, message } from 'antd';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

export default function ScheduleTypes() {
  const { isAdmin } = useAuth();
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(null);
  const [form]                = Form.useForm();
  const queryClient           = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['schedule-types'],
    queryFn:  () => api.get('/schedule-types').then(r => r.data)
  });

  const save = useMutation({
    mutationFn: (values) => editing
      ? api.put(`/schedule-types/${editing.schedule_typeID}`, values)
      : api.post('/schedule-types', values),
    onSuccess: () => {
      queryClient.invalidateQueries(['schedule-types']);
      message.success('Saved successfully');
      setOpen(false); form.resetFields(); setEditing(null);
    },
    onError: (err) => message.error(err.response?.data?.error || 'Error')
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/schedule-types/${id}`),
    onSuccess:  () => queryClient.invalidateQueries(['schedule-types'])
  });

  const openCreate = () => { setEditing(null); form.resetFields(); setOpen(true); };
  const openEdit   = (row) => { setEditing(row); form.setFieldsValue(row); setOpen(true); };

  const columns = [
    { title: 'ID',     dataIndex: 'schedule_typeID', width: 80 },
    { title: 'Name',   dataIndex: 'name' },
    { title: 'Status', dataIndex: 'status', width: 120 },
    ...(isAdmin ? [{
      title: 'Actions', width: 120,
      render: (_, row) => <>
        <Button icon={<EditOutlined />} size="small"
          onClick={() => openEdit(row)} style={{ marginRight: 8 }} />
        <Popconfirm title="Delete?" onConfirm={() => remove.mutate(row.schedule_typeID)}>
          <Button icon={<DeleteOutlined />} size="small" danger />
        </Popconfirm>
      </>
    }] : [])
  ];

  return (
    <>
      {isAdmin && (
        <Button type="primary" icon={<PlusOutlined />}
          onClick={openCreate} style={{ marginBottom: 16 }}>
          Add Schedule Type
        </Button>
      )}
      <Table rowKey="schedule_typeID" columns={columns}
        dataSource={data} loading={isLoading} pagination={{ pageSize: 10 }} />
      <Modal title={editing ? 'Edit Schedule Type' : 'Add Schedule Type'}
        open={open} onOk={() => form.submit()}
        onCancel={() => { setOpen(false); setEditing(null); form.resetFields(); }}
        confirmLoading={save.isPending}>
        <Form form={form} layout="vertical" onFinish={save.mutate}>
          <Form.Item name="name" label="Name"
            rules={[{ required: true, message: 'Required' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="status" label="Status" initialValue="active">
            <Select options={[
              { value: 'active',   label: 'Active' },
              { value: 'inactive', label: 'Inactive' }
            ]} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}