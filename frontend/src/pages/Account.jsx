import { useEffect, useState } from 'react';
import { Card, Form, Input, Button, Alert, Space, Tag, Modal, message } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { passwordRules, confirmRule, password_hint } from '../utils/passwordPolicy';
import api from '../api';
import { useNavigate } from 'react-router-dom';

const resend_wait_seconds = 60;

export default function Account() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [emailForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [pendingEmail, setPendingEmail] = useState(null);
  const [lastRequest, setLastRequest] = useState({});
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if(cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => api.get('/auth/me').then(r => r.data)
  });

  const requestCode = async (body) => {
    setSavingEmail(true);
    try {
      const res = await api.post('/auth/me/email/request', body);
      setLastRequest(body);
      setPendingEmail(res.data.email);
      setCode('');
      setCooldown(resend_wait_seconds);
      message.success(`Code sent to ${res.data.email}`);
    } catch (err) {
      message.error(err.response?.data?.error || 'Could not send the code');
    } finally {
      setSavingEmail(false);
    }
  };

  const verifyCode = async () => {
    setVerifying(true);
    try {
      await api.post('/auth/me/email/verify', { code });
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      emailForm.resetFields();
      setPendingEmail(null); setLastRequest({}); setCode('');
      message.success('Email verified');
    } catch (err) {
      message.error(err.response?.data?.error || 'Verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const cancelCode = () => { setPendingEmail(null); setLastRequest({}); setCode(''); };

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

  const closeDelete = () => { setDeleteOpen(false); setDeletePassword(''); };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api.delete('/auth/me', { data: { currentPassword: deletePassword } });
      localStorage.clear();
      message.success('Your account was deleted');
      navigate('/login');
    } catch (err) {
      message.error(err.response?.data?.error || 'Could not delete the account');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%', maxWidth: 520 }}>
      {me && !me.email && (
        <Alert type="warning" showIcon
          message="No email saved for your account"
          description="Add an email below. Without it, a forgotten password cannot be reset." />
      )}

      { me?.email && !me.emailVerified && !pendingEmail && (
        <Alert type="info" showIcon
          message="Your email is not verified"
          description="Verify it with a code sent by email. A forgotten password can be reset only for a verified email. " 
        />
      )}

      <Card title="Email">
        <p>Current email: <b>{me?.email || 'none'}</b>{' '}
        {me?.email && (me.emailVerified
          ? <Tag color="green">Verified</Tag>
          : <Tag color="orange"> Not verified</Tag>)}
        </p>

        {pendingEmail ? (
          <>
            <Alert type="info" showIcon style={{ marginBottom: 16 }}
              message={`We sent a 6-digit code to ${pendingEmail}`}
              description="Enter it below. The code is valid for 10 minutes." />
            <Input placeholder="6-digit code" value={code} maxLength={6}
              inputMode="numeric" autoComplete="one-time-code"
              onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
              onPressEnter={() => code.length === 6 && verifyCode()}
              style={{ letterSpacing: 6, textAlign: 'center', marginBottom: 16 }} />
            <Space wrap>
              <Button type="primary" loading={verifying} disabled={code.length !== 6}
                onClick={verifyCode}>Verify</Button>
              <Button disabled={cooldown > 0} loading={savingEmail}
                onClick={() => requestCode(lastRequest)}>
                {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
              </Button>
              <Button type="text" onClick={cancelCode}>Cancel</Button>
            </Space>
          </>
        ) : (
          <>
            {me?.email && !me.emailVerified && (
              <Button style={{ marginBottom: 16 }} loading={savingEmail}
                onClick={() => requestCode({})}>
                Send verification code
              </Button>
            )}
            <Form form={emailForm} layout="vertical" onFinish={requestCode}>
              <Form.Item name="email" label="New email"
                rules={[{ required: true, message: 'Enter an email' },
                        { type: 'email', message: 'Enter a valid email' }]}>
                <Input />
              </Form.Item>
              <Form.Item name="currentPassword" label="Current password"
                rules={[{ required: true, message: 'Enter your current password' }]}>
                <Input.Password />
              </Form.Item>
              <Button type="primary" htmlType="submit" loading={savingEmail}>
                Send code to new email
              </Button>
            </Form>
          </>
        )}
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

      <Card title="Delete account" styles={{ header: { color: '#cf1322' } }}>
        <p>
          Deleting your account logs you out at once and it cannot be undone.
          Your username and email become free, and you can no longer log in.
          Records that you created earlier, such as audit log entries, stay.
        </p>
        <Button danger onClick={() => setDeleteOpen(true)}>Delete my account</Button>
      </Card>

      <Modal title="Delete your account?" open={deleteOpen} onCancel={closeDelete}
        okText="Delete account" okButtonProps={{ danger: true, disabled: !deletePassword }}
        confirmLoading={deleting} onOk={deleteAccount}>
        <p>Enter your current password to confirm.</p>
        <Input.Password value={deletePassword} autoComplete="current-password"
          onChange={e => setDeletePassword(e.target.value)}
          onPressEnter={() => deletePassword && deleteAccount()} />
      </Modal>
    </Space>
  );
}