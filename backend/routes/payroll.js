const router = require('express').Router();
const { calculatePayroll } = require('../services/payrollService');
const { Employee } = require('../models');
const ExcelJS = require('exceljs');

// Single employee payroll
router.get('/:employeeID', async (req, res) => {
    try {
        const { from, to } = req.query;
        if (!from || !to)
            return res.status(400).json({ error: 'from and to dates required' });
        const result = await calculatePayroll(req.params.employeeID, from, to);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// All employees payroll for a period
router.get('/', async (req, res) => {
  try {
    const { from, to } = req.query;
    if (!from || !to)
      return res.status(400).json({ error: 'from and to dates required' });

    const employees = await Employee.findAll();

    if (employees.length === 0)
      return res.json([]);

    // Run calculations and collect both results and errors
    const results = await Promise.allSettled(
      employees.map(e => calculatePayroll(e.employeeID, from, to))
    );

    const successful = results
      .filter(r => r.status === 'fulfilled')
      .map(r => r.value);

    const failed = results
      .filter(r => r.status === 'rejected')
      .map(r => r.reason.message);

    res.json({ results: successful, errors: failed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Export to Excel
router.get('/export/excel', async (req, res) => {
    try {
        const { from, to } = req.query;
        const employees = await Employee.findAll();
        const results = await Promise.all(
            employees.map(e => calculatePayroll(e.employeeID, from, to).catch(() => null))
        );
        const valid = results.filter(Boolean);

        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Payroll');

        ws.columns = [
            { header: 'Employee',        key: 'name',        width: 25 },
            { header: 'Reader ID',       key: 'readerID',    width: 12 },
            { header: 'Regular (h)',     key: 'regular',     width: 14 },
            { header: 'Overtime (h)',    key: 'overtime',    width: 14 },
            { header: 'Night (h)',       key: 'night',       width: 12 },
            { header: 'Regular Pay',     key: 'regularPay',  width: 14 },
            { header: 'Overtime Pay',    key: 'overtimePay', width: 14 },
            { header: 'Night Suppl.',    key: 'nightSuppl',  width: 14 },
            { header: 'Holiday Suppl.',  key: 'holidaySuppl',  width: 14 },
            { header: 'Gross Pay',       key: 'grossPay',    width: 14 }
        ];

        valid.forEach(r => {
            ws.addRow({
                name: r.employee.name,
                readerID: r.employee.readerID,
                regular: r.hours.regular.toFixed(2),
                overtime: (r.hours.overtime + r.hours.weeklyOT).toFixed(2),
                night: r.hours.night.toFixed(2),
                regularPay: r.pay.regularPay,
                overtimePay: r.pay.overtimePay,
                nightSuppl : r.pay.nightSupplement,
                holidaySuppl: r.pay.holidaySupplement,
                grossPay: r.pay.grossPay
            });
        });

        // Style header row
        ws.getRow(1).font = { bold: true };

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename=payroll_${from}_${to}.xlsx`);
        await wb.xlsx.write(res);
        res.end();
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;