import express from 'express';
import authStaff from '../middlewares/authStaff.js';
import {
  correctStock,
  createMedicine,
  dispense,
  listMedicines,
  listPrescriptions,
  receiveStock,
  skipPrescription,
  undoDispense,
  updateMedicine,
} from '../controllers/pharmacyController.js';

const pharmacyRouter = express.Router();
pharmacyRouter.use(authStaff('pharmacy'));

pharmacyRouter.get('/medicines', listMedicines);
pharmacyRouter.post('/medicines', createMedicine);
pharmacyRouter.patch('/medicines/:id', updateMedicine);
pharmacyRouter.post('/medicines/:id/batches', receiveStock);
pharmacyRouter.patch('/medicines/:id/batches/:batchId', correctStock);
pharmacyRouter.get('/prescriptions', listPrescriptions);
pharmacyRouter.post('/prescriptions/:id/dispense', dispense);
pharmacyRouter.post('/prescriptions/:id/skip', skipPrescription);
pharmacyRouter.post('/dispenses/:id/undo', undoDispense);

export default pharmacyRouter;
