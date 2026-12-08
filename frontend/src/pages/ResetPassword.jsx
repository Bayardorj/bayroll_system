import { useState } from 'react';
import { Form, Input, Button, Card, Alert, message } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { passwordRules, confirmRule, password_hint } from '../utils/passwordPolicy';
import api from '../api';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async ({ password }) => {
    setLoading(true);
    setError(null);
    try {
      await api.post('/auth/reset-password', { token, password });
      message.success('Password changed. You can log in now.');
      navigate('/login');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not change the password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: '#f0f2f5' }}>
      <Card style={{ width: 400, borderRadius: 12 }}
        title={<div style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>Choose a new password</div>}>
        {!token ? (
          <Alert type="error" showIcon message="This link is not valid"
            description={<Link to="/forgot-password">Request a new reset link</Link>} />
        ) : (
          <Form layout="vertical" onFinish={handleSubmit}>
            {error && (
              <Alert type="error" showIcon style={{ marginBottom: 16 }} message={error}
                description={<Link to="/forgot-password">Request a new reset link</Link>} />
            )}
            <Form.Item name="password" label="New password" rules={passwordRules} extra={password_hint}>
              <Input.Password prefix={<LockOutlined />} size="large" />
            </Form.Item>
            <Form.Item name="confirm" label="Confirm new password" dependencies={['password']}
              rules={[{ required: true, message: 'Confirm your password' }, confirmRule('password')]}>
              <Input.Password prefix={<LockOutlined />} size="large" />
            </Form.Item>
            <Form.Item>
              <Button type="primary" htmlType="submit" loading={loading} block size="large">
                Change password
              </Button>
            </Form.Item>
          </Form>
        )}
      </Card>
    </div>
  );
}