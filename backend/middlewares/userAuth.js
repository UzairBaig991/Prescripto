import userModel from '../models/userModel.js';
import { verifyRoleToken } from '../utils/tokens.js';

const lookupTokenVersion = async (userId) => {
  const user = await userModel.findById(userId).select('tokenVersion').lean();
  return user ? Number(user.tokenVersion || 0) : null;
};

/**
 * User (patient) authentication middleware factory.
 * - Only patient tokens are accepted: doctor and admin tokens share the signing
 *   secret, so the role claim is checked to prevent cross-portal access.
 * - The token's version must match the account's current tokenVersion, so a
 *   password change/reset or "sign out everywhere" revokes old sessions, and
 *   tokens for deleted accounts stop working.
 */
export const createAuthUser = ({ getTokenVersion = lookupTokenVersion } = {}) =>
  async (req, res, next) => {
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

      const currentVersion = await getTokenVersion(String(decoded.id));
      if (currentVersion === null || Number(decoded.tv || 0) !== currentVersion) {
        return res.status(401).json({ success: false, message: 'Your session has ended. Please sign in again.' });
      }

      req.userId = String(decoded.id);
      next();
    } catch (error) {
      res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
  };

const authUser = createAuthUser();

export default authUser;
