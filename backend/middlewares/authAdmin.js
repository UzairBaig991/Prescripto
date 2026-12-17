import { isAdminToken } from '../utils/tokens.js';

// Admin authentication middleware
const authAdmin = async (req, res, next) => {
  try {
    const { atoken } = req.headers;
    if (!atoken) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    if (!isAdminToken(atoken)) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired admin token' });
  }
};

export default authAdmin;
