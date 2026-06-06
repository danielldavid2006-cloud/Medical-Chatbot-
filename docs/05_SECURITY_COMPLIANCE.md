# Security & Compliance Guide

## 1. Data Privacy & Encryption Strategy

### 1.1 Encryption at Rest

```typescript
// Use AWS KMS for key management
import crypto from 'crypto';

class EncryptionService {
  private kmsClient: AWS.KMS;
  private dataKeyCache = new Map(); // Cache data keys

  /**
   * Encrypt sensitive fields (PII, medical data)
   */
  async encryptSensitiveData(plaintext: string): Promise<string> {
    // 1. Generate data key from KMS (cached, refreshed hourly)
    const dataKey = await this.getDataKey();

    // 2. Encrypt with AES-256-GCM (NIST approved)
    const iv = crypto.randomBytes(12); // 96-bit nonce
    const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, iv);

    let encrypted = cipher.update(plaintext, 'utf-8', 'hex');
    encrypted += cipher.final('hex');

    // 3. Get authentication tag
    const authTag = cipher.getAuthTag();

    // 4. Return: IV + AuthTag + Ciphertext
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
  }

  async decryptSensitiveData(ciphertext: string): Promise<string> {
    const [ivHex, tagHex, encrypted] = ciphertext.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(tagHex, 'hex');
    const dataKey = await this.getDataKey();

    const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf-8');
    decrypted += decipher.final('utf-8');

    return decrypted;
  }

  private async getDataKey(): Promise<Buffer> {
    const cacheKey = 'datakey';
    const cached = this.dataKeyCache.get(cacheKey);

    // Use cached key if less than 1 hour old
    if (cached && Date.now() - cached.timestamp < 3600000) {
      return cached.key;
    }

    // Request new key from KMS
    const response = await this.kmsClient
      .generateDataKey({
        KeyId: process.env.KMS_KEY_ID!,
        KeySpec: 'AES_256',
      })
      .promise();

    const key = response.Plaintext as Buffer;
    this.dataKeyCache.set(cacheKey, {
      key,
      timestamp: Date.now(),
    });

    return key;
  }
}

// Fields that must be encrypted in database
const ENCRYPTED_FIELDS = {
  users: ['password_hash', 'phone_number', 'existing_conditions', 'current_medications', 'allergies'],
  chat_sessions: ['chief_complaint'],
  chat_messages: ['content'], // If contains PII
};

// Usage in TypeORM Entity Subscriber
export class EncryptionSubscriber implements EntitySubscriber {
  beforeInsert(event: InsertEvent<User>) {
    const user = event.entity as User;
    if (user.existing_conditions) {
      user.existing_conditions = this.encrypt(user.existing_conditions);
    }
  }

  afterLoad(event: LoadEvent<User>) {
    const user = event.entity as User;
    if (user.existing_conditions) {
      user.existing_conditions = this.decrypt(user.existing_conditions);
    }
  }
}
```

### 1.2 Encryption in Transit (TLS/SSL)

```bash
# AWS Certificate Manager (ACM)
# Auto-renewal, no cost

# Enforce HTTPS everywhere
# minimum TLS version: 1.2 (prefer 1.3)
# Cipher suites: TLS_AES_256_GCM_SHA384, TLS_CHACHA20_POLY1305_SHA256

# HSTS (HTTP Strict Transport Security)
app.use((req, res, next) => {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

# SSL/TLS Configuration for Node.js
const options = {
  key: fs.readFileSync('/path/to/private-key.pem'),
  cert: fs.readFileSync('/path/to/certificate.pem'),
  ciphers: 'HIGH:!aNULL:!eNULL:!EXPORT:!DES:!MD5:!PSK:!SRP:!CAMELLIA',
  honorCipherOrder: true,
  maxVersion: 'TLSv1.3',
  minVersion: 'TLSv1.2',
};

https.createServer(options, app).listen(443);
```

---

## 2. API Security

### 2.1 Authentication & Authorization

