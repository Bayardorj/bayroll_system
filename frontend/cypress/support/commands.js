// Logs in through the real login form once, then reuses the session (token in localStorage).
Cypress.Commands.add('login', () => {
  cy.session('admin', () => {
    cy.visit(Cypress.expose('routes').login);
    cy.env(['adminUser', 'adminPass']).then(({ adminUser, adminPass }) => {
      cy.get('input[placeholder="Username"]').type(adminUser);
      cy.get('input[placeholder="Password"]').type(adminPass, { log: false });
    });
    cy.contains('button', 'Login').click();
    cy.location('pathname').should('eq', '/employees');
    cy.window().its('localStorage.token').should('exist');
  });
});

// Reads the value shown in an Ant Design statistic card, e.g. "Rows Imported".
Cypress.Commands.add('statistic', (title) =>
  cy.contains('.ant-statistic', title).find('.ant-statistic-content-value')
);

// Waits for the ViewTable to finish loading its first page.
Cypress.Commands.add('tableLoaded', () => {
  cy.get('.ant-table-tbody tr.ant-table-row').should('have.length.greaterThan', 0);
});
