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
  validateTaskHistoryParams,
} = require('./project.validation');

const router = express.Router();

// Collection and static routes (registered before /:projectId)
router.get('/', projectController.getProjects);
router.post('/', requireAuth, requireAdmin, validate(validateCreateProject), projectController.createProject);
router.get('/mine', requireAuth, projectController.getMyProjects);
router.post('/task-identities/migrate', requireAuth, requireAdmin, taskController.migrateLegacyTaskIdentities);

// Deprecated legacy compatibility aliases (retained until frontend callers migrate)
router.get('/tracking/:projectId', requireAuth, validate(validateProjectIdParam('projectId')), taskController.getProjectBoard);
router.post('/tracking', requireAuth, validate(validateCreateOrUpdateProjectBoard), taskController.createProjectBoard);
router.put('/tracking', requireAuth, validate(validateCreateOrUpdateProjectBoard), taskController.refreshProjectBoard);
router.put('/update', requireAuth, validate(validateUpdateTask), taskController.updateTask);
router.get('/tasks/:taskId/history', requireAuth, validate(validateTaskHistoryParams), taskController.getTaskHistory);

// Canonical resource-oriented project, board, task, and history routes
router.get('/:projectId', requireAuth, validate(validateProjectIdParam('projectId')), projectController.getProjectById);
router.put('/:projectId/setup', requireAuth, requireAdmin, validate(validateUpdateProjectSetup), projectController.updateProjectSetup);
router.delete('/:projectId', requireAuth, requireAdmin, validate(validateProjectIdParam('projectId')), projectController.deleteProject);
router.get('/:projectId/history', requireAuth, validate(validateProjectIdParam('projectId')), taskController.getProjectHistory);
router.get('/:projectId/board', requireAuth, validate(validateProjectIdParam('projectId')), taskController.getProjectBoard);
router.post('/:projectId/board', requireAuth, validate(validateCreateOrUpdateProjectBoard), taskController.createProjectBoard);
router.put('/:projectId/board', requireAuth, validate(validateCreateOrUpdateProjectBoard), taskController.refreshProjectBoard);
router.put('/:projectId/tasks/:taskId', requireAuth, validate(validateUpdateTask), taskController.updateTask);
router.get('/:projectId/tasks/:taskId/history', requireAuth, validate(validateTaskHistoryParams), taskController.getTaskHistory);

module.exports = router;
