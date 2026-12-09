import jwt from 'jsonwebtoken';

// Admin authentication middleware
const authAdmin = async (req, res, next) => {
  try {
    const { atoken } = req.headers;
    if (!atoken) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    const decoded = jwt.verify(atoken, process.env.JWT_SECRET);
    const configuredAdminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const isValidPayload =
      (typeof decoded === 'object' &&
        decoded?.role === 'admin' &&
        String(decoded?.email || '').trim().toLowerCase() === configuredAdminEmail) ||
      decoded === process.env.ADMIN_EMAIL + process.env.ADMIN_PASSWORD;

    if (!isValidPayload) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired admin token' });
  }
};

export default authAdmin;
