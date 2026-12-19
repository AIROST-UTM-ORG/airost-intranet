const express = require('express');
const { requireAuth } = require('../../middleware/authenticate');
const controller = require('./dashboard.controller');

const router = express.Router();

router.get('/overview', requireAuth, controller.getOverview);

module.exports = router;
