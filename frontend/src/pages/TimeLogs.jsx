import { useState } from 'react';
import { Select, Button, Popconfirm, message, Space, Modal, Form, Input } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import api from '../api';
import { useAuth } from '../hooks/useAuth';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
//import { checkout } from '../../../backend/routes/timeLogs';
dayjs.extend(utc);
import ViewTable from '../components/ViewTable';
import { decimalToHHMM } from '../utils/timeFormat';

// datetime local input format for the form
function toDatetimeLocal(val) {
  if (!val) return '';
  return dayjs.utc(val).format('YYYY-MM-DDTHH:mm:ss');
}

export default function TimeLogs() {
    const { isAdmin } = useAuth();
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form] = Form.useForm();
    const queryClient = useQueryClient();

    const refreshTable = () => {
      queryClient.invalidateQueries({ queryKey: ['view-data'] });
    };

    const save = useMutation({
      mutationFn: (values) => {
      // Convert datetime-local string back to UTC ISO for backend
        const { ...editableValues } = values;
        const payload = {
          ...editableValues,
          check_in:  values.check_in
            ? dayjs.utc(values.check_in).toISOString() : null,
          check_out: values.check_out
            ? dayjs.utc(values.check_out).toISOString() : null,
        };
        return api.put(`/time-logs/${editing.time_logID}`, payload);
      },
      onSuccess: () => {
        refreshTable();
        message.success('Time log updated');
        setOpen(false);
        setEditing(null);
      },
      onError: (err) => message.error(err.response?.data?.error || 'Error')
    });

    const remove = useMutation({
        mutationFn: (id) => api.delete(`/time-logs/${id}`),
        onSuccess:  () => {
            refreshTable();
            message.success('Deleted');
        }
    });

    const openEdit = (row) => {
      setEditing(row);
      form.setFieldsValue({
        readerID: row.readerID,
        check_in: toDatetimeLocal(row.check_in),
        check_out: toDatetimeLocal(row.check_out),
        raw_hours: decimalToHHMM(row.raw_hours),
        flag: row.flag
      });
      setOpen(true);
    };

    const actionsColumn = isAdmin ? {
      title: 'Actions', width: 80,
      render: (_, row) => (
        <Space>
          <Button icon={<EditOutlined />} size="small"
            onClick={() => openEdit(row)} />
          <Popconfirm title="Delete this log?"
            onConfirm={() => remove.mutate(row.time_logID)}>
            <Button icon={<DeleteOutlined />} size="small" danger />
          </Popconfirm>
        </Space>
      )
    } : null;

  return (
    <>
      <ViewTable source="time_logs" actionsColumn={actionsColumn} />

      <Modal
        title="Edit Time Log"
        open={open}
        onOk={() => form.submit()}
        onCancel={() => { setOpen(false); setEditing(null); form.resetFields(); }}
        confirmLoading={save.isPending}
        width={520}
      >
        <Form form={form} layout="vertical" onFinish={save.mutate}>
          <Form.Item name="readerID" label="Reader ID"
            rules={[{ required: true, message: 'Required' }]}>
              <Input />
          </Form.Item>
          <Form.Item name="check_in" label="Check In (YYYY-MM-DDTHH:mm:ss)"
            rules={[{ required: true, message: 'Required' }]}>
            <Input placeholder="2026-03-01T07:49:00" />
          </Form.Item>

          <Form.Item name="check_out" label="Check Out (YYYY-MM-DDTHH:mm:ss)">
            <Input placeholder="2026-03-01T16:30:00" />
          </Form.Item>

          <Form.Item name="raw_hours" label="Raw Hours (calculated automatically)">
            <Input disabled />
          </Form.Item>

          <Form.Item name="flag" label="Flag"
            rules={[{ required: true }]}>
            <Select options={[
              { value: 'valid', label: 'Valid' },
              { value: 'zero_duration', label: 'Zero Duration' },
              { value: 'missing_checkout', label: 'Missing Checkout' },
              { value: 'long_shift', label: 'Long Shift' },
              { value: 'flagged', label: 'Flagged' }
            ]}/>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );



}