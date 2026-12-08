import { useState } from 'react';
import { Form, Input, Button, Card, Select, message } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { passwordRules, confirmRule, password_hint } from '../utils/passwordPolicy';
import api from '../api';

export default function Register(){
    const [form] = Form.useForm();
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const [loading, setLoading] = useState(false);

    const handleRegister = async (values) => {
        setLoading(true);
        try {
            await api.post('/auth/register', {
                username: values.username,
                email: values.email,
                password: values.password,
                role: values.role
            });
            message.success('User registered successfully');
            //if admin register someone, it stay on page
            // if user register him/herself, redirect to login
            if(isAdmin) {
                form.resetFields();
            } else {
                navigate('/login');
            }
        } catch (error) {
            message.error(error.response?.data?.error || 'Registration failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0f2f5'
        }}>
            <Card style={{ width: 420, borderRadius: 12 }}
              title={
                <div style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>
                    {isAdmin ? 'Register New User' : 'Create Account'}
                </div>}>
              <Form form={form} layout="vertical" onFinish={handleRegister}>
                <Form.Item name="username" label="Username"
                  rules={[{ required: true, message: 'Enter username' },
                          { pattern: /^[A-Za-z0-9._-]{3,50}$/,
                            message: '3-50 characters: letters, digits,  dot, underscore, hyphen' }]}>
                  <Input prefix={<UserOutlined />} placeholder="Username" size="large" /> 
                </Form.Item>

                <Form.Item name="email" label="Email"
                  rules={[{ required: true, message: 'Enter an email' },
                          { type: 'email', message: 'Enter a valid email' }]}>
                  <Input prefix={<MailOutlined />} placeholder="Email" size="large" />
                </Form.Item>

                <Form.Item name="password" label="Password" rules={passwordRules} extra={password_hint}>
                  <Input.Password prefix={<LockOutlined />} placeholder="Password" size="large"/>
                </Form.Item>

                <Form.Item name="confirmPassword" label="Confirm Password" dependencies={['password']}
                  rules={[{ required: true, message: 'Confirm your password' }, confirmRule('password')]}>
                  <Input.Password prefix={<LockOutlined />} placeholder="Confirm password" size="large" />
                </Form.Item>

                {/* Role selection, it will only visible to admin*/}
                {isAdmin && (
                    <Form.Item name="role" label="Role" initialValue="user">
                      <Select size="large" options={[
                        { value: 'admin', label: 'Admin - full access' },
                        { value: 'user', label: 'Normal User - read only' }
                      ]} />
                    </Form.Item>
                )}

                <Form.Item>
                    <Button type="primary" htmlType="submit" loading={loading} block size="large">
                      Register
                    </Button>
                </Form.Item>

                {!isAdmin && (
                    <div style={{ textAlign: 'center' }}>
                        Already have an account? <Link to="/login">Login</Link>
                    </div>
                )}

              </Form>
            </Card>
        </div>
    );
}