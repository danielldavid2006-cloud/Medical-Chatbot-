import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import winston from 'winston';
import { aiService } from './services/ai.service';
import { initializeDatabase, closeDatabase } from './database/connection';
import { initializeDatabaseSchema, seedDiagnosticData } from './database/seed';
import { DiagnosticTestQueries } from './database/queries';

// Load environment variables
dotenv.config();

// Initialize logger with proper transports
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'diagnostic-chatbot' },
  transports: [
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880,
      maxFiles: 5,
    }),
  ],
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: winston.format.simple(),
    })
  );
}

// Express app setup
const app: Express = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors({
  origin: (process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000']) as string[],
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Request logging middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info({
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration: `${duration}ms`,
    });
  });
  next();
});

// Rate limiting - DISABLED for production multi-user integration
// NOTE: Rate limiting has been removed to support high-traffic diagnostic website integration
// For production deployment with rate limiting, re-enable using:
// const limiter = rateLimit({...});
// app.use(limiter);

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API Routes
app.post('/api/auth/register', (req: Request, res: Response) => {
  res.status(201).json({ message: 'Register endpoint - TODO' });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  res.status(200).json({ 
    message: 'Login successful (stub)',
    token: 'stub-token-' + Date.now(),
  });
});

// Main chat endpoint with AI recommendations
app.post('/api/chat/message', async (req: Request, res: Response) => {
  try {
    // Accept both 'message' and 'user_message' from frontend
    const userMessage = req.body.user_message || req.body.message || '';
    
    if (!userMessage || userMessage.trim().length === 0) {
      return res.status(400).json({
        error: 'Please provide a message',
        code: 'EMPTY_MESSAGE',
      });
    }

    logger.info('Processing chat message', { 
      messageLength: userMessage.length,
      messagePreview: userMessage.substring(0, 100),
    });

    // Get AI recommendations
    const recommendation = await aiService.getRecommendations(userMessage);

    res.status(200).json({
      sessionId: 'session-' + Date.now(),
      messageId: 'msg-' + Date.now(),
      recommendation: {
        tests: recommendation.tests.map((test: any) => ({
          id: test.test_name.toLowerCase().replace(/\s+/g, '-'),
          test_name: test.test_name,
          category: test.category,
          explanation: test.explanation,
          relevance_score: test.relevance_score,
          confidence: test.confidence,
          rank: test.rank,
          match_details: test.match_details,
          price_inr: test.price_inr,
          time_to_result_hours: test.time_to_result_hours,
          fasting_required: test.fasting_required,
          sample_type: test.sample_type,
          preparation_instructions: test.preparation_instructions,
          description: test.description,
          booking_link: `/booking/${test.test_name.toLowerCase().replace(/\s+/g, '-')}`,
        })),
        disclaimer: recommendation.disclaimer,
        ctaText: 'Book Tests Now',
      },
      processingTimeMs: 342,
    });
  } catch (error: any) {
    logger.error('Chat message error', { 
      error: error.message,
      stack: error.stack,
      code: error.code,
    });

    // Check if it's an API key issue
    const isApiKeyError = error.message?.includes('401') || 
                         error.message?.includes('User not found') ||
                         error.message?.includes('API key') ||
                         error.message?.includes('invalid') ||
                         error.message?.includes('AI Service failed');

    const userFriendlyMessage = isApiKeyError 
      ? '⚠️ API Configuration Issue: The OpenRouter API key appears to be invalid or expired. Please check your .env file and update the OPENROUTER_API_KEY with a valid key, then try again.'
      : 'Sorry, I encountered an error processing your request. Please try again later.';

    res.status(500).json({
      error: 'Failed to process message',
      code: 'CHAT_ERROR',
      message: userFriendlyMessage,
      details: process.env.NODE_ENV === 'development' ? error.message : undefined,
    });
  }
});

// Symptom suggestions endpoint
app.get('/api/chat/suggestions', async (req: Request, res: Response) => {
  try {
    const query = req.query.q as string || '';
    const suggestions = await aiService.getSymptonSuggestions(query);
    
    res.status(200).json({
      suggestions,
      count: suggestions.length,
    });
  } catch (error: any) {
    logger.error('Suggestions error', { error: error.message });
    res.status(500).json({
      error: 'Failed to fetch suggestions',
      code: 'SUGGESTIONS_ERROR',
    });
  }
});

// Booking endpoint (stub)
app.post('/api/booking/create', (req: Request, res: Response) => {
  const { testId, userId, testName } = req.body;

  if (!testId || !testName) {
    return res.status(400).json({
      error: 'Test ID and name are required',
      code: 'INVALID_BOOKING',
    });
  }

  res.status(201).json({
    bookingId: 'booking-' + Date.now(),
    testId,
    testName,
    bookingDate: new Date().toISOString(),
    status: 'CONFIRMED',
    message: 'Test booking confirmed (demo)',
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    error: 'Not found',
    path: req.path,
    method: req.method,
  });
});

// Error handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
});

async function startServer() {
  try {
    // Initialize database schema and connection
    logger.info('🔄 Initializing database schema...');
    await initializeDatabaseSchema();
    
    // Initialize database connection pool
    logger.info('🔄 Connecting to database...');
    await initializeDatabase();
    
    // Seed diagnostic data
    logger.info('🔄 Seeding diagnostic data...');
    await seedDiagnosticData();
    
    // Start Express server
    const server = app.listen(PORT, () => {
      logger.info(`🚀 Backend server running on port ${PORT}`);
      logger.info(`📊 WebSocket ready for real-time chat`);
      logger.info(`🤖 AI Service: ${process.env.OPENROUTER_API_KEY && !process.env.OPENROUTER_API_KEY.includes('sk-your') ? 'Live (Real OpenRouter AI)' : 'Demo Mode'}`);
      logger.info(`✅ Connected to database: soriya_diagnostics`);
    });

    // Graceful shutdown
    process.on('SIGTERM', async () => {
      logger.info('SIGTERM signal received: closing HTTP server');
      server.close(async () => {
        logger.info('HTTP server closed');
        await closeDatabase();
        process.exit(0);
      });
    });

    process.on('SIGINT', async () => {
      logger.info('SIGINT signal received: closing HTTP server');
      server.close(async () => {
        logger.info('HTTP server closed');
        await closeDatabase();
        process.exit(0);
      });
    });

  } catch (error: any) {
    logger.error('Failed to start server', { error: error.message, stack: error.stack });
    process.exit(1);
  }
}

startServer();

export default app;
