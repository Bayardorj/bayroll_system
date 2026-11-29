import { useState } from 'react';
import { Upload, Button, message, Card, Statistic, Row, Col, Alert } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import api from '../api';
import { useAuth } from '../hooks/useAuth';

const { Dragger } = Upload;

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
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={6}>
              <Card><Statistic title="Rows Imported"
                value={result.imported} valueStyle={{ color: '#3f8600' }} /></Card>
            </Col>
            <Col span={6}>
              <Card><Statistic title="Sessions Created"
                value={result.sessions} valueStyle={{ color: '#1677ff' }} /></Card>
            </Col>
            <Col span={6}>
              <Card><Statistic title="Skipped"
                value={result.skipped} valueStyle={{ color: '#faad14' }} /></Card>
            </Col>
            <Col span={6}>
              <Card><Statistic title="Errors"
                value={result.errors?.length || 0}
                valueStyle={{ color: result.errors?.length ? '#cf1322' : '#3f8600' }} /></Card>
            </Col>
          </Row>
          {result.errors?.length > 0 && (
            <Alert type="warning" message="Unrecognised Reader IDs"
              description={result.errors.join(', ')} showIcon />
          )}
        </>
      )}
    </>
  );
}