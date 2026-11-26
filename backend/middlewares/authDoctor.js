import jwt from 'jsonwebtoken';

// Doctor authentication middleware
const authDoctor = async (req, res, next) => {
  try {
    const { dtoken } = req.headers;
    if (!dtoken) {
      return res.status(401).json({ success: false, message: 'Not Authorized. Please sign in as a doctor.' });
    }

    const decoded = jwt.verify(dtoken, process.env.JWT_SECRET);
    if (!decoded?.id || decoded?.role !== 'doctor') {
      return res.status(401).json({ success: false, message: 'Invalid doctor token' });
    }

    req.docId = decoded.id;
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Invalid or expired doctor token' });
  }
};

export default authDoctor;
