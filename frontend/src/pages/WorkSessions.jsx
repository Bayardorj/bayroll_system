import { useState } from "react";
import { Button, Modal, Form, Input, Popconfirm, message } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { decimalToHHMM, hhmmToDecimal, isValidHHMM } from "../utils/timeFormat";
import api from '../api';
import ViewTable from "../components/ViewTable";
import { useAuth } from '../hooks/useAuth';
// reusable HH:MM input with validation
function HHMMInput({ value, onChange }) {
    return (
        <Input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="HH:MM"
          maxLength={6} 
        />
    );
}

export default function WorkSessions(){
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form] = Form.useForm();
    const queryClient = useQueryClient();
    const { isAdmin } = useAuth();

    const save = useMutation({
        mutationFn: (values) => {
            // Convert HH:MM back to decimal before saving
            const payload = {
                ...values,
                regular_hours: hhmmToDecimal(values.regular_hours),
                overtime_hours: hhmmToDecimal(values.overtime_hours),
                weekly_ot_hours: hhmmToDecimal(values.weekly_ot_hours),
                night_hours: hhmmToDecimal(values.night_hours),
                total_hours: hhmmToDecimal(values.total_hours),
            };
            return api.put(`/work-sessions/${editing.sessionID}`, payload);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['view-data'] });
            message.success('Session updated');
            setOpen(false); setEditing(null);
        },
        onError: (err) => message.error(err.response?.data?.error || 'Error')
    });

    const remove = useMutation({
        mutationFn: (id) => api.delete(`/work-sessions/${id}`),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['view-data'] });
            message.success('Deleted');
        }
    });

    const openEdit = (row) => {
        setEditing(row);
        // Convert decimal
        form.setFieldsValue({
            work_date:       row.work_date,
            regular_hours:   decimalToHHMM(row.regular_hours),
            overtime_hours:  decimalToHHMM(row.overtime_hours),
            weekly_ot_hours: decimalToHHMM(row.weekly_ot_hours),
            night_hours:     decimalToHHMM(row.night_hours),
            total_hours:     decimalToHHMM(row.total_hours),
        });
        setOpen(true);
    };

    const actionsColumn = isAdmin ? {
      title: 'Actions', width: 100,
      render: (_, row) => (
        <>
          <Button icon={<EditOutlined />} size="small"
            onClick={() => openEdit(row)} style={{ marginRight: 8 }} />
          <Popconfirm title="Delete this session?"
            onConfirm={() => remove.mutate(row.sessionID)}>
            <Button icon={<DeleteOutlined />} size="small" danger />
          </Popconfirm>
        </>
      )
    } : null;

  return (
    <>
      <ViewTable source="work_sessions" actionsColumn={actionsColumn} />

      <Modal
        title="Edit Work Session"
        open={open}
        onOk={() => form.submit()}
        onCancel={() => { setOpen(false); setEditing(null); }}
        confirmLoading={save.isPending}
      >
        <Form form={form} layout="vertical" onFinish={save.mutate}>
          <Form.Item name="work_date" label="Work Date">
            <Input disabled />
          </Form.Item>
          {[
            ['regular_hours',   'Regular Hours'],
            ['overtime_hours',  'Overtime Hours'],
            ['weekly_ot_hours', 'Weekly OT Hours'],
            ['night_hours',     'Night Hours'],
            ['total_hours',     'Total Hours'],
          ].map(([field, label]) => (
            <Form.Item key={field} name={field} label={`${label} (HH:MM)`}
              rules={[{
                validator: (_, val) =>
                  !val || isValidHHMM(val)
                    ? Promise.resolve()
                    : Promise.reject('Use HH:MM format')
              }]}>
              <HHMMInput />
            </Form.Item>
          ))}
        </Form>
      </Modal>
    </>
  );


}