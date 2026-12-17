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
import financeRouter from './routes/financeRoute.js';
import frontDeskRouter from './routes/frontDeskRoute.js';
import labRouter from './routes/labRoute.js';
import pharmacyRouter from './routes/pharmacyRoute.js';
import securityRouter from './routes/securityRoute.js';
import paymentRouter from './routes/paymentRoute.js';
import { stripeWebhook } from './controllers/patientPaymentController.js';
import sanitizeRequest from './middlewares/sanitize.js';
import createRateLimiter from './middlewares/rateLimit.js';
import { verifyDocument } from './controllers/careController.js';
import { startReminderScheduler } from './utils/reminderScheduler.js';
import { getWhatsAppProviderMode } from './utils/whatsappConfig.js';
import { isStripeConfigured } from './utils/stripeClient.js';

const app = express();

const requiredEnvironmentVariables = ['JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];

const validateServerConfig = () => {
  const missingEnvironmentVariables = requiredEnvironmentVariables.filter((name) => !process.env[name]);
  if (missingEnvironmentVariables.length > 0) {
    throw new Error(`Missing required environment variables: ${missingEnvironmentVariables.join(', ')}`);
  }

  if (String(process.env.JWT_SECRET).length < 32) {
    console.warn('Warning: JWT_SECRET is shorter than 32 characters. Use a long random value in production.');
  }

  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.warn('Warning: EMAIL_USER or EMAIL_PASS not configured. Doctor welcome emails will be skipped.');
  }

  if (isStripeConfigured() && !process.env.STRIPE_WEBHOOK_SECRET) {
    console.warn('Warning: STRIPE_WEBHOOK_SECRET is not set. Card payments are only recorded when the patient returns to the site.');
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
  if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  const originalEnd = res.end;
  res.end = function (...args) {
    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${Date.now() - startedAt}ms`);
    }
    return originalEnd.apply(this, args);
  };
  next();
});
// Comma-separated list of allowed browser origins, e.g.
// CORS_ORIGINS=https://prescripto.example.com,https://admin.prescripto.example.com
// When unset, every origin is allowed (convenient for local development only).
const allowedOrigins = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS || 0));
app.use(
  cors({
    origin: allowedOrigins.length === 0 ? true : (origin, callback) => {
      // Non-browser clients (curl, health checks) send no Origin header.
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
  })
);
// Stripe signs the exact bytes it sends, so this route comes before the JSON parser.
app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }), stripeWebhook);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));
app.use(sanitizeRequest);

// Serve uploaded images. Uploaded content is never allowed to run as a page.
app.use(
  '/uploads',
  express.static(uploadsDir, {
    dotfiles: 'deny',
    index: false,
    maxAge: '7d',
    setHeaders: (res) => {
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  })
);

// API endpoints
app.use('/api/admin', adminRouter);
app.use('/api/doctor', doctorRouter);
app.use('/api/user', userRouter);
app.use('/api/payments', paymentRouter);
app.use('/api/finance', financeRouter);
app.use('/api/frontdesk', frontDeskRouter);
app.use('/api/lab', labRouter);
app.use('/api/pharmacy', pharmacyRouter);
app.use('/api/security', securityRouter);

// Public document verification (rate-limited so booking refs cannot be brute-forced)
const verifyLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40, message: 'Too many verification attempts. Please try again later.' });
app.get('/api/verify/:bookingRef', verifyLimiter, verifyDocument);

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
      cardPayments: isStripeConfigured(),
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

// Unknown API routes return JSON instead of Express's HTML page
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: 'API route not found' });
});

// Global error handling middleware
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body is too large' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON body' });
  }
  if (err.name === 'MulterError' || err.message?.includes('Only images') || (err.status === 400 && err.message?.includes('choose a PDF'))) {
    const limit = /\/(records|result)$/.test(req.path) ? 10 : 5;
    const message = err.code === 'LIMIT_FILE_SIZE' ? `The file must be ${limit} MB or smaller` : err.message;
    return res.status(400).json({ success: false, message });
  }
  console.error('Global Server Error:', err.stack || err.message);
  return res.status(500).json({ success: false, message: 'Internal Server Error' });
});

const startServer = async () => {
  const port = validateServerConfig();
  await connectDB();
  const server = app.listen(port, () => console.log(`Server started on port ${port}`));
  const stopReminders = startReminderScheduler();

  const shutdown = async (signal) => {
    console.log(`${signal} received. Closing server and database connection…`);
    stopReminders();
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