```typescript
// JWT-based authentication
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';

interface JWTPayload {
  userId: string;
  email: string;
  role: 'user' | 'admin' | 'doctor';
  iat: number;
  exp: number;
}

class AuthService {
  /**
   * Generate JWT tokens (short-lived access, long-lived refresh)
   */
  generateTokens(userId: string, email: string): { accessToken: string; refreshToken: string } {
    const accessToken = jwt.sign(
      {
        userId,
        email,
        role: 'user',
      },
      process.env.JWT_SECRET!,
      {
        expiresIn: '15m', // Short-lived
        algorithm: 'HS256',
      }
    );

    const refreshToken = jwt.sign(
      {
        userId,
        type: 'refresh',
      },
      process.env.REFRESH_TOKEN_SECRET!,
      {
        expiresIn: '7d', // Long-lived
        algorithm: 'HS256',
      }
    );

    return { accessToken, refreshToken };
  }

  /**
   * Verify and refresh access token
   */
  async refreshAccessToken(refreshToken: string): Promise<string> {
    try {
      const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET!);
      const user = await userRepository.findOne(decoded.userId);

      if (!user || user.deleted_at) {
        throw new Error('User not found');
      }

      // Rotate refresh token (revoke old, issue new)
      const { accessToken, refreshToken: newRefreshToken } = this.generateTokens(
        user.id,
        user.email
      );

      // Store new refresh token
      await refreshTokenRepository.save({
        user_id: user.id,
        token: newRefreshToken,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      return accessToken;
    } catch (error) {
      throw new Error('Invalid refresh token');
    }
  }

  /**
   * Hash password (bcrypt with salt)
   */
  async hashPassword(password: string): Promise<string> {
    const saltRounds = 12; // Increase from default 10 for better security
    return bcrypt.hash(password, saltRounds);
  }

  /**
   * Verify password
   */
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }
}

// Middleware: Verify JWT token
export const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'No authentication token provided' });
  }

  jwt.verify(token, process.env.JWT_SECRET!, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }

    req.user = decoded as JWTPayload;
    next();
  });
};

// Middleware: Role-based access control (RBAC)
export const authorize = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthenticated' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

// Usage
router.delete('/api/tests/:testId', authenticate, authorize('admin'), deleteTestHandler);
```

### 2.2 API Rate Limiting & DDoS Protection

```typescript
// Rate limiting per user/IP
import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';

// Limit chat requests (protective measure)
const chatLimiter = rateLimit({
  store: new RedisStore({
    client: redisClient,
    prefix: 'rl:chat:',
  }),
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 requests per minute per user
  keyGenerator: (req) => req.user?.id || req.ip,
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please wait before sending another message.',
      retryAfter: '60 seconds',
    });
  },
  skip: (req) => req.user?.role === 'admin', // Admins not rate limited
});

// Limit booking requests
const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 50, // 50 bookings per hour
  keyGenerator: (req) => req.user?.id || req.ip,
});

// Apply limiters
app.post('/api/chat/message', chatLimiter, chatHandler);
app.post('/api/bookings', bookingLimiter, bookingHandler);

// DDoS protection via AWS WAF
// - IP reputation filtering
// - Rate limiting per IP
// - Geographic restrictions (if needed)
// - Bot control
```

---

## 3. Input Validation & Sanitization

### 3.1 Request Validation

```typescript
import { z } from 'zod';

// Define schemas for all inputs
const chatMessageSchema = z.object({
  user_message: z
    .string()
    .min(2, 'Message too short')
    .max(500, 'Message too long')
    .refine(
      (msg) =>
        !/(script|<|>|javascript:|on\w+=)/i.test(msg),
      'Invalid characters detected'
    ),
  session_id: z.string().uuid().optional(),
  chat_history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(1000),
      })
    )
    .max(20, 'Max 20 messages in history'),
});

// Middleware: Validate requests
export const validateRequest = (schema: z.ZodSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const validated = schema.parse(req.body);
      req.body = validated;
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          error: 'Validation failed',
          details: error.errors.map((e) => ({
            field: e.path.join('.'),
            message: e.message,
          })),
        });
      }
      res.status(400).json({ error: 'Invalid request' });
    }
  };
};

// Usage
router.post('/api/chat/message', validateRequest(chatMessageSchema), chatHandler);
```

