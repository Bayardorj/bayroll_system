import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { Layout, Menu, Button, Drawer, Grid } from 'antd';
import { TeamOutlined, CalendarOutlined, 
    DollarOutlined, ScheduleOutlined, ImportOutlined, FileTextOutlined,
    TableOutlined, LogoutOutlined, CalculatorOutlined, UserOutlined, 
    HistoryOutlined, DashboardOutlined, CarryOutOutlined, MenuOutlined, SettingOutlined
 } from '@ant-design/icons';
import { useAuth } from '../hooks/useAuth';
import { useState } from "react";
const { Header, Sider, Content } = Layout;
const { useBreakpoint } = Grid;
const sidebar_color = '#2b1611';

export default function MainLayout() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const { isAdmin, username } = useAuth();
  const screens   = useBreakpoint();
  const isMobile  = !screens.lg; 
  const [drawerOpen, setDrawerOpen] = useState(false);

  const configItems = [
    { key: '/schedule-types', icon: <CalendarOutlined />, label: 'Schedule Types'},
    { key: '/work-schedules', icon: <ScheduleOutlined />, label: 'Work Schedules' },
    { key: '/salary-rules', icon: <DollarOutlined />, label: 'Salary Rules' },
  ];

  const menuItems = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: 'Dashboard' },
    { key: '/employees', icon: <TeamOutlined />, label: 'Employees' },
    { key: 'configuration', icon: <SettingOutlined />, label: 'Configuration',
      children: configItems },
    { key: '/import', icon: <ImportOutlined />, label: 'Import Data' },
    { key: '/time-logs', icon: <FileTextOutlined />, label: 'Time Logs' },
    { key: '/work-sessions', icon: <TableOutlined />, label: 'Work Sessions' },
    { key: '/payroll', icon: <CalculatorOutlined />,label: 'Payroll' },
    { key: '/calendar', icon: <CarryOutOutlined />, label: 'Calendar' },
    // register user (admin only)
    ...(isAdmin ? [
      { key: '/register-user', icon: <UserOutlined />, label: 'Register User'},
      { key: '/audit-logs',    icon: <HistoryOutlined />,  label: 'Audit Log' }
    ] : []),
    { key: '/account', icon: <UserOutlined/>, label: 'My Account'},
];

  // flat list of clickable pages, used for the header title
  const flatItems = menuItems.flatMap(m => m.children ?? [m]);

  // keep the Configuration group open on its child pages
  const inConfig = configItems.some(c => c.key === location.pathname);

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };
  const handleMenuClick = ({ key }) => {
    navigate(key);
    setDrawerOpen(false);
  };

// Sidebar content
  const sidebar = (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <button type="button" onClick={() => navigate('/dashboard')} style={{
          display: 'block', width: '100%', textAlign: 'left',
          background: 'transparent', border: 0, cursor: 'pointer',
          color: 'white', fontWeight: 'bold', fontSize: 15,
          padding: '16px', borderBottom: '1px solid #333'
        }}>
          BayRoll System
        </button>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <Menu
          key={location.pathname}
          theme="dark" mode="inline"
          style={{ background: sidebar_color, borderInlineEnd: 0 }}
          selectedKeys={[location.pathname]}
          defaultOpenKeys={inConfig ? ['configuration'] : []}
          items={menuItems}
          onClick={handleMenuClick}
        />
      </div>
      <div style={{ padding: '12px 16px', borderTop: '1px solid #333' }}>
        <div style={{ color: '#aaa', fontSize: 12, marginBottom: 8 }}>{username}</div>
        <Button icon={<LogoutOutlined />} block onClick={handleLogout} size="small">
          Logout
        </Button>
      </div>
    </div>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      {isMobile ? (
        <Drawer
          placement="left"
          width={240}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          closable={false}
          styles={{ body: { padding: 0, background: sidebar_color } }}
        >
          {sidebar}
        </Drawer>
      ) : (
        <Sider width={220} theme="dark"
          style={{ background: sidebar_color, height: '100vh', position: 'sticky', top: 0 }}>
          {sidebar}
        </Sider>
      )}
      <Layout style={{ minWidth: 0 }}>
        <Header style={{ background: '#fff', padding: isMobile ? '0 12px' : '0 24px',
          borderBottom: '1px solid #f0f0f0', display: 'flex',
          alignItems: 'center', gap: 12 }}>
          {isMobile && (
            <Button
              type="text"
              aria-label="Open menu"
              icon={<MenuOutlined />}
              onClick={() => setDrawerOpen(true)}
            />
          )}
          <h2 style={{ margin: 0, fontSize: isMobile ? 18 : undefined }}>
            {flatItems.find(m => m.key === location.pathname)?.label}
          </h2>
        </Header>
        <Content style={{
          margin: isMobile ? 8 : 24,
          padding: isMobile ? 12 : 24,
          background: '#fff', borderRadius: 8,
          overflowX: 'hidden'
        }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}