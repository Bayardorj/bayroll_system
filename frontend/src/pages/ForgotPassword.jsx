import { useState } from 'react';
import { Form, Input, Button, Card, Alert } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import api from '../api';

export default function ForgotPassword(){
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState(null);

    const handleSubmit = async ({ email }) => {
        setLoading(true);
        setError(null);
        try {
            await api.post('/auth/forgot-password', { email });
            setSent(true);
        } catch (err) {
            setError(err.response?.data?.error || 'Could not send the request');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: '#f0f2f5' }}>
            <Card style={{ width: 400, borderRadius: 12 }}
              title={<div style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>Forgot password</div>}>
              {sent ? (
                <Alert type="success" showIcon style={{ marginBottom: 16 }}
                  message="Check your email"
                  description="If an account with that email exists, we sent a link to choose a new password. The link is valid for 30 minutes." />
              ) : (
                <Form layout="vertical" onFinish={handleSubmit}>
                  {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
                  <Form.Item name="email" label="Email"
                    rules={[{ required: true, message: 'Enter your email' },
                            { type: 'email', message: 'Enter a valid email' }]}>
                    <Input prefix={<MailOutlined />} placeholder="Email" size="large" />
                  </Form.Item>
                  <Form.Item>
                    <Button type="primary" htmlType="submit" loading={loading} block size="large">
                      Send reset link
                    </Button>
                  </Form.Item>
                </Form>
              )}
              <div style={{ textAlign: 'center' }}><Link to="/login">Back to login</Link></div>
            </Card>
        </div>
    );
}