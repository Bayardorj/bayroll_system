import { useState } from 'react';
import { Table, Select, Button, Space, Popover, Checkbox, Tag, Modal,
  Input, Alert, DatePicker, Badge, Divider, Spin, Dropdown, message } from 'antd';
import { FilterOutlined, SettingOutlined, SaveOutlined, ArrowUpOutlined,
  ArrowDownOutlined, DeleteOutlined, EditOutlined, PlusOutlined, UndoOutlined, DownloadOutlined } from '@ant-design/icons';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import api from '../api';
import { useAuth } from '../hooks/useAuth';
import { decimalToHHMM, hhmmToDecimal, isValidHHMM } from '../utils/timeFormat';

dayjs.extend(utc);

// constant variables
const default_page_size = 20;
const operator_labels = {
  eq:       'equals',
  contains: 'contains',
  gte:      'at least',
  lte:      'at most',
  between:  'between',
  in:       'is one of'
};

const flag_colors = {
  valid:            'green',
  zero_duration:    'orange',
  missing_checkout: 'red',
  long_shift:       'volcano',
  flagged:          'purple'
};

// helper functions 
const isBlank = (value) => value === null || value === undefined || value === '';

// A filter row the user left empty is ignored when applying
function isFilterEmpty(filter) {
  if (filter.op === 'between') {
    return !Array.isArray(filter.value) || filter.value.every(isBlank);
  }
  if (filter.op === 'in') {
    return !Array.isArray(filter.value) || filter.value.length === 0;
  }
  return isBlank(filter.value);
}

// The value a new, still-empty filter starts with
function emptyValueFor(operator, field) {
  if (operator === 'between') return [null, null];
  if (operator === 'in') return [];
  if (operator === 'eq' && field.type === 'boolean') return true;
  return null;
}

// The view a user gets when no template is selected
function standardConfig(fieldInfo) {
  return {
    columns: [...fieldInfo.defaultColumns],
    filters: {},
    sort:    { ...fieldInfo.defaultSort }
  };
}

// JSON text with sorted keys, used to check whether user did action
function stableStringify(value) {
  return JSON.stringify(value, (key, item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return Object.keys(item).sort().reduce((sorted, name) => {
        sorted[name] = item[name];
        return sorted;
      }, {});
    }
    return item;
  });
}

// it shows how one value is shown in a table cell
function renderCellValue(field, value) {
  if (value === null || value === undefined) return '—';

  switch (field.type) {
    case 'datetime':
      return dayjs.utc(value).format('YYYY-MM-DD HH:mm:ss');
    case 'hours':
      return decimalToHHMM(value);
    case 'boolean':
      return value ? <Tag color="red">Yes</Tag> : <Tag>No</Tag>;
    case 'enum':
      return <Tag color={flag_colors[value] || 'default'}>
        {String(value).replace(/_/g, ' ')}
      </Tag>;
    default:
      return String(value);
  }
}

// when user types hour with HH:MM format, the filter stores decimal hours
function HoursInput({ value, onChange, placeholder }) {
  const [text, setText] = useState(isBlank(value) ? '' : decimalToHHMM(value));

  function handleChange(event) {
    const newText = event.target.value;
    setText(newText);

    if (newText === '') {
      onChange(null);
    } else if (isValidHHMM(newText)) {
      onChange(hhmmToDecimal(newText));
    }
  }
  return (
    <Input
      value={text}
      onChange={handleChange}
      placeholder={placeholder || 'HH:MM'}
      style={{ width: 90 }}
      status={text !== '' && !isValidHHMM(text) ? 'error' : undefined}
    />
  );
}

// this function filter input's value 
function FilterValueInput({ field, filter, lookups, onChange }) {
  const { op, value } = filter;

  if (op === 'between') {
    const [from, to] = Array.isArray(value) ? value : [null, null];

    if (field.type === 'hours') {
      return (
        <Space>
          <HoursInput value={from} placeholder="from" onChange={newFrom => onChange([newFrom, to])} />
          <span>to</span>
          <HoursInput value={to} placeholder="to" onChange={newTo => onChange([from, newTo])} />
        </Space>
      );
    }

    // date and datetime fields. a from-to date range
    return (
      <DatePicker.RangePicker
        allowEmpty={[true, true]}
        value={[from ? dayjs(from) : null, to ? dayjs(to) : null]}
        onChange={dates => onChange([
          dates && dates[0] ? dates[0].format('YYYY-MM-DD') : null,
          dates && dates[1] ? dates[1].format('YYYY-MM-DD') : null
        ])}
      />
    );
  }

  if (op === 'gte' || op === 'lte') {
    return <HoursInput value={value} onChange={onChange} />;
  }

  if (op === 'in') {
    let options = [];
    if (field.options) {
      options = field.options.map(item => ({ value: item, label: item.replace(/_/g, ' ') }));
    } else if (field.type === 'employee') {
      options = lookups.employees;
    } else if (field.type === 'schedule') {
      options = lookups.schedules;
    }

    return (
      <Select
        mode="multiple"
        style={{ minWidth: 260 }}
        value={value}
        options={options}
        optionFilterProp="label"
        placeholder="Select..."
        onChange={onChange}
      />
    );
  }

  if (op === 'eq' && field.type === 'boolean') {
    return (
      <Select
        value={value}
        style={{ width: 100 }}
        options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]}
        onChange={onChange}
      />
    );
  }

  // 'contains' and 'eq' on text
  return (
    <Input
      value={value ?? ''}
      placeholder="Type a value"
      onChange={event => onChange(event.target.value)}
    />
  );
}

