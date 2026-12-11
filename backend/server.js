import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import connectDB from './config/mongodb.js';
import adminRouter from './routes/adminRoute.js';
import doctorRouter from './routes/doctorRoute.js';
import userRouter from './routes/userRoute.js';
import sanitizeRequest from './middlewares/sanitize.js';
import { getWhatsAppProviderMode } from './utils/whatsappConfig.js';

const app = express();

const requiredEnvironmentVariables = ['JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];

const validateServerConfig = () => {
  const missingEnvironmentVariables = requiredEnvironmentVariables.filter((name) => !process.env[name]);
  if (missingEnvironmentVariables.length > 0) {
    throw new Error(`Missing required environment variables: ${missingEnvironmentVariables.join(', ')}`);
  }

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn('Warning: EMAIL_USER or EMAIL_PASS not configured. Doctor welcome emails will be skipped.');
  }

  const port = Number(process.env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  return port;
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, 'uploads');

// Middlewares
app.use((req, res, next) => {
  const startedAt = Date.now();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  const originalEnd = res.end;
  res.end = function (...args) {
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${Date.now() - startedAt}ms`);
    }
    return originalEnd.apply(this, args);
  };
  next();
});
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(sanitizeRequest);
app.use(cors());

// Serve static files from uploads folder
app.use('/uploads', express.static(uploadsDir));

// API endpoints
app.use('/api/admin', adminRouter);
app.use('/api/doctor', doctorRouter);
app.use('/api/user', userRouter);

const buildHealthPayload = () => {
  const isDatabaseConnected = mongoose.connection.readyState === 1;
  const uptimeSeconds = Math.floor(process.uptime());
  const memoryMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  return {
    success: isDatabaseConnected,
    status: isDatabaseConnected ? 'ok' : 'unavailable',
    database: isDatabaseConnected ? 'connected' : 'disconnected',
    uptimeSeconds,
    memoryMb,
    channels: {
      emailConfigured: Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS),
      whatsappMode: getWhatsAppProviderMode(),
    },
    timestamp: new Date().toISOString(),
  };
};

app.get('/health', (req, res) => {
  const payload = buildHealthPayload();
  res.status(payload.success ? 200 : 503).json(payload);
});

app.get('/api/health', (req, res) => {
  const payload = buildHealthPayload();
  res.status(payload.success ? 200 : 503).json(payload);
});

app.get('/', (req, res) => {
  res.send('API WORKING');
});

// Global error handling middleware
app.use((err, req, res, next) => {
  console.error('Global Server Error:', err.message);
  const statusCode = err.name === 'MulterError' || err.message?.includes('Only images') ? 400 : 500;
  res.status(statusCode).json({ success: false, message: err.message || 'Internal Server Error' });
});

const startServer = async () => {
  const port = validateServerConfig();
  await connectDB();
  const server = app.listen(port, () => console.log(`Server started on port ${port}`));

  const shutdown = async (signal) => {
    console.log(`${signal} received. Closing server and database connection…`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

startServer().catch((error) => {
  console.error('Server startup failed:', error.message);
  process.exitCode = 1;
});