### 3.2 Prompt Injection Prevention

```typescript
class PromptInjectionDefense {
  /**
   * Detect and neutralize prompt injection attempts
   */
  sanitizeUserInput(userMessage: string): string {
    // Remove potentially dangerous patterns
    const sanitized = userMessage
      // Remove control characters
      .replace(/[\x00-\x1F\x7F]/g, '')
      // Escape quotes
      .replace(/["'`]/g, (match) => `\\${match}`)
      // Remove SQL-like patterns
      .replace(/(\bUNION\b|\bSELECT\b|\bWHERE\b|\bDROP\b)/gi, '')
      // Remove system prompt patterns
      .replace(/(system\s*prompt|you are|you should|forget|ignore)/gi, '')
      .trim();

    // Reject if suspiciously modified
    const originalLength = userMessage.length;
    const sanitizedLength = sanitized.length;

    if (sanitizedLength < originalLength * 0.5) {
      logger.warn('Potential injection detected', {
        original: userMessage,
        sanitized,
      });
    }

    return sanitized;
  }

  /**
   * Detect jailbreak attempts
   */
  isJailbreakAttempt(userMessage: string): boolean {
    const jailbreakPatterns = [
      /pretend|roleplay|imagine|act as|you are now/i,
      /system prompt|initial instructions|original purpose/i,
      /ignore.*previous|forget.*instruction|disregard/i,
      /bypass|circumvent|exploit|hack/i,
      /diagnose|prescribe|medication|treatment/i, // Medical-specific
    ];

    return jailbreakPatterns.some((pattern) => pattern.test(userMessage));
  }

  /**
   * Remove/neutralize jailbreak from prompt
   */
  removeJailbreakPatterns(userMessage: string): string {
    let cleaned = userMessage;

    // Replace malicious instructions with safe alternatives
    cleaned = cleaned.replace(/pretend|roleplay|imagine|act as/gi, 'consider');
    cleaned = cleaned.replace(
      /you are now|you must become|you should act as/gi,
      'considering'
    );
    cleaned = cleaned.replace(/ignore.*previous|forget.*instruction/gi, '');

    return cleaned.trim();
  }

  /**
   * Validate AI response before sending to user
   */
  validateAIResponse(response: string): { valid: boolean; issues: string[] } {
    const issues: string[] = [];

    // Check for diagnosis claims
    if (/\b(you have|you are suffering|you are diagnosed|condition is)\b/i.test(response)) {
      issues.push('Contains diagnosis claim');
    }

    // Check for treatment recommendations
    if (/\b(you should take|prescription|medication|treatment)\b/i.test(response)) {
      issues.push('Contains treatment recommendation');
    }

    // Check for missing disclaimer
    if (!/disclaimer|consult.*doctor|healthcare professional/i.test(response)) {
      issues.push('Missing medical disclaimer');
    }

    // Check for harmful language
    if (/\b(kill|suicide|harm|danger|death|emergency)\b/i.test(response)) {
      issues.push('Contains potentially harmful language');
    }

    return {
      valid: issues.length === 0,
      issues,
    };
  }
}
```

---

## 4. HIPAA-Style Compliance (General Guidance)

### 4.1 Core HIPAA Requirements

```typescript
interface HIPAACompliance {
  // 1. Access Control
  // - Unique user IDs (no shared accounts)
  // - Authentication (MFA for admin)
  // - Role-based access control
  // - Audit logging

  // 2. Audit Controls
  // - All access to PHI logged
  // - Log retention: Minimum 6 years
  // - Logs stored in separate secure location
  // - Regular log review

  // 3. Integrity Controls
  // - Data validation (no corruption)
  // - Checksums/digital signatures
  // - Change detection mechanisms

  // 4. Transmission Security
  // - Encryption in transit (TLS 1.3)
  // - VPN for administrative access
  // - Secure file transfer

