# Project Title: DEVELOPMENT OF AN AUTOMATED EMPLOYEE WORKING TIME ACCOUNTING AND ANALYSIS SYSTEM

Bachelor Thesis Project - VILNIUS UNIVERSITY SIAULIAI ACADEMY
Author: D.Bayardorj
Supervisor: Asist. dr. Donatas Dervinis
--- 
## Overview
The project concentrates on automating employee working time accounting and analysis
systems. Its main goal was to develop an efficient software solution that offers users to utilize a unified system for time accounting and payroll calculation, and manage and analyse their
own data effectively.

---

## Features
**Time and payroll**
- Import time-card logs from Excel files, with row-level checks for duplicates, overlaps and missing check-ins.
- Automatic work sessions: sessions are split at midnight, with regular, overtime, weekly overtime, night and holiday hours.
- Payroll calculation per employee and period, with an Excel export.
- Configurable salary rules: overtime, night and holiday multipliers, daily and weekly limits, night window and validity date.
- Public holidays loaded from the OpenHolidays API (Lithuania), with manual add, remove and restore, and a calendar page with the work schedules.

**Data management**
- Employees, schedule types, work schedules, time logs and work sessions, with saved filter views and templates.
- Dashboard with statistics, flag distribution, hours breakdown, import history and recent activity.
- Audit log of every create, update and delete.

**Accounts and security**
- Login with JWT, password policy, rate limiting.
- Self-registration with an emailed 6-digit code, and admin-created accounts.
- Password reset by emailed link, email verification and change, change password, and self-service account deletion.

**Interface**
- Responsive layout: a slide-in menu on phones, and tables that scroll sideways with the action buttons pinned.

---
## Roles and permissions

| Capability | Admin | User |
|---|---|---|
| View dashboard, employees, schedules, time logs, work sessions, payroll, calendar | Yes | Yes |
| Create, edit and delete data (employees, rules, schedules, holidays, sessions) | Yes | No |
| Import time logs | Yes | No |
| Import history and recent activity on the dashboard | Yes | No |
| Audit log | Yes | No |
| Register users with a chosen role | Yes | No |
| Manage own account (email, password, delete account) | Yes | Yes |

- Authorization is enforced by the API, not only by the interface. The last remaining admin cannot delete their own account.
---
## Notice

- To ensure secure and consistent system operation, self-registration is limited to standard user accounts. If you would like to explore the system's full functionality with administrative privileges, please contact me at bayardorj0430@gmail.com to request administrator credentials. I will do my best to respond as promptly as possible.
---
## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19.2.5, Vite, Ant Design, TanStack Query, React Router, dayjs, Recharts |
| Backend | NodeJS 22.20.0, ExpressJS 5.2, Sequelize |
| Database | MySQL 8.0.35 |
| Authentication | bcrypt, JSON Web Tokens |
| Email | Brevo API (HTTPS)|
| Tests | Jest (unit), Cypress (end-to-end) |

---
## Project structure

```
backend/
  config/         database connection
  middleware/     authentication, admin check, rate limits
  models/         Sequelize models
  routes/         REST API routes
  services/       business logic (import, payroll, audit, holidays, mail, password policy)
  server.js       application entry point
frontend/
  cypress/        end-to-end tests
  src/
    components/   shared components
    hooks/        useAuth
    layouts/      main layout with the navigation menu
    pages/        one file per page
    utils/        helpers (time format, password rules)
  vercel.json     route rewrite for the single-page app
```
---

## Getting started

### Prerequisites

- Node.js 18 or newer
- MySQL 8 (for example from MAMP, XAMPP, Docker or a hosted service)
- npm

### 1. Clone and install

```bash
git clone <repository-url>
cd <repository-folder>

cd backend && npm install
cd ../frontend && npm install
```

### 2. Create the database

Create an empty database, then load the schema:

```bash
mysql -u <user> -p <database_name> < schema.sql
```

The schema contains the tables for users, password reset tokens, email verifications, employees, schedule types, salary rules, work schedules, time logs, work sessions, import logs, audit logs, public holidays and saved views.

### 3. Configure the environment

Create `backend/.env` from the variables in [Configuration](#configuration). Create `frontend/.env` if the backend is not at `http://localhost:3001/api`:

```
VITE_API_URL=http://localhost:3001/api
```

### 4. Create the first administrator

Registration only creates normal users, so insert the first admin by hand. Generate a password hash:

```bash
cd backend
node -e "console.log(require('bcryptjs').hashSync('YourStrongPassword', 10))"
```

Then run, with your own values:

```sql
INSERT INTO users (username, password, role, email, emailVerifiedAt)
VALUES ('admin', '<paste the hash>', 'admin', 'you@example.com', NOW());
```

### 5. Run

```bash
# terminal 1
cd backend
node server.js          # http://localhost:3001

# terminal 2
cd frontend
npm run dev             # http://localhost:5173
```

When no email provider is configured, emails (verification codes and reset links) are printed in the backend terminal.

---
## Testing

### Unit tests (Jest)

The unit tests cover the services where the business rules live: `importService`, `payrollService` and `auditService`. They use mocked models, so no database is needed.

```bash
cd backend
npx jest
```

### End-to-end tests (Cypress)

The scenarios cover login, work session handling, time log editing with its audit entry, report template export and the mobile layout.

1. Create `frontend/cypress.env.json` from `cypress.env.example.json`. It holds the admin credentials and a database connection that the reset task uses.
2. Start the backend and the frontend.
3. Run:

```bash
cd frontend
npx cypress open      # interactive
npx cypress run       # headless
```

Run the end-to-end tests against a local test database only. They reset data.

---
## Security notes

- Passwords are hashed with bcrypt and follow a password policy. Usernames are matched exactly.
- Tokens stop working after a password change, and after an account is deleted.
- Reset tokens and verification codes are stored only as hashes. Codes expire after 10 minutes and allow 5 attempts.
- Login, registration, password reset and code requests are rate limited.
- All data routes require login. Admin-only routes also check the role.
- Self-service deletion anonymizes the account: the username and email become free, the account can no longer log in, and records it created, such as audit entries, are kept.

---
## License
This project is part of a Bachelor's thesis and is provided for educational purposes.
