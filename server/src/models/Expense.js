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

// Last line of defence: stored splits must always add up to the total.
expenseSchema.pre('validate', function (next) {
  const total = this.splits.reduce((sum, s) => sum + s.amount, 0);
  if (total !== this.amount) {
    return next(new Error('Splits must add up to the expense amount'));
  }
  next();
});

expenseSchema.index({ group: 1, date: -1 });

module.exports = mongoose.model('Expense', expenseSchema);