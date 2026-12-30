const express = require('express');
const { requireAuth } = require('../../middleware/authenticate');
const { requireAdmin } = require('../../middleware/authorize');
const { validate } = require('../../middleware/validate');
const projectController = require('./controller/project.controller');
const taskController = require('./controller/task.controller');
const {
  validateCreateProject,
  validateUpdateProjectSetup,
  validateCreateOrUpdateProjectBoard,
  validateProjectIdParam,
  validateUpdateTask,
} = require('./project.validation');

const router = express.Router();
router.get('/mine', requireAuth, projectController.getMyProjects);
router.post('/task-identities/migrate', requireAuth, requireAdmin, taskController.migrateLegacyTaskIdentities);
router.get('/tracking/:uid', requireAuth, validate(validateProjectIdParam('uid')), taskController.getProjectBoard);
router.post('/tracking', requireAuth, validate(validateCreateOrUpdateProjectBoard), taskController.createProjectBoard);
router.put('/tracking', requireAuth, validate(validateCreateOrUpdateProjectBoard), taskController.refreshProjectBoard);
router.put('/update', requireAuth, validate(validateUpdateTask), taskController.updateTask);
router.get('/tasks/:taskId/history', requireAuth, taskController.getTaskHistory);
router.get('/:projectId/history', requireAuth, validate(validateProjectIdParam('projectId')), taskController.getProjectHistory);
router.get('/', projectController.getProjects);
router.post('/', requireAuth, requireAdmin, validate(validateCreateProject), projectController.createProject);
router.put('/:id/setup', requireAuth, requireAdmin, validate(validateUpdateProjectSetup), projectController.updateProjectSetup);
router.delete('/:id', requireAuth,requireAdmin, validate(validateProjectIdParam('id')), projectController.deleteProject);

module.exports = router;