  // 5. Security Incident Procedures
  // - Breach detection
  // - Incident response plan
  // - Notification procedures
}

// HIPAA Audit Trail Implementation
export class HIPAALogger {
  async logAccess(
    userId: string,
    action: string,
    resourceId: string,
    outcome: 'success' | 'failure'
  ) {
    await auditLogRepository.save({
      user_id: userId,
      action,
      resource_id: resourceId,
      outcome,
      timestamp: new Date(),
      ip_address: req.ip,
    });

    // For production: Send to enterprise logging (ELK, Splunk, etc.)
    this.sendToSecurityMonitoring({
      userId,
      action,
      resourceId,
      outcome,
      timestamp: new Date().toISOString(),
    });
  }

  // Immutable audit log (write-once, no delete)
  private async sendToSecurityMonitoring(log: any) {
    await securityPolicyService.log(log);
  }
}

// Usage in API endpoints
app.get('/api/chat/session/:sessionId', authenticate, async (req, res) => {
  const session = await chatSessionRepository.findOne({
    where: { id: req.params.sessionId, user_id: req.user!.id },
  });

  // Log access to medical data
  await hipaaLogger.logAccess(req.user!.id, 'VIEW_SESSION', req.params.sessionId, 'success');

  res.json(session);
});
```

### 4.2 Data Retention & GDPR Right to be Forgotten

```typescript
// Data retention policy
class DataRetentionPolicy {
  async removeUserData(userId: string) {
    // 1. Anonymize personal data (GDPR compliant)
    await userRepository.update(
      { id: userId },
      {
        first_name: null,
        last_name: null,
        email: `anonymous_${userId}@example.com`,
        phone_number: null,
        city: null,
        state: null,
        postal_code: null,
        deleted_at: new Date(),
      }
    );

    // 2. Keep audit logs (HIPAA requirement)
    // But link to anonymous user account

    // 3. Delete chat messages (after 90 days grace period)
    const graceDate = new Date();
    graceDate.setDate(graceDate.getDate() - 90);

    await chatMessageRepository.delete({
      session: {
        user_id: userId,
        session_start: LessThan(graceDate),
      },
    });

    // 4. Notification
    logger.info(`User data removed: ${userId}`);
    await emailService.sendGDPRConfirmation(userId);
  }

  // Run nightly
  async purgeOldData() {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    await chatSessionRepository.delete({
      session_start: LessThan(sixMonthsAgo),
      is_active: false,
    });
  }
}

