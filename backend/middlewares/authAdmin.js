import jwt from 'jsonwebtoken';

// Admin authentication middleware
const authAdmin = async (req, res, next) => {
  try {
    const { atoken } = req.headers;
    if (!atoken) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    const decoded = jwt.verify(atoken, process.env.JWT_SECRET);
    const isValidPayload =
      (typeof decoded === 'object' &&
        decoded?.role === 'admin' &&
        decoded?.email === process.env.ADMIN_EMAIL) ||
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
