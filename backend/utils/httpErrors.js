/**
 * Send a 500 (or 400 for validation problems) without leaking internals.
 * Stack traces, driver messages and file paths stay in the server log only.
 */
export const sendServerError = (res, error, fallback = 'Something went wrong. Please try again.') => {
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Some of the submitted details are invalid.' });
  }
  console.error(`[${new Date().toISOString()}]`, error?.stack || error?.message || error);
  return res.status(500).json({ success: false, message: fallback });
};
