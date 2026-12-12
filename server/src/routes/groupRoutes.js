const express = require('express');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { loadGroup } = require('../middleware/groupAccess');
const {
  createExpenseSchema,
  validateGroupId,
  createExpense,
} = require('../controllers/expenseController');
const {
  createGroupSchema,
  addMemberSchema,
  createGroup,
  listGroups,
  getGroup,
  addMember,
} = require('../controllers/groupController');

const router = express.Router();

router.use(protect); // every group route needs a logged-in user

router.post('/', validate(createGroupSchema), createGroup);
router.get('/', listGroups);
router.get('/:id', loadGroup, getGroup);
router.post('/:id/members', loadGroup, validate(addMemberSchema), addMember);
router.post('/:id/expenses', validateGroupId, loadGroup, validate(createExpenseSchema), createExpense);

module.exports = router;