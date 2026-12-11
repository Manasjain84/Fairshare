const mongoose = require('mongoose');

const settlementSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isInteger }, // paise
    date: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

settlementSchema.pre('validate', function () {
  if (this.from && this.to && this.from.equals(this.to)) {
    throw new Error('Cannot settle with yourself');
  }
});

settlementSchema.index({ group: 1, date: -1 });

module.exports = mongoose.model('Settlement', settlementSchema);