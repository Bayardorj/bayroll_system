import { useState } from 'react';
import { Row, Col, Card, Statistic, Table, Tag,
  DatePicker, Typography } from 'antd';
import { TeamOutlined, ImportOutlined, TableOutlined, WarningOutlined } from '@ant-design/icons';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { decimalToHHMM } from '../utils/timeFormat';
import { useAuth } from '../hooks/useAuth';
import api from '../api';

dayjs.extend(utc);

const { RangePicker } = DatePicker;
const { Title, Text } = Typography;

// Color palettes 
const flag_colors = {
  valid:'#52c41a',
  zero_duration:'#faad14',
  missing_checkout:'#ff4d4f',
  long_shift:'#fa541c',
  flagged:'#722ed1'
};

const hours_color = {
  regular:'#1677ff',
  overtime:'#faad14',
  night:'#722ed1'
};

// Custom donut label 
const renderCustomLabel = ({ percent }) =>
  percent > 0.03 ? `${Math.round(percent * 100)}%` : '';

function DonutChart({ data, title }) {
  return (
    <Card title={title} style={{ height: '100%' }}>
      {data.length === 0 ? (
        <div style={{ textAlign: 'center', color: '#999', padding: 40 }}>
          No data available
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={260}>
          <PieChart>
            <Pie data={data} cx="50%" cy="50%" innerRadius={70}
              outerRadius={110} paddingAngle={2} dataKey="value"
              label={renderCustomLabel} labelLine={false}
            >
              {data.map((entry, index) => (
                <Cell key={index} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [
                `${value} (${data.find(d => d.name === name)?.percentage}%)`,
                name
              ]}
            />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      )}
    </Card>
  );
}

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const [importPage, setImportPage] = useState(1);
  const [hoursDates, setHoursDates] = useState([
    dayjs.utc().startOf('month'),
    dayjs.utc().endOf('month')
  ]);

  // Queries 
  const { data: stats } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => api.get('/dashboard/stats').then(r => r.data)
  });

  const { data: flagDist } = useQuery({
    queryKey: ['dashboard-flags'],
    queryFn: () => api.get('/dashboard/flag-distribution').then(r => r.data)
  });

  const { data: workerReg } = useQuery({
    queryKey: ['dashboard-workers'],
    queryFn: () => api.get('/dashboard/worker-registration').then(r => r.data)
  });

  const { data: hoursData } = useQuery({
    queryKey: ['dashboard-hours', hoursDates],
    queryFn:  () => {
      const from = hoursDates[0].format('YYYY-MM-DD');
      const to = hoursDates[1].format('YYYY-MM-DD');
      return api.get(`/dashboard/hours-breakdown?from=${from}&to=${to}`)
        .then(r => r.data);
    }
  });

  const { data: importHistory } = useQuery({
    queryKey: ['dashboard-imports', importPage],
    queryFn: () => api.get(`/dashboard/import-history?page=${importPage}`).then(r => r.data),
    placeholderData: keepPreviousData, // it keeps old rows while the next page loads
    enabled: isAdmin
  });

  const { data: recentActivity } = useQuery({
    queryKey: ['dashboard-activity'],
    queryFn: () => api.get('/dashboard/recent-activity').then(r => r.data),
    enabled: isAdmin
  });

  // Prepare chart data 
  const flagChartData = (flagDist || [])
    .filter(f => f.count > 0)
    .map(f => ({
      name: f.flag.replace(/_/g, ' '),
      value: f.count,
      percentage: f.percentage,
      color: flag_colors[f.flag] || '#999'
    }));

  const workerChartData = workerReg ? [
    {
      name: 'Registered',
      value: workerReg.registered,
      percentage: workerReg.registeredPct,
      color: '#52c41a'
    },
    {
      name: 'Unregistered',
      value: workerReg.unregistered,
      percentage: workerReg.unregisteredPct,
      color: '#ff4d4f'
    }
  ].filter(d => d.value > 0) : [];

  const hoursChartData = hoursData ? [
    {
      name: 'Regular',
      value: parseFloat(hoursData.regular),
      percentage: hoursData.total > 0
        ? parseFloat(((hoursData.regular / hoursData.total) * 100).toFixed(1)) : 0,
      color: hours_color.regular
    },
    {
      name: 'Overtime',
      value: parseFloat(hoursData.overtime),
      percentage: hoursData.total > 0
        ? parseFloat(((hoursData.overtime / hoursData.total) * 100).toFixed(1)) : 0,
      color: hours_color.overtime
    },
    {
      name: 'Night',
      value: parseFloat(hoursData.night),
      percentage: hoursData.total > 0
        ? parseFloat(((hoursData.night / hoursData.total) * 100).toFixed(1)) : 0,
      color: hours_color.night
    }
  ].filter(d => d.value > 0) : [];

  // Import history columns
  const importColumns = [
    {
      title: 'File', dataIndex: 'filename',
      render: v => <Text ellipsis style={{ maxWidth: 140 }}>{v}</Text>
    },
    {
      title: 'Imported At', dataIndex: 'importedAt', width: 140,
      render: v => dayjs.utc(v).format('YYYY-MM-DD HH:mm')
    },
    { title: 'By',  dataIndex: 'importedByName', width: 90 },
    { title: 'Rows',  dataIndex: 'totalRows', width: 60 },
    { title: 'Flagged',  dataIndex: 'flaggedRows', width: 70,
      render: v => v > 0
        ? <Tag color="orange">{v}</Tag>
        : <Tag color="green">{v}</Tag>
    },
    { title: 'Sessions', dataIndex: 'sessionCount', width: 75 }
  ];

  // Recent activity columns
  const activityColumns = [
    {
      title: 'When', dataIndex: 'changedAt', width: 140,
      render: v => dayjs.utc(v).format('YYYY-MM-DD HH:mm')
    },
    { title: 'User',   dataIndex: 'username',  width: 90 },
    {
      title: 'Action', dataIndex: 'action', width: 80,
      render: v => (
        <Tag color={
          v === 'CREATE' ? 'green' :
          v === 'UPDATE' ? 'blue'  : 'red'
        }>{v}</Tag>
      )
    },
    { title: 'Table',  dataIndex: 'tableName', width: 110 },
    { title: 'ID',     dataIndex: 'recordID',  width: 60 }
  ];

  // Render
  return (
    <div style={{ padding: 8 }}>
      <Title level={4} style={{ marginBottom: 24 }}>General Stats</Title>

      {/* Row 1 — Stat cards */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Active Employees"
              value={stats?.activeEmployees ?? '—'}
              prefix={<TeamOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Total Imports"
              value={stats?.totalImports ?? '—'}
              prefix={<ImportOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Sessions Processed"
              value={stats?.totalSessions ?? '—'}
              prefix={<TableOutlined />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Flagged Records"
              value={stats?.flaggedRecords ?? '—'}
              prefix={<WarningOutlined />}
              valueStyle={{
                color: (stats?.flaggedRecords ?? 0) > 0 ? '#ff4d4f' : '#52c41a'
              }}
            />
          </Card>
        </Col>
      </Row>

      {/* Row 2 — Flag distribution + Worker registration */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={12}>
          <DonutChart
            data={flagChartData}
            title="Time Log Flag Distribution"
          />
        </Col>
        <Col xs={24} lg={12}>
          <DonutChart
            data={workerChartData}
            title="Registered vs Unregistered Workers"
          />
        </Col>
      </Row>

      {/* Row 3 — Hours breakdown */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24}>
          <Card
            title="Hours Breakdown"
            extra={
              <RangePicker
                value={hoursDates}
                onChange={dates => dates && setHoursDates(dates)}
                allowClear={false}
              />
            }
          >
            <Row gutter={[16, 16]} align="middle">
              {/* Donut */}
              <Col xs={24} md={14}>
                {hoursChartData.length === 0 ? (
                  <div style={{
                    textAlign: 'center', color: '#999',
                    padding: 40
                  }}>
                    No session data for this period
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={330}>
                    <PieChart>
                      <Pie
                        data={hoursChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={80}
                        outerRadius={120}
                        paddingAngle={2}
                        dataKey="value"
                        label={renderCustomLabel}
                        labelLine={false}
                      >
                        {hoursChartData.map((entry, index) => (
                          <Cell key={index} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value, name) => [
                          `${decimalToHHMM(value)} (${
                            hoursChartData.find(d => d.name === name)?.percentage
                          }%)`,
                          name
                        ]}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </Col>

              {/* Summary totals */}
              <Col xs={24} md={10}>
                <div style={{ padding: '0 16px' }}>
                  {[
                    { label: 'Regular Hours', value: hoursData?.regular,  color: hours_color.regular },
                    { label: 'Overtime Hours', value: hoursData?.overtime, color: hours_color.overtime },
                    { label: 'Night Hours', value: hoursData?.night, color: hours_color.night },
                    { label: 'Total Hours', value: hoursData?.total, color: '#333', bold: true }
                  ].map(({ label, value, color, bold }) => (
                    <div key={label} style={{
                      display: 'flex', justifyContent: 'space-between',
                      alignItems: 'center', padding: '10px 0',
                      borderBottom: '1px solid #f0f0f0'
                    }}>
                      <Text style={{ color, fontWeight: bold ? 700 : 400 }}>
                        {label}
                      </Text>
                      <Text style={{ color, fontWeight: bold ? 700 : 400, fontSize: 16 }}>
                        {value !== undefined ? decimalToHHMM(value) : '—'}
                      </Text>
                    </div>
                  ))}
                </div>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>

      {/* Row 4 — Import history + Recent activity */}
    {isAdmin && (
      <Row gutter={[16, 16]}>
        <Col xs={24}>
          <Card title="Import History" extra={
            <Text type="secondary">{importHistory?.total ?? 0} imports</Text>
          }>
            <Table
              rowKey="importID"
              columns={importColumns}
              dataSource={importHistory?.rows}
              pagination={{
                current: importPage,
                pageSize: importHistory?.pageSize || 10,
                total: importHistory?.total || 0,
                showSizeChanger: false,
                onChange: setImportPage
              }}
              size="small"
              scroll={{ x: 600 }}
            />
          </Card>
        </Col>
        
        <Col xs={24}>
          <Card title="Recent Activity" extra={
            <Link to="/audit-logs">View all</Link>
          }>
            <Table
              rowKey="logID"
              columns={activityColumns}
              dataSource={recentActivity}
              pagination={false}
              size="small"
              scroll={{ x: 480 }}
            />
          </Card>
        </Col>
        
      </Row>
    )}
    </div>
  );
}