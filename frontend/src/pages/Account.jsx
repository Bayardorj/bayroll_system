import { useState } from 'react';
import { Card, Form, Input, Button, Alert, Space, message } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { passwordRules, confirmRule, password_hint } from '../utils/passwordPolicy';
import api from '../api';

export default function Account() {
  const queryClient = useQueryClient();
  const [emailForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api.get('/auth/me').then(r => r.data)
  });

  const saveEmail = async (values) => {
    setSavingEmail(true);
    try {
      await api.put('/auth/me/email', values);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      emailForm.resetFields();
      message.success('Email saved');
    } catch (err) {
      message.error(err.response?.data?.error || 'Could not save the email');
    } finally {
      setSavingEmail(false);
    }
  };

  const changePassword = async ({ currentPassword, newPassword }) => {
    setSavingPassword(true);
    try {
      const res = await api.post('/auth/change-password', { currentPassword, newPassword });
      localStorage.setItem('token', res.data.token);   // the old token is no longer valid
      passwordForm.resetFields();
      message.success('Password changed');
    } catch (err) {
      message.error(err.response?.data?.error || 'Could not change the password');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%', maxWidth: 520 }}>
      {me && !me.email && (
        <Alert type="warning" showIcon
          message="No email saved for your account"
          description="Add an email below. Without it, a forgotten password cannot be reset." />
      )}

      <Card title="Email">
        <p>Current email: <b>{me?.email || 'none'}</b></p>
        <Form form={emailForm} layout="vertical" onFinish={saveEmail}>
          <Form.Item name="email" label="New email"
            rules={[{ required: true, message: 'Enter an email' },
                    { type: 'email', message: 'Enter a valid email' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="currentPassword" label="Current password"
            rules={[{ required: true, message: 'Enter your current password' }]}>
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={savingEmail}>Save email</Button>
        </Form>
      </Card>

      <Card title="Change password">
        <Form form={passwordForm} layout="vertical" onFinish={changePassword}>
          <Form.Item name="currentPassword" label="Current password"
            rules={[{ required: true, message: 'Enter your current password' }]}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="newPassword" label="New password" rules={passwordRules} extra={password_hint}>
            <Input.Password />
          </Form.Item>
          <Form.Item name="confirm" label="Confirm new password" dependencies={['newPassword']}
            rules={[{ required: true, message: 'Confirm your password' }, confirmRule('newPassword')]}>
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={savingPassword}>Change password</Button>
        </Form>
      </Card>
    </Space>
  );
}