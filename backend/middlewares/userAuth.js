import { verifyRoleToken } from '../utils/tokens.js';

// User (patient) authentication middleware.
// Only patient tokens are accepted: doctor and admin tokens share the signing
// secret, so the role claim must be checked to prevent cross-portal access.
const authUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const decoded = verifyRoleToken(token, 'user');
    if (!decoded) {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    req.userId = String(decoded.id);
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
};

export default authUser;