// One row in the filter panel
function FilterRow({ field, filter, lookups, onChange, onRemove }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12 }}>
      <div style={{ width: 120, fontWeight: 500 }}>{field.label}</div>

      {field.ops.length > 1 ? (
        <Select
          value={filter.op}
          style={{ width: 120 }}
          options={field.ops.map(op => ({ value: op, label: operator_labels[op] }))}
          onChange={op => onChange({ op, value: emptyValueFor(op, field) })}
        />
      ) : (
        <Tag>{operator_labels[filter.op]}</Tag>
      )}

      <div style={{ flex: 1 }}>
        <FilterValueInput
          key={filter.op}
          field={field}
          filter={filter}
          lookups={lookups}
          onChange={value => onChange({ ...filter, value })}
        />
      </div>

      <Button icon={<DeleteOutlined />} size="small" danger onClick={onRemove} />
    </div>
  );
}

// this function show/hide columns and change their order
function ColumnChooser({ fields, columns, onChange }) {
  const labelOf = (key) => fields.find(field => field.key === key)?.label || key;
  const hiddenFields = fields.filter(field => !columns.includes(field.key));

  function move(index, step) {
    const reordered = [...columns];
    const target = index + step;
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    onChange(reordered);
  }

  return (
    <div style={{ width: 280 }}>
      <div style={{ fontWeight: 500, marginBottom: 8 }}>Shown columns (in order)</div>

      {columns.map((key, index) => (
        <div key={key} style={{
          display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', marginBottom: 6
        }}>
          <Checkbox
            checked
            disabled={columns.length === 1}
            onChange={() => onChange(columns.filter(item => item !== key))}
          >
            {labelOf(key)}
          </Checkbox>
          <Space size={4}>
            <Button size="small" icon={<ArrowUpOutlined />}
              disabled={index === 0} onClick={() => move(index, -1)} />
            <Button size="small" icon={<ArrowDownOutlined />}
              disabled={index === columns.length - 1} onClick={() => move(index, 1)} />
          </Space>
        </div>
      ))}

      {hiddenFields.length > 0 && (
        <>
          <Divider style={{ margin: '12px 0' }} />
          <div style={{ fontWeight: 500, marginBottom: 8 }}>Hidden columns</div>
          {hiddenFields.map(field => (
            <div key={field.key} style={{ marginBottom: 6 }}>
              <Checkbox checked={false} onChange={() => onChange([...columns, field.key])}>
                {field.label}
              </Checkbox>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// main function
// outer part loads what is needed to start, then renders the real component
export default function ViewTable({ source, actionsColumn }) {
  const { data: fieldInfo } = useQuery({
    queryKey: ['view-fields', source],
    queryFn:  () => api.get(`/views/${source}/fields`).then(r => r.data),
    staleTime: Infinity
  });

  const { data: templateData, refetch: refetchTemplates } = useQuery({
    queryKey: ['view-templates', source],
    queryFn:  () => api.get('/view-templates', { params: { source } }).then(r => r.data)
  });

  if (!fieldInfo || !templateData) {
    return <div style={{ textAlign: 'center', padding: 48 }}><Spin /></div>;
  }

  return (
    <ViewTableContent
      key={source}
      source={source}
      actionsColumn={actionsColumn}
      fieldInfo={fieldInfo}
      templateData={templateData}
      refetchTemplates={refetchTemplates}
    />
  );
}

// it decides which view opens first such as the last used template, or the standard view
function findInitialView(fieldInfo, templateData) {
  const lastTemplate = templateData.templates.find(
    template => template.templateID === templateData.lastTemplateID
  );

  return lastTemplate
    ? { templateID: lastTemplate.templateID, config: lastTemplate.config }
    : { templateID: null, config: standardConfig(fieldInfo) };
}

// inner part only mounts after the data above is ready
function ViewTableContent({ source, actionsColumn, fieldInfo, templateData, refetchTemplates }) {
  const { isAdmin } = useAuth();

  // starting view is worked out once, when this component first mounts
  const [initialView] = useState(() => findInitialView(fieldInfo, templateData));

  const [config, setConfig]                         = useState(initialView.config);
  const [draftFilters, setDraftFilters]             = useState(initialView.config.filters);
  const [configVersion, setConfigVersion]           = useState(0);
  const [selectedTemplateID, setSelectedTemplateID] = useState(initialView.templateID);
  const [page, setPage]                             = useState(1);
  const [pageSize, setPageSize]                     = useState(default_page_size);
  const [filtersOpen, setFiltersOpen]               = useState(false);
  const [nameMode, setNameMode]                     = useState(null);   // 'new' | 'rename' | null
  const [nameInput, setNameInput]                   = useState('');
  const [shareWithEveryone, setShareWithEveryone]   = useState(false);
  const [exporting, setExporting] = useState(false);

  const { data: employees } = useQuery({
    queryKey: ['employees'],
    queryFn:  () => api.get('/employees').then(r => r.data),
    enabled:  source === 'work_sessions'
  });

  const { data: schedules } = useQuery({
    queryKey: ['work-schedules'],
    queryFn:  () => api.get('/work-schedules').then(r => r.data),
    enabled:  source === 'work_sessions'
  });

  const { data: result, isFetching, error: queryError } = useQuery({
    queryKey: ['view-data', source, config.filters, config.sort, page, pageSize],
    placeholderData: keepPreviousData,
    queryFn: () => api.post(`/views/${source}/query`, {
      columns:  config.columns,
      filters:  config.filters,
      sort:     config.sort,
      page,
      pageSize
    }).then(r => r.data)
  });

  // when a template is selected or reset, it replaces the whole view 
  function replaceConfig(newConfig) {
    setConfig(newConfig);
    setDraftFilters(newConfig.filters);
    setConfigVersion(version => version + 1);
    setPage(1);
  }

  // values used by the screen 
  const templates = templateData.templates;
  const selectedTemplate = templates.find(t => t.templateID === selectedTemplateID) || null;
  const savedConfig      = selectedTemplate ? selectedTemplate.config : standardConfig(fieldInfo);
  const isModified       = stableStringify(config) !== stableStringify(savedConfig);
  const canSaveChanges   = selectedTemplate && selectedTemplate.canEdit && isModified;

  const fieldsByKey = Object.fromEntries(fieldInfo.fields.map(field => [field.key, field]));
  const filterableFields = fieldInfo.fields.filter(field => field.ops.length > 0);
  const unusedFilterFields = filterableFields.filter(field => !draftFilters[field.key]);

  const lookups = {
    employees: (employees || []).map(e => ({ value: e.employeeID, label: `${e.name} ${e.surname}` })),
    schedules: (schedules || []).map(s => ({ value: s.scheduleID, label: s.name }))
  };

  const templateOptions = [
    { value: 'standard', label: 'Standard view' },
    {
      label: 'Shared templates',
      options: templates.filter(t => t.isShared)
        .map(t => ({ value: t.templateID, label: t.name }))
    },
    {
      label: 'My templates',
      options: templates.filter(t => !t.isShared)
        .map(t => ({ value: t.templateID, label: t.name }))
    }
  ];

  const warnings = [...new Set([
    ...(selectedTemplate?.warnings || []),
    ...(result?.warnings || [])
  ])];

  // template actions
  async function handleSelectTemplate(templateID) {      // null = standard view
    setSelectedTemplateID(templateID);

    const template = templates.find(t => t.templateID === templateID);
    replaceConfig(template ? template.config : standardConfig(fieldInfo));

    try {
      await api.put('/view-templates/last', { source, templateID });
    } catch {
      // remembering the choice is not critical
    }
  }

  function resetToSaved() {
    replaceConfig(savedConfig);
  }

  async function saveChanges() {
    try {
      await api.put(`/view-templates/${selectedTemplateID}`, { config });
      await refetchTemplates();
      message.success('Template saved');
    } catch (err) {
      message.error(err.response?.data?.error || 'Could not save the template');
    }
  }

  function openNameModal(mode) {
    setNameMode(mode);
    setNameInput(mode === 'rename' ? selectedTemplate.name : '');
    setShareWithEveryone(false);
  }

  async function submitName() {
    const name = nameInput.trim();
    if (!name) {
      message.warning('Enter a name');
      return;
    }

    try {
      if (nameMode === 'new') {
        const response = await api.post('/view-templates', {
          name,
          source,
          isShared: isAdmin && shareWithEveryone,
          config
        });
        await refetchTemplates();
        setSelectedTemplateID(response.data.templateID);
        message.success('Template saved');
      } else {
        await api.put(`/view-templates/${selectedTemplateID}`, { name });
        await refetchTemplates();
        message.success('Template renamed');
      }
      setNameMode(null);
    } catch (err) {
      message.error(err.response?.data?.error || 'Could not save the template');
    }
  }

  function confirmDelete() {
    Modal.confirm({
      title: `Delete "${selectedTemplate.name}"?`,
      content: 'This cannot be undone.',
      okText: 'Delete',
      okType: 'danger',
      onOk: async () => {
        try {
          await api.delete(`/view-templates/${selectedTemplateID}`);
          setSelectedTemplateID(null);
          replaceConfig(standardConfig(fieldInfo));
          await refetchTemplates();
          message.success('Template deleted');
        } catch (err) {
          message.error(err.response?.data?.error || 'Could not delete the template');
        }
      }
    });
  }

  // filter panel actions 
  function addFilter(fieldKey) {
    const field = fieldsByKey[fieldKey];
    const operator = field.ops[0];
    setDraftFilters(previous => ({
      ...previous,
      [fieldKey]: { op: operator, value: emptyValueFor(operator, field) }
    }));
  }

  function removeFilter(fieldKey) {
    setDraftFilters(previous => {
      const rest = { ...previous };
      delete rest[fieldKey];
      return rest;
    });
  }

  function applyFilters() {
    const cleaned = {};
    Object.entries(draftFilters).forEach(([key, filter]) => {
      if (!isFilterEmpty(filter)) cleaned[key] = filter;
    });

    setConfig(previous => ({ ...previous, filters: cleaned }));
    setDraftFilters(cleaned);
    setPage(1);
    setFiltersOpen(false);
  }

  function clearFilters() {
    setConfig(previous => ({ ...previous, filters: {} }));
    setDraftFilters({});
    setConfigVersion(version => version + 1);
    setPage(1);
    setFiltersOpen(false);
  }

  function cancelFilters() {
    setDraftFilters(config.filters);
    setConfigVersion(version => version + 1);
    setFiltersOpen(false);
  }

  async function exportView(format) {
  setExporting(true);
  try {
    const response = await api.post(
      `/views/${source}/export`,
      {
        columns: config.columns,
        filters: config.filters,
        sort:    config.sort,
        format
      },
      { responseType: 'blob' }
    );

    // Download the file through a temporary link
    const fileName = `${source}_${dayjs().format('YYYY-MM-DD')}.${format}`;
    const url  = window.URL.createObjectURL(response.data);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    // Because of responseType 'blob', an error message arrives as a blob too
    let text = 'Export failed';
    try {
      const body = JSON.parse(await err.response.data.text());
      text = body.error || text;
    } catch {
      // keep the general message
    }
    message.error(text);
  } finally {
    setExporting(false);
  }
}

  // Table 
  const tableColumns = config.columns
    .filter(key => fieldsByKey[key])
    .map(key => {
      const field = fieldsByKey[key];
      return {
        title:      field.label,
        dataIndex:  key,
        key,
        sorter:     field.sortable,
        sortOrder:  config.sort.field === key
          ? (config.sort.direction === 'ASC' ? 'ascend' : 'descend')
          : null,
        sortDirections: ['ascend', 'descend'],
        render: value => renderCellValue(field, value)
      };
    });

  if (actionsColumn) tableColumns.push(actionsColumn);

  function handleTableChange(pagination, _filters, sorter, extra) {
    if (extra.action === 'paginate') {
      setPage(pagination.current);
      setPageSize(pagination.pageSize);
    }
    if (extra.action === 'sort' && sorter.field && sorter.order) {
      setConfig(previous => ({
        ...previous,
        sort: {
          field: sorter.field,
          direction: sorter.order === 'ascend' ? 'ASC' : 'DESC'
        }
      }));
      setPage(1);
    }
  }
  return (
    <>
      {/* Row 1: templates */}
      <Space wrap style={{ marginBottom: 12 }}>
        <Select
          style={{ width: 260 }}
          value={selectedTemplateID ?? 'standard'}
          options={templateOptions}
          onChange={value => handleSelectTemplate(value === 'standard' ? null : value)}
        />
        {isModified && <Tag color="gold">modified</Tag>}
        {canSaveChanges && (
          <Button type="primary" icon={<SaveOutlined />} onClick={saveChanges}>Save</Button>
        )}
        <Button icon={<PlusOutlined />} onClick={() => openNameModal('new')}>Save as new</Button>
        {selectedTemplate?.canEdit && (
          <Button icon={<EditOutlined />} onClick={() => openNameModal('rename')}>Rename</Button>
        )}
        {selectedTemplate?.canEdit && (
          <Button danger icon={<DeleteOutlined />} onClick={confirmDelete}>Delete</Button>
        )}
        {isModified && (
          <Button icon={<UndoOutlined />} onClick={resetToSaved}>Reset</Button>
        )}
      </Space>

      {/* Row 2: columns and filters */}
      <Space wrap style={{ marginBottom: 12 }}>
        <Popover
          trigger="click"
          placement="bottomLeft"
          content={
            <ColumnChooser
              fields={fieldInfo.fields}
              columns={config.columns}
              onChange={columns => setConfig(previous => ({ ...previous, columns }))}
            />
          }
        >
          <Button icon={<SettingOutlined />}>Columns</Button>
        </Popover>

        <Badge count={Object.keys(config.filters).length} size="small">
          <Button icon={<FilterOutlined />} onClick={() => setFiltersOpen(true)}>Filters</Button>
        </Badge>

        {isFetching && <Spin size="small" />}
      </Space>

      {warnings.length > 0 && (
        <Alert
          type="warning" showIcon closable style={{ marginBottom: 12 }}
          message="Some parts of this view were skipped"
          description={warnings.map(text => <div key={text}>{text}</div>)}
        />
      )}

      {queryError && (
        <Alert
          type="error" showIcon style={{ marginBottom: 12 }}
          message={queryError.response?.data?.error || 'Could not load the data'}
        />
      )}

      <Table
        rowKey={row => source === 'time_logs' ? row.time_logID : row.sessionID}
        columns={tableColumns}
        dataSource={result?.rows || []}
        loading={isFetching}
        onChange={handleTableChange}
        scroll={{ x: 'max-content' }}
        pagination={{
          current: page,
          pageSize,
          total: result?.total || 0,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50, 100],
          showTotal: total => `${total} rows`
        }}
      />

      {/* Filters */}
      <Modal
        title="Filters"
        open={filtersOpen}
        width={720}
        onCancel={cancelFilters}
        footer={[
          <Button key="clear" onClick={clearFilters}>Clear all</Button>,
          <Button key="cancel" onClick={cancelFilters}>Cancel</Button>,
          <Button key="apply" type="primary" onClick={applyFilters}>Apply</Button>
        ]}
      >
        <div key={configVersion}>
          {Object.keys(draftFilters).length === 0 && (
            <div style={{ color: '#999', marginBottom: 12 }}>No filters yet.</div>
          )}

          {Object.entries(draftFilters).map(([fieldKey, filter]) => (
            <FilterRow
              key={fieldKey}
              field={fieldsByKey[fieldKey]}
              filter={filter}
              lookups={lookups}
              onChange={newFilter => setDraftFilters(previous => ({ ...previous, [fieldKey]: newFilter }))}
              onRemove={() => removeFilter(fieldKey)}
            />
          ))}

          {unusedFilterFields.length > 0 && (
            <Select
              style={{ width: 220 }}
              placeholder="Add filter..."
              value={null}
              options={unusedFilterFields.map(field => ({ value: field.key, label: field.label }))}
              onChange={addFilter}
            />
          )}
        </div>
      </Modal>
      <Dropdown
        menu={{
          items: [
            { key: 'xlsx', label: 'Excel (.xlsx)' },
            { key: 'csv',  label: 'CSV (.csv)' }
          ],
          onClick: ({ key }) => exportView(key)
        }}
      >
        <Button
          icon={<DownloadOutlined />}
          loading={exporting}
          disabled={!result || result.total === 0}
        >
          Export
        </Button>
      </Dropdown>
    

      {/* Name for save-as-new and rename */}
      <Modal
        title={nameMode === 'rename' ? 'Rename template' : 'Save as new template'}
        open={nameMode !== null}
        okText="Save"
        onOk={submitName}
        onCancel={() => setNameMode(null)}
      >
        <Input
          value={nameInput}
          maxLength={100}
          placeholder="Template name"
          onChange={event => setNameInput(event.target.value)}
          onPressEnter={submitName}
        />
        {nameMode === 'new' && isAdmin && (
          <Checkbox
            style={{ marginTop: 12 }}
            checked={shareWithEveryone}
            onChange={event => setShareWithEveryone(event.target.checked)}
          >
            Share with all users
          </Checkbox>
        )}
      </Modal>
    </>
  );
}