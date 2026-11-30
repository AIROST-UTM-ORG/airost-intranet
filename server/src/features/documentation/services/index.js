const space = require('./space.service');
const document = require('./document.service');
const search = require('./search.service');
const projectAccess = require('./projectAccess.service');

module.exports = { ...projectAccess, ...space, ...document, ...search };
