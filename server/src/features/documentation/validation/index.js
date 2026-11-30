const shared = require('./validation.shared');
const spaces = require('./space.validation');
const documents = require('./document.validation');
const queries = require('./query.validation');

module.exports = {
  ...shared,
  ...spaces,
  ...documents,
  ...queries,
};