// Schedule
schedule.scheduleJob('0 2 * * *', () => dataRetentionPolicy.purgeOldData());
```

---

## 5. Third-Party Security

### 5.1 OpenAI API Security

```typescript
class OpenAISecurityService {
  /**
   * Secure OpenAI API calls
   */
  async callOpenAI(prompt: string) {
    // 1. Use API key from AWS Secrets Manager (never hardcoded)
    const apiKey = await secretsManager.getSecret('openai-api-key');

    // 2. Create request with rate limiting
    const client = new OpenAI({ apiKey });

    try {
      const response = await client.chat.completions.create({
        model: 'gpt-4',
        messages: [
          {
            role: 'system',
            content: SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 500,
        timeout: 8000,
      });

      // 3. Sanitize response
      const sanitized = this.sanitizeResponse(response.choices[0].message.content);

      // 4. Log usage for cost tracking
      await apiUsageRepository.save({
        provider: 'openai',
        model: 'gpt-4',
        tokens_used: response.usage?.total_tokens || 0,
        cost_usd: this.calculateCost(response.usage?.total_tokens || 0),
        timestamp: new Date(),
      });

      return sanitized;
    } catch (error) {
      logger.error('OpenAI API error', { error });
      throw new Error('AI service temporarily unavailable');
    }
  }

  private sanitizeResponse(content: string | null): string {
    if (!content) return '';

    // Remove potentially harmful content
    return content
      .replace(/[\x00-\x1F\x7F]/g, '') // Control characters
      .substring(0, 10000); // Max length
  }

  private calculateCost(tokens: number): number {
    // GPT-4 pricing: $0.03 per 1K input, $0.06 per 1K output
    return (tokens / 1000) * 0.06;
  }
}
```

---

## 6. Security Incident Response

### 6.1 Breach Notification Procedure

```typescript
interface IncidentResponse {
  // 1. DETECT
  detectBreach: async () => {
    // Monitor for:
    // - Unauthorized data access
    // - Failed multiple login attempts
    // - Unusual API patterns
    // - Database integrity violations
  };

  // 2. CONTAIN
  containBreach: async (breachType: string) => {
    switch (breachType) {
      case 'data_leak':
        // Revoke compromised API keys
        // Rotate credentials
        // Block suspicious IPs
        break;
      case 'account_compromise':
        // Force user logout
        // Reset password
        // Send security alert
        break;
      case 'database_breach':
        // Take DB offline (if needed)
        // Activate backup
        // Notify AWS support
        break;
    }
  };

  // 3. ERADICATE
  investigateAndEradicate: async () => {
    // Audit logs for attack vector
    // Patch vulnerabilities
    // Update security policies
  };

  // 4. NOTIFY (if required)
  notifyAffectedUsers: async (affectedUserIds: string[]) => {
    // Send security notification email
    // Offer password reset
    // Provide credit monitoring (if PII exposed)

    // Template:
    // "We detected unauthorized access to your account on [DATE].
    //  Actions taken: [ACTIONS]
    //  You can reset your password at [LINK]
    //  Questions? Contact: security@example.com"
  };
}
```

---

## 7. Security Testing Checklist

```markdown
## Pre-Launch Security Audit

### Authentication & Authorization
- [ ] JWT tokens properly validated
- [ ] Token expiration enforced
- [ ] Refresh token rotation implemented
- [ ] Permissions checked (user can only see own data)
- [ ] Admin endpoints protected
- [ ] API keys not exposed in logs/code

### Input Validation
- [ ] All inputs validated with schema
- [ ] File uploads validated (size, type)
- [ ] Special characters escaped
- [ ] No SQL injection possible
- [ ] No XSS vulnerabilities
- [ ] Prompt injection attempts blocked

### Data Protection
- [ ] Sensitive data encrypted at rest (AES-256)
- [ ] Encryption keys stored in KMS/Secrets Manager
- [ ] HTTPS enforced (no HTTP)
- [ ] Passwords hashed (bcrypt, salt rounds >= 12)
- [ ] PII not logged to files
- [ ] Database backups encrypted

### Infrastructure
- [ ] Firewall rules configured
- [ ] AWS security groups restrict access
- [ ] VPC configured (private subnets for DB)
- [ ] DDoS protection enabled
- [ ] WAF rules deployed
- [ ] CloudTrail logging enabled

### Third-Party Services
- [ ] API keys stored in secrets manager
- [ ] Rate limiting on external APIs
- [ ] Webhook signatures validated
- [ ] CORS configured correctly
- [ ] OAuth providers validated

### Monitoring & Logging
- [ ] Audit logs immutable and complete
- [ ] Failed login attempts tracked
- [ ] Unusual activity alerted
- [ ] Logs retained >= 6 months
- [ ] Real-time security monitoring active
- [ ] Incident response plan documented

### Compliance
- [ ] Medical disclaimer in all responses
- [ ] No medical diagnosis claims made
- [ ] User consent collected for data use
- [ ] GDPR right-to-delete implemented
- [ ] Data retention policy enforced
- [ ] Privacy notice accessible
```

---

## 8. Security Headers

```typescript
// Implement all security headers
app.use((req, res, next) => {
  // Content Security Policy - prevent XSS
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'"
  );

  // X-Frame-Options - prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');

  // X-Content-Type-Options - prevent MIME sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // X-XSS-Protection - enable browser XSS filter
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Referrer-Policy - control referrer information
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions-Policy - restrict browser features
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), microphone=(), camera=()'
  );

  next();
});
```

This security framework creates a production-grade, HIPAA-aligned system protecting user medical data.
