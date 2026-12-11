const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

groupSchema.pre('validate', function () {
  const ids = this.members.map(String);
  if (new Set(ids).size !== ids.length) {
    throw new Error('Duplicate members');
  }
  if (!ids.includes(String(this.createdBy))) {
    throw new Error('Creator must be a group member');
  }
});

groupSchema.index({ members: 1 });

module.exports = mongoose.model('Group', groupSchema);