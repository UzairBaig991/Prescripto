import express from 'express';
import authStaff from '../middlewares/authStaff.js';
import uploadRecord from '../middlewares/medicalRecordUpload.js';
import verifyFile from '../middlewares/verifyFile.js';
import { cancelLab, collectSample, listLab, openLabFile, saveResult } from '../controllers/labController.js';

const labRouter = express.Router();
labRouter.use(authStaff('lab'));

labRouter.get('/orders', listLab);
labRouter.post('/orders/:id/collect', collectSample);
labRouter.post('/orders/:id/result', uploadRecord.single('file'), verifyFile, saveResult);
labRouter.post('/orders/:id/cancel', cancelLab);
labRouter.get('/orders/:id/file', openLabFile);

export default labRouter;
