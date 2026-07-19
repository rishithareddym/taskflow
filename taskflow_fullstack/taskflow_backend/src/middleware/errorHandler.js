function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function notFound(req, res, next) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  console.error(err);
  const status = err.status || 500;
  const message =
    err.name === "ValidationError"
      ? Object.values(err.errors).map((e) => e.message).join(", ")
      : err.code === 11000
      ? "Duplicate value for a unique field"
      : err.message || "Server error";
  res.status(status).json({ message });
}

module.exports = { asyncHandler, notFound, errorHandler };
