import { Form, Input, Button, Card, message, Alert } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { useState, useEffect } from 'react';

export default function Login(){
    const [form] = Form.useForm();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [waking, setWaking] = useState(false);

    useEffect(() => {
      let active = true;
      const timer = setTimeout(() => { if (active) setWaking(true); }, 2000);
      api.get('/health', { timeout: 120000 })
        .catch(() => {})
        .finally(() => { 
          clearTimeout(timer);
          if (active) setWaking(false);
        });
      return () => { active = false; clearTimeout(timer); };

    }, []);

    const handleLogin = async (values) => {
        setLoading(true);
        try {
            const res = await api.post('/auth/login', values);
            localStorage.setItem('token', res.data.token);
            localStorage.setItem('role', res.data.role);
            localStorage.setItem('username', res.data.username);
            message.success(`Welcome, ${res.data.username}`);
            navigate('/dashboard');
        } catch (err) {
            message.error(err.response?.data?.error ||
              (err.response ?  'Login failed' : 'Cannot reach the server. Wait a moment and try again.'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            minHeight: '100vh', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            background: '#f0f2f5', padding: 16
        }}>
          <Card style={{ width: 380, maxWidth: '100%', borderRadius: 12 }}
            title={
                <div style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>
                    BayRoll System
                </div>
            }>
            {waking && (
              <Alert type="info" showIcon style={{ marginBottom: 16 }}
                message="Starting the server"
                description="The server was idle and is waking up. This can take up to a minute. You can already enter your details. " />
            )}
            <Form form={form} layout="vertical" onFinish={handleLogin}>
                <Form.Item name="username" label="Username"
                  rules={[{ required: true, message: 'Enter username' }]}>
                  <Input prefix={<UserOutlined />} placeholder="Username" size="large"/>
                </Form.Item>
                <Form.Item name="password" label="Password"
                  rules={[{ required: true, message: 'Enter password' }]}>
                  <Input.Password prefix={<LockOutlined />}
                    placeholder="Password" size="large"/>
                </Form.Item>
                <div style={{ textAlign: 'right', marginBottom: 16 }}>
                  <Link to="/forgot-password">Forgot password?</Link>
                </div>
                <Form.Item>
                  <Button type="primary" htmlType="submit"
                    loading={loading} block size="large">
                    Login
                  </Button>
                  <div style={{ textAlign: 'center', marginTop: 12 }}>
                    <Link to="/register">Create an account</Link>
                  </div>
                </Form.Item>
            </Form>
          </Card>
        </div>
    );
}