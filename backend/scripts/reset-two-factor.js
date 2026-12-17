// Turns two-step sign-in off for the admin when their phone and recovery codes are lost.
// Run on the server, from the backend folder: npm run reset-two-factor
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/mongodb.js';
import { removeTwoFactor } from '../utils/twoFactor.js';

await connectDB();
const { deletedCount } = await removeTwoFactor('admin');
console.log(deletedCount ? 'Done. The admin can sign in with only the password.' : 'The admin does not use two-step sign-in.');
await mongoose.connection.close();
