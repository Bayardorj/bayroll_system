import { useState } from 'react';
import { DatePicker, Button, Select, Table, Card,
     Row, Col, Statistic, message, Space, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { DownloadOutlined, SearchOutlined } from '@ant-design/icons';
import { decimalToHHMM } from '../utils/timeFormat';
import api from '../api';

const { RangePicker } = DatePicker;

export default function Payroll() {
    const [dates, setDates] = useState(null);
    const [employeeID, setEmployeeID] = useState(null);
    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);

    const { data: employees } = useQuery({
        queryKey: ['employees'],
        queryFn: () => api.get('/employees').then(r => r.data)
    });

    const handleCalculate = async () => {
  if (!dates) return message.warning('Select a date range');
  const from = dates[0].format('YYYY-MM-DD');
  const to   = dates[1].format('YYYY-MM-DD');
  setLoading(true);
  try {
    if (employeeID) {
      // Single employee — response is one object
      const res = await api.get(`/payroll/${employeeID}?from=${from}&to=${to}`);
      setResults([res.data]);
    } else {
      // All employees — response is { results: [], errors: [] }
      const res = await api.get(`/payroll?from=${from}&to=${to}`);
      setResults(res.data.results || []);
      if (res.data.errors?.length > 0) {
        message.warning(`${res.data.errors.length} employee(s) could not be calculated`);
        console.warn('Payroll errors:', res.data.errors);
      }
      if ((res.data.results || []).length === 0) {
        message.info('No sessions found for this period');
      }
    }
  } catch (err) {
    message.error(err.response?.data?.error || 'Calculation failed');
  } finally {
    setLoading(false);
  }
};

    const handleExport = async () => {
        if (!dates) return message.warning('Select a date range');
        const from = dates[0].format('YYYY-MM-DD');
        const to = dates[1].format('YYYY-MM-DD');
        try {
            const res = await api.get(
                `/payroll/export/excel?from=${from}&to=${to}`,
                { responseType: 'blob'}
            );
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `payroll_${from}_${to}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            message.success('Export downloaded');
        } catch {
            message.error('Export failed');
        }
    };

    // Summary totals across all results
    const totals = results.reduce((acc, r) => ({
        grossPay: acc.grossPay + r.pay.grossPay,
        regular: acc.regular + r.hours.regular,
        overtime: acc.overtime + r.hours.overtime + r.hours.weeklyOT,
        night: acc.night + r.hours.night,
        holiday: acc.holiday + (r.hours.holiday || 0)
    }), { grossPay: 0, regular: 0, overtime: 0, night: 0 });

    const columns = [
    { title: 'Employee', render: (_, r) => r.employee.name, width: 160 },
    { title: 'Reader ID', render: (_, r) => r.employee.readerID, width: 100 },
    { title: 'Regular', render: (_, r) =>
      decimalToHHMM(r.hours.regular), width: 90 },
    { title: 'Overtime', render: (_, r) =>
      decimalToHHMM(r.hours.overtime + r.hours.weeklyOT), width: 90 },
    { title: 'Night', render: (_, r) =>
      decimalToHHMM(r.hours.night), width: 80 },
    { title: 'Regular Pay', render: (_, r) =>
      `€${r.pay.regularPay.toFixed(2)}`, width: 110 },
    { title: 'OT Pay', render: (_, r) =>
      `€${r.pay.overtimePay.toFixed(2)}`, width: 100 },
    { title: 'Night Suppl.',render: (_, r) =>
      `€${r.pay.nightSupplement.toFixed(2)}`, width: 100 },
    { title: 'Holiday Suppl.', render: (_, r) =>
      `€${(r.pay.holidaySupplement || 0).toFixed(2)}`, width: 100 },
    { title: 'Gross Pay', render: (_, r) =>
      <b style={{ color: '#389e0d' }}>
        €{r.pay.grossPay.toFixed(2)}
      </b>, width: 110 },
    { title: 'Sessions', render: (_, r) =>
      <Tag>{r.sessionCount}</Tag>, width: 80 }
  ];

  return (
    <>
      {/* Controls */}
      <Space wrap style={{ marginBottom: 24 }}>
        <RangePicker onChange={setDates} />
        <Select
          allowClear
          placeholder="All employees"
          style={{ width: 200 }}
          onChange={setEmployeeID}
          options={(employees || []).map(e => ({
            value: e.employeeID,
            label: `${e.name} ${e.surname}`
          }))}
        />
        <Button type="primary" icon={<SearchOutlined />}
          onClick={handleCalculate} loading={loading}>
          Calculate
        </Button>
        <Button icon={<DownloadOutlined />}
          onClick={handleExport} disabled={results.length === 0}>
          Export Excel
        </Button>
      </Space>

      {/* Summary cards */}
      {results.length > 0 && (
        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          <Col xs={24} sm={12} md={6}>
            <Card style={{ height: '100%' }}>
              <Statistic title="Total Gross Pay"
                value={`€${totals.grossPay.toFixed(2)}`}
                valueStyle={{ color: '#389e0d' }} />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card style={{ height: '100%' }}>
              <Statistic title="Total Regular Hours"
                value={decimalToHHMM(totals.regular)} />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card style={{ height: '100%' }}>
              <Statistic title="Total Overtime Hours"
                value={decimalToHHMM(totals.overtime)}
                valueStyle={{ color: '#faad14' }} />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card style={{ height: '100%' }}>
              <Statistic title="Total Night Hours"
                value={decimalToHHMM(totals.night)}
                valueStyle={{ color: '#722ed1' }} />
            </Card>
          </Col>
        </Row>
      )}

      {/* Results table */}
      {results.length > 0 && (
        <Table
          rowKey={(r) => r.employee.employeeID}
          columns={columns}
          dataSource={results}
          pagination={false}
          scroll={{ x: 1250 }}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={2}>
                <b>Totals</b>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={2}>
                {decimalToHHMM(totals.regular)}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={3}>
                {decimalToHHMM(totals.overtime)}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={4}>
                {decimalToHHMM(totals.night)}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={5}>
                {decimalToHHMM(totals.holiday)}
              </Table.Summary.Cell>
              <Table.Summary.Cell index={6} colSpan={4} />
              <Table.Summary.Cell index={10}>
                <b style={{ color: '#389e0d' }}>
                  €{totals.grossPay.toFixed(2)}
                </b>
              </Table.Summary.Cell>
            </Table.Summary.Row>
          )}
        />
      )}
    </>
  );

}
