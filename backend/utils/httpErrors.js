/** A problem the caller can fix. Its message is safe to show as it is. */
export class RequestError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

/**
 * Send a 500 (or 400 for validation problems) without leaking internals.
 * Stack traces, driver messages and file paths stay in the server log only.
 */
export const sendServerError = (res, error, fallback = 'Something went wrong. Please try again.') => {
  if (error instanceof RequestError) {
    return res.status(error.status).json({ success: false, message: error.message });
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Some of the submitted details are invalid.' });
  }
  console.error(`[${new Date().toISOString()}]`, error?.stack || error?.message || error);
  return res.status(500).json({ success: false, message: fallback });
};

/** Wrap an async handler so anything it throws becomes a proper JSON error. */
export const route = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    sendServerError(res, error);
  }
};
