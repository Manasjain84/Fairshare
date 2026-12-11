const mongoose = require('mongoose');

const splitSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 0, validate: Number.isInteger },
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    description: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger }, // paise
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    splitType: { type: String, enum: ['equal', 'exact', 'percentage'], required: true },
    splits: { type: [splitSchema], required: true },
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Last line of defence: stored splits must be non-empty, unique per user
// and add up exactly to the total. Membership is checked in the service layer.
expenseSchema.pre('validate', function () {
  if (!this.splits || this.splits.length === 0) {
    throw new Error('At least one split is required');
  }
  const ids = this.splits.map((s) => String(s.user));
  if (new Set(ids).size !== ids.length) {
    throw new Error('Duplicate users in splits');
  }
  const total = this.splits.reduce((sum, s) => sum + s.amount, 0);
  if (total !== this.amount) {
    throw new Error('Splits must add up to the expense amount');
  }
});

expenseSchema.index({ group: 1, date: -1 });

module.exports = mongoose.model('Expense', expenseSchema);