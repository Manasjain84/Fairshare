const { z } = require('zod');
const Group = require('../models/Group');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(60),
});

const addMemberSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

const createGroup = async (req, res, next) => {
  try {
    const group = await Group.create({
      name: req.body.name,
      members: [req.user._id],
      createdBy: req.user._id,
    });
    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
};

const listGroups = async (req, res, next) => {
  try {
    const groups = await Group.find({ members: req.user._id }).sort({ updatedAt: -1 });
    res.json({ groups });
  } catch (err) {
    next(err);
  }
};

const getGroup = async (req, res, next) => {
  try {
    const group = await req.group.populate('members', 'name email');
    res.json({ group });
  } catch (err) {
    next(err);
  }
};

const addMember = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user) throw new AppError('No user registered with that email', 404);

    if (req.group.members.some((m) => m.equals(user._id))) {
      throw new AppError('User is already a member', 409);
    }

    req.group.members.push(user._id);
    await req.group.save(); // runs the model's validation hook
    const group = await req.group.populate('members', 'name email');
    res.json({ group });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createGroupSchema,
  addMemberSchema,
  createGroup,
  listGroups,
  getGroup,
  addMember,
};