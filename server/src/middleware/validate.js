const AppError = require('../utils/AppError');

// Validates req.body against a zod schema and replaces it with the parsed result.
const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const message = result.error.issues
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join('; ');
    return next(new AppError(message, 400));
  }
  req.body = result.data;
  return next();
};

module.exports = validate;