import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import routes from './routes';
import { errorHandler } from './middleware/errorHandler';
import { env } from './config/env';

export const app = express();

// Trust first proxy (Nginx) so req.ip, req.protocol, and req.secure work accurately
app.set('trust proxy', 1);

// Security Headers
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const configuredClient = env.CLIENT_URL.replace(/\/$/, '');
      const cleanOrigin = origin.replace(/\/$/, '');
      if (
        cleanOrigin === configuredClient ||
        cleanOrigin === 'http://localhost:5173' ||
        cleanOrigin.endsWith('.netlify.app')
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body and Cookie Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

import { seedDatabase } from './services/autoSeedService';

// Root Welcome Handler
app.get('/', (req, res) => {
  res.json({
    message: 'Horizon Backend API is running successfully!',
    health: '/health',
    seed: '/api/seed',
  });
});

// Health Check Endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Automatic Remote Seed Endpoint (disabled in production to prevent DB wipes)
app.get('/api/seed', async (req, res) => {
  if (env.NODE_ENV === 'production') {
    return res.status(403).json({
      success: false,
      error: 'Seed endpoint is disabled in production.',
    });
  }
  try {
    await seedDatabase();
    res.json({ success: true, message: 'Database seeded successfully with demo accounts, projects, tasks, and activity logs.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err instanceof Error ? err.message : 'Seed failed' });
  }
});

// Main API Routes
app.use('/api', routes);

// Centralized Error Handling Middleware
app.use(errorHandler);
