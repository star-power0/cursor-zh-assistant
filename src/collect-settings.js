'use strict';

const { scanSettingsPages } = require('./settings-scan');

scanSettingsPages()
  .then(report => {
    console.log(JSON.stringify({ total: report.total, pageCount: report.pageCount, pages: report.pages }, null, 2));
  })
  .catch(error => {
    console.error(error.stack || error.message);
    process.exit(1);
  });
