import { useState } from 'react';
import { Form, Input, Button, Card, Select, message } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import api from '../api';

export default function Register(){
    const [form] = Form.useForm();
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const [loading, setLoading] = useState(false);

    const handleRegister = async (values) => {
        if(values.password !== values.confirmPassword){
            message.error('Passwords do not match');
            return;
        }
        setLoading(true);
        try {
            await api.post('/auth/register', {
                username: values.username,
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
            minHeight: '100vh', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            background: '#f0f2f5'
        }}>
            <Card style={{ width: 420, borderRadius: 12 }}
              title={
                <div style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>
                    {isAdmin ? 'Register New User' : 'Create Account'}
                </div>
              }>
              <Form form={form} layout="vertical" onFinish={handleRegister}>

                <Form.Item name="username" label="Username"
                  rules={[{ required: true, message: 'Enter username' }]}>
                  <Input prefix={<UserOutlined />} placeholder="Username" size="large" /> 
                </Form.Item>
                <Form.Item name="password" label="Password"
                  rules={[
                    { required: true, message: 'Enter password' },
                    { min: 6, message: 'Password must be at least 6 characters' }
                  ]}>
                  <Input.Password prefix={<LockOutlined />}
                    placeholder="Password" size="large"/>
                </Form.Item>

                <Form.Item name="confirmPassword" label="Confirm Password"
                  rules={[{ required: true, message: 'Confirm your password' }]}>
                  <Input.Password prefix={<LockOutlined />} />
                </Form.Item>

                {/* Role selection, it will only visible to admin*/}
                {isAdmin && (
                    <Form.Item name="role" label="Role" initialValue="user">
                      <Select options={[
                        { value: 'admin', label: 'Admin - full access' },
                        { value: 'user', label: 'Normal User - read only' }
                      ]} size="large" />
                    </Form.Item>
                )}

                <Form.Item>
                    <Button type="primary" htmlType="submit"
                      loading={loading} block size="large">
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