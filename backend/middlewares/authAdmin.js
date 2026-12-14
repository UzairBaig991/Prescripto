import { verifyRoleToken } from '../utils/tokens.js';

// Admin authentication middleware
const authAdmin = async (req, res, next) => {
  try {
    const { atoken } = req.headers;
    if (!atoken) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    const decoded = verifyRoleToken(atoken, 'admin');
    const configuredAdminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const tokenEmail = String(decoded?.email || '').trim().toLowerCase();

    if (!decoded || !configuredAdminEmail || tokenEmail !== configuredAdminEmail) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please log in again.' });
    }

    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired admin token' });
  }
};

export default authAdmin;
