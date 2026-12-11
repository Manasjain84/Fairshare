const Group = require('../models/Group');
const AppError = require('../utils/AppError');

// Loads the group from :id and makes sure the logged-in user is a member.
// Non-members get the same 404 as a missing group, so group ids can't be probed.
const loadGroup = async (req, res, next) => {
  try {
    const group = await Group.findById(req.params.id);
    const isMember = group && group.members.some((m) => m.equals(req.user._id));
    if (!isMember) throw new AppError('Group not found', 404);

    req.group = group;
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = { loadGroup };