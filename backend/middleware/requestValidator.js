const { validationResult } = require('express-validator');

function handleValidationErrors(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    return next();
  }
  const details = result.array({ onlyFirstError: true }).map((err) => ({
    field: err.path || err.param || 'unknown',
    message: err.msg
  }));
  return res.status(400).json({
    error: details[0]?.message || 'Dữ liệu đầu vào không hợp lệ.',
    code: 'VALIDATION_ERROR',
    details
  });
}

module.exports = { handleValidationErrors };
