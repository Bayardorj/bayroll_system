import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MainLayout from './layouts/MainLayout';
import Login from './pages/Login';
import ScheduleTypes from './pages/ScheduleTypes';
import SalaryRules from './pages/SalaryRules';
import WorkSchedules from './pages/WorkSchedules';
import Employees from './pages/Employees';
import Import from './pages/Import';
import TimeLogs from './pages/TimeLogs';
import WorkSessions from './pages/WorkSessions';
import Payroll from './pages/Payroll';
import Register from './pages/Register';
import AuditLogs from './pages/AuditLogs';
import Dashboard from './pages/Dashboard';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Account from './pages/Account';
import Calendar from './pages/Calendar';
import { useAuth } from './hooks/useAuth'; 

// Guard: redirect to login if no token
function PrivateRoute({ children }) {
  return localStorage.getItem('token')
    ? children
    : <Navigate to="/login" replace />;
}

// Guard: pages for admin
function AdminRoute({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Navigate to="/dashboard" replace />;
}

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/" element={
            <PrivateRoute><MainLayout /></PrivateRoute>
          }>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="employees" element={<Employees />} />
            <Route path="schedule-types" element={<ScheduleTypes />} />
            <Route path="salary-rules" element={<SalaryRules />} />
            <Route path="work-schedules" element={<WorkSchedules />} />
            <Route path="import" element={<Import />} />
            <Route path="time-logs" element={<TimeLogs />} />
            <Route path="work-sessions" element={<WorkSessions />} />
            <Route path="payroll" element={<Payroll />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="register-user" element={<AdminRoute><Register /></AdminRoute>} />
            <Route path="audit-logs" element={<AdminRoute><AuditLogs /></AdminRoute>} />
            <Route path="account" element={<Account />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
