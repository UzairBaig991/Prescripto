import { verifyRoleToken } from '../utils/tokens.js';

// Doctor authentication middleware
const authDoctor = async (req, res, next) => {
  try {
    const { dtoken } = req.headers;
    if (!dtoken) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please sign in as a doctor.' });
    }

    const decoded = verifyRoleToken(dtoken, 'doctor');
    if (!decoded) {
      return res.status(401).json({ success: false, message: 'Invalid or expired doctor token' });
    }

    req.docId = String(decoded.id);
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired doctor token' });
  }
};

export default authDoctor;
