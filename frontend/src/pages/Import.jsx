import { useState } from 'react';
import { Upload, Button, message, Card, Statistic, Row, Col, Alert, Table, Tag } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

dayjs.extend(utc);

const { Dragger } = Upload;

const reason_labels = {
  duplicate: { text: 'Duplicate', color: 'gold' },
  overlap: { text: 'Overlap', color: 'red' },
  missing_check_in: { text: 'No check-in', color: 'default' }
};

const formatTime = (value) => (value ? dayjs.utc(value).format('YYYY-MM-DD HH:mm') : '—');

const rejectedColumns = [
  { title: 'Reader ID', dataIndex: 'readerID', width: 120 },
  { title: 'Check In',  dataIndex: 'check_in',  render: formatTime },
  { title: 'Check Out', dataIndex: 'check_out', render: formatTime },
  {
    title: 'Reason', dataIndex: 'reason',
    render: (reason) => {
      const label = reason_labels[reason] || { text: reason, color: 'default' };
      return <Tag color={label.color}>{label.text}</Tag>;
    }
  }
];

export default function Import() {
  const  { isAdmin } = useAuth();
  const [result,   setResult]   = useState(null);
  const [loading,  setLoading]  = useState(false);
  const [fileList, setFileList] = useState([]);

  const handleUpload = async () => {
    if (fileList.length === 0) {
      message.warning('Please select an Excel file first');
      return;
    }
    const formData = new FormData();
    formData.append('file', fileList[0]);
    setLoading(true);
    try {
      const res = await api.post('/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(res.data);
      message.success('Import completed');
      setFileList([]);
    } catch (err) {
      message.error(err.response?.data?.error || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  if (!isAdmin) {
    return (
      <div style={{ textAlign: 'center', padding: 48, color: '#999'}}>
        You do not have permission to import data.
        Only administrators can perform this action.
      </div>
    );
  }
  return (
    <>
      <Dragger
        accept=".xlsx"
        beforeUpload={(file) => { setFileList([file]); return false; }}
        fileList={fileList}
        onRemove={() => setFileList([])}
        style={{ marginBottom: 24 }}
      >
        <p className="ant-upload-drag-icon"><InboxOutlined /></p>
        <p className="ant-upload-text">Click or drag Excel file here</p>
        <p className="ant-upload-hint">Supports .xlsx files from card reader export</p>
      </Dragger>

      <Button type="primary" onClick={handleUpload}
        loading={loading} style={{ marginBottom: 24 }}>
        Start Import
      </Button>

      {result && (
        <>
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col span={4}>
              <Card><Statistic title="Rows Imported"
                value={result.imported} valueStyle={{ color: '#3f8600' }} /></Card>
            </Col>
            <Col span={4}>
              <Card><Statistic title="Sessions Created"
                value={result.sessions} valueStyle={{ color: '#1677ff' }} /></Card>
            </Col>
            <Col span={4}>
              <Card><Statistic title="Skipped"
                value={result.skipped} valueStyle={{ color: '#faad14' }} /></Card>
            </Col>
            <Col span={4}>
              <Card><Statistic title="Duplicates"
                value={result.duplicates || 0}
                valueStyle={{ color: result.duplicates ? '#faad14' : '#3f8600' }} /></Card>
            </Col>
            <Col span={4}>
              <Card><Statistic title="Overlaps"
                value={result.overlaps || 0}
                valueStyle={{ color: result.overlaps ? '#cf1322' : '#3f8600' }} /></Card>
            </Col>
            <Col span={4}>
              <Card><Statistic title="Errors"
                value={result.errors?.length || 0}
                valueStyle={{ color: result.errors?.length ? '#cf1322' : '#3f8600' }} /></Card>
            </Col>
          </Row>

          {result.errors?.length > 0 && (
            <Alert type="warning" message="Unrecognised Reader IDs"
              description={result.errors.join(', ')} showIcon style={{ marginBottom: 16 }} />
          )}

          {result.rejected?.length > 0 && (
            <>
              <Alert type="info" showIcon style={{ marginBottom: 12 }}
                message={`${result.rejected.length} row(s) were not imported`}
                description="Duplicates and overlapping times are rejected so the same hours are never paid twice. Nothing was saved for these rows." />
              <Table
                size="small"
                rowKey={(row) => `${row.readerID}-${row.check_in}-${row.check_out}-${row.reason}`}
                columns={rejectedColumns}
                dataSource={result.rejected}
                pagination={{ pageSize: 10, hideOnSinglePage: true }}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
