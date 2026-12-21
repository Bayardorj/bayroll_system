import { useEffect, useState } from 'react';
import { Form, Input, Button, Card, Select, message, Alert } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { passwordRules, confirmRule, password_hint } from '../utils/passwordPolicy';
import api from '../api';

const resend_wait_seconds = 60;

export default function Register(){
    const [form] = Form.useForm();
    const navigate = useNavigate();
    const { isAdmin } = useAuth();
    const [loading, setLoading] = useState(false);

    const [pendingEmail, setPendingEmail] = useState(null);
    const [code, setCode] = useState('');
    const [cooldown, setCooldown] = useState(0);

    useEffect(() => {
        if(cooldown <= 0) return undefined;
        const timer = setTimeout(() => setCooldown(c => c - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const handleRegister = async (values) => {
        setLoading(true);
        try {
            const res = await api.post('/auth/register', {
                username: values.username,
                email: values.email,
                password: values.password,
                role: values.role
            });
            if(isAdmin) {
                // when admin creates the account, then it stay on the page
                message.success('User registered successfully');
                form.resetFields();
            } else if(res.data.pending) {
                setPendingEmail(res.data.email);
                setCode('');
                setCooldown(resend_wait_seconds);
            }
        } catch (error) {
            message.error(error.response?.data?.error || 'Registration failed');
        } finally {
            setLoading(false);
        }
    };

    const handleVerify = async () => {
        setLoading(true);
        try {
            await api.post('/auth/register/verify', { email: pendingEmail, code });
            message.success('Account created. You can log in now.');
            navigate('/login');
        } catch (error) {
            message.error(error.response?.data?.error || 'Could not send the code');
        }
    };

    const handleResend = async () => {
        try {
            await api.post('/auth/register/resend', { email: pendingEmail });
            message.success('A new code was sent');
            setCode('');
            setCooldown(resend_wait_seconds);
        } catch (error) {
            message.error(error.response?.data?.error || 'Could not send the code');
        }
    };

    const backToForm = () => { setPendingEmail(null); setCode(''); };

    return (
        <div style={{
            minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f0f2f5', padding: 16
        }}>
            <Card style={{ width: 420, maxWidth: '100%', borderRadius: 12 }}
              title={
                <div style={{ textAlign: 'center', fontSize: 20, fontWeight: 700 }}>
                    {isAdmin ? 'Register New User' : pendingEmail ? 'Verify Your Email' : 'Create Account'}
                </div>}>

              {pendingEmail ? (
                <>
                  <Alert type="info" showIcon style={{ marginBottom: 16 }}
                    message={`We sent a 6-digit code to ${pendingEmail}`}
                    description="Enter it below to finish creating your account. The code is valid for 10 minutes." />
                  <Input size="large" placeholder="6-digit code" value={code}
                    maxLength={6} inputMode="numeric" autoComplete="one-time-code"
                    onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                    onPressEnter={() => code.length === 6 && handleVerify()}
                    style={{ letterSpacing: 6, textAlign: 'center', marginBottom: 16 }} />
                  <Button type="primary" block size="large" loading={loading}
                    disabled={code.length !== 6} onClick={handleVerify}>
                    Verify and create account
                  </Button>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
                    <Button type="link" onClick={backToForm} style={{ padding: 0 }}>Back</Button>
                    <Button type="link" disabled={cooldown > 0} onClick={handleResend} style={{ padding: 0 }}>
                      {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
                    </Button>
                  </div>
                </>
              ) : ( 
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
                      { isAdmin ? 'Register' : 'Send verification code'}
                    </Button>
                </Form.Item>

                {!isAdmin && (
                    <div style={{ textAlign: 'center' }}>
                        Already have an account? <Link to="/login">Login</Link>
                    </div>
                )}
              </Form>
              )}
            </Card>
        </div>
    );
}