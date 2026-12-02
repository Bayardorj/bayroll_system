import { defineConfig } from 'cypress';
import mysql from 'mysql2/promise';

const testReaderID = 'emp101';

export default defineConfig({
  expose: {
    testReaderID,
    routes: {
      login: '/login',
      import: '/import',
      timeLogs: '/time-logs',
      payroll: '/payroll',
      auditLogs: '/audit-logs'
    },
    payrollPeriod: { from: '2026-11-16', to: '2026-11-29' },
    expectedHours: { regular: '08:00', overtime: '05:00', night: '01:00' }
  },
  e2e: {
    baseUrl: 'http://localhost:5173',
    video: false,
    defaultCommandTimeout: 8000,
    setupNodeEvents(on, config) {
      on('task', {
        async resetTestData() {
          const db = await mysql.createConnection(config.env.db);
          await db.execute(
            `DELETE ws FROM work_sessions ws
               JOIN employees e ON e.employeeID = ws.employeeID
              WHERE e.readerID = ?`, [testReaderID]);
          await db.execute('DELETE FROM time_logs WHERE readerID = ?', [testReaderID]);
          await db.end();
          return null;
        }
      });
      return config;
    }
  }
});
