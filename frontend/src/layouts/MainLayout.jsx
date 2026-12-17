import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { Layout, Menu, Button } from 'antd';
import { TeamOutlined, CalendarOutlined, 
    DollarOutlined, ScheduleOutlined, ImportOutlined, FileTextOutlined,
    TableOutlined, LogoutOutlined, CalculatorOutlined, UserOutlined, 
    HistoryOutlined, DashboardOutlined, CarryOutOutlined
 } from '@ant-design/icons';
 import { useAuth } from '../hooks/useAuth';
//import { use } from "react";
const { Header, Sider, Content } = Layout;

export default function MainLayout() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const { isAdmin, username } = useAuth();

  const menuItems = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: 'Dashboard' },
    { key: '/employees', icon: <TeamOutlined />, label: 'Employees' },
    { key: '/schedule-types', icon: <CalendarOutlined />, label: 'Schedule Types' },
    { key: '/salary-rules', icon: <DollarOutlined />, label: 'Salary Rules' },
    { key: '/work-schedules', icon: <ScheduleOutlined />, label: 'Work Schedules' },
    { key: '/import', icon: <ImportOutlined />, label: 'Import Data' },
    { key: '/time-logs', icon: <FileTextOutlined />, label: 'Time Logs' },
    { key: '/work-sessions', icon: <TableOutlined />, label: 'Work Sessions' },
    { key: '/payroll', icon: <CalculatorOutlined />,label: 'Payroll' },
    { key: '/calendar', icon: <CarryOutOutlined />, label: 'Calendar' },
    { key: '/account', icon: <UserOutlined/>, label: 'My Account'},
    // register user (admin only)
    ...(isAdmin ? [
      { key: '/register-user', icon: <UserOutlined />, label: 'Register User'},
      { key: '/audit-logs',    icon: <HistoryOutlined />,  label: 'Audit Log' }
    ] : [])
];

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={220} theme="dark" style={{ background: '#2b1611' }}>
        <button type="button" onClick={() => navigate('/dashboard')} style={{
          display: 'block', width: '100%', textAlign: 'left',
          background: 'transparent', border: 0, cursor: 'pointer',
          color: 'white', fontWeight: 'bold', fontSize: 15,
          padding: '16px', borderBottom: '1px solid #333'
        }}>
          BayRoll System
        </button>
        <Menu
          theme="dark" mode="inline"
          style={{ background: '#2b1611' }}
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
        <div style={{
          position: 'absolute', bottom: 0, width: '100%',
          padding: '12px 16px', borderTop: '1px solid #333'
        }}>
          <div style={{ color: '#aaa', fontSize: 12,
            marginBottom: 8 }}>{username}</div>
          <Button icon={<LogoutOutlined />} block
            onClick={handleLogout} size="small">
            Logout
          </Button>
        </div>
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', padding: '0 24px',
          borderBottom: '1px solid #f0f0f0', display: 'flex',
          alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>
            {menuItems.find(m => m.key === location.pathname)?.label}
          </h2>
        </Header>
        <Content style={{ margin: 24, padding: 24,
          background: '#fff', borderRadius: 8 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}