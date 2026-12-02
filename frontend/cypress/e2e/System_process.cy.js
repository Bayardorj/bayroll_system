// Login process with possible cases
describe('Login process', () => {
  const routes = Cypress.expose('routes');

  beforeEach(() => cy.visit(routes.login));

  it('Validation messages appear for empty fields', () => {
    cy.contains('button', 'Login').click();
    cy.contains('Enter username').should('be.visible');
    cy.contains('Enter password').should('be.visible');
  });

  it('Reject wrong credentials and stores no token', () => {
    cy.intercept('POST', '**/api/auth/login').as('login');

    cy.env(['adminUser']).then(({ adminUser }) => {
      cy.get('input[placeholder="Username"]').type(adminUser);
    });
    cy.get('input[placeholder="Password"]').type('definitely-wrong-password');
    cy.contains('button', 'Login').click();

    cy.wait('@login').its('response.statusCode').should('eq', 401);
    cy.location('pathname').should('eq', routes.login);
    cy.window().its('localStorage.token').should('not.exist');
  }); 

  it('Approve login process with valid credentials', () => {
    cy.env(['adminUser', 'adminPass']).then(({ adminUser, adminPass }) => {
      cy.get('input[placeholder="Username"]').type(adminUser);
      cy.get('input[placeholder="Password"]').type(adminPass, { log: false });
    });
    cy.contains('button', 'Login').click();
    cy.location('pathname').should('eq', '/employees');
    cy.window().its('localStorage.token').should('exist');
  });

  it('Redirect a protected page to login without a token', () => {
    cy.clearLocalStorage();
    cy.visit(routes.payroll);
    cy.location('pathname').should('eq', routes.login);
  });
});

// Excel import 
describe('Import process', () => {
  before(() => cy.task('resetTestData'));
  beforeEach(() => cy.login());

  it('Import the Excel file and shows the summary', () => {
    cy.visit(Cypress.expose('routes').import);

    cy.get('input[type="file"]').selectFile('cypress/fixtures/test_simple.xlsx', { force: true });
    cy.contains('test_simple.xlsx').should('be.visible');
    cy.contains('button', 'Start Import').click();

    cy.contains('Import completed').should('be.visible');
    cy.statistic('Rows Imported').should('have.text', '1');
    cy.statistic('Sessions Created').should('have.text', '1');
    cy.statistic('Errors').should('have.text', '0');
  });

  it('Warn when "Start Import" button is pressed without a file', () => {
    cy.visit(Cypress.expose('routes').import);
    cy.contains('button', 'Start Import').click();
    cy.contains('Please select an Excel file first').should('be.visible');
  });
});

// payroll process for the imported shift 
describe('Payroll process', () => {
  beforeEach(() => cy.login());

  it('Calculate hours for the period and show totals', () => {
    const { from, to } = Cypress.expose('payrollPeriod');
    const expected = Cypress.expose('expectedHours');
    const reader = Cypress.expose('testReaderID');

    cy.visit(Cypress.expose('routes').payroll);
    cy.get('.ant-picker-range input').first().type(`${from}{enter}`);
    cy.get('.ant-picker-range input').last().type(`${to}{enter}`);
    cy.contains('button', 'Calculate').click();

    cy.contains('Total Gross Pay').should('be.visible');
    cy.contains('tr', reader).within(() => {
      cy.contains('td', expected.regular);
      cy.contains('td', expected.overtime);
      cy.contains('td', expected.night);
      cy.contains('td', '€');
    });
  });

  it('Ask for a date range before calculating', () => {
    cy.visit(Cypress.expose('routes').payroll);
    cy.contains('button', 'Calculate').click();
    cy.contains('Select a date range').should('be.visible');
  });
});

// Dynamic report engine
describe('Dynamic report engine process', () => {
  beforeEach(() => cy.login());

  it('Save the view as a template, exports it, then deletes the template', () => {
    const name = `e2e-template-${Date.now()}`;
    const d = new Date();
    const today = [ d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');

    cy.visit(Cypress.expose('routes').timeLogs);
    cy.tableLoaded();

    // hide a column so the view differs from the standard one
    cy.contains('button', 'Columns').click();
    cy.get('.ant-popover .ant-checkbox-wrapper-checked').last().click();
    cy.contains('modified').should('be.visible');

    // save as a new template
    cy.contains('button', 'Save as new').click();
    cy.get('input[placeholder="Template name"]').type(name);
    cy.get('.ant-modal-footer').contains('button', 'Save').click();
    cy.contains('Template saved').should('be.visible');
    // the new template is in the list: select it
    cy.get('.ant-select').first().click();
    cy.contains('.ant-select-item-option', name).should('exist').click();
    // export to xlsx
    cy.contains('button', 'Export').should('not.be.disabled').trigger('mouseover');
    cy.contains('.ant-dropdown-menu-item', 'Excel (.xlsx)').click();
    cy.readFile(`cypress/downloads/time_logs_${today}.xlsx`, null, { timeout: 15000 })
      .should('have.property', 'length').and('be.greaterThan', 0);

    // cleanup
    cy.contains('button', 'Delete').click();
    cy.get('.ant-modal-confirm-btns').contains('button', 'Delete').click();
    cy.contains('Template deleted').should('be.visible');
  });
});