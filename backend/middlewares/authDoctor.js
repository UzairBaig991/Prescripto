import doctorModel from '../models/doctorModel.js';
import { verifyRoleToken } from '../utils/tokens.js';

const lookupTokenVersion = async (docId) => {
  const doctor = await doctorModel.findById(docId).select('tokenVersion').lean();
  return doctor ? Number(doctor.tokenVersion || 0) : null;
};

/**
 * Doctor authentication middleware factory. Like patient auth, the token version
 * must match the account, so a password change signs out older sessions and a
 * removed doctor loses access immediately.
 */
export const createAuthDoctor = ({ getTokenVersion = lookupTokenVersion } = {}) =>
  async (req, res, next) => {
    try {
      const { dtoken } = req.headers;
      if (!dtoken) {
        return res.status(401).json({ success: false, message: 'Not Authorized. Please sign in as a doctor.' });
      }

      const decoded = verifyRoleToken(dtoken, 'doctor');
      if (!decoded) {
        return res.status(401).json({ success: false, message: 'Invalid or expired doctor token' });
      }

      const currentVersion = await getTokenVersion(String(decoded.id));
      if (currentVersion === null || Number(decoded.tv || 0) !== currentVersion) {
        return res.status(401).json({ success: false, message: 'Your session has ended. Please sign in again.' });
      }

      req.docId = String(decoded.id);
      next();
    } catch (error) {
      res.status(401).json({ success: false, message: 'Invalid or expired doctor token' });
    }
  };

const authDoctor = createAuthDoctor();

export default authDoctor;
