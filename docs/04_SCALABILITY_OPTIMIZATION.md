# Scalability & Performance Optimization Guide

## 1. Handling 10K+ Daily Users

### 1.1 Load Calculations for 10K Daily Users

```
Assumptions:
- 10,000 users/day
- Average session: 4 chat messages and 1 booking
- Peak hours: 9 AM - 6 PM (9 hours)
- Regular hours peak at 2x average load

Peak Concurrent Users:
- Daily load spread over 9 hours: 10,000 / 9 = ~1,111 users/hour
- Peak hour multiplier: 2x = ~2,222 users/hour
- Average concurrent: 2,222 / 60 = ~37 concurrent users
- Peak burst: 100-150 concurrent users (handle spike)

Requests Per Second (RPS):
- Total messages: 10,000 users × 4 messages = 40,000 requests/day
- RPS = 40,000 / (9 hours × 3600) ≈ 1.2 RPS average
- Peak: 1.2 × 2.5 (spike factor) ≈ 3 RPS peak

API Response Requirements:
- P95 latency: <500ms (user experience)
- P99 latency: <2s (acceptable)
- Availability: 99.9% (max 43 minutes downtime/month)
- Error rate: <0.1% (less than 40 errors/day)
```

### 1.2 Server Sizing

```
Backend Servers:
- Instance: AWS t4g.large (2 vCPU, 8GB RAM)
- Number: 2-4 instances (auto-scaling 2-10 during peak)
- Cost: $0.10/hour × 24 × 30 × 4 avg = ~$288/month baseline

PostgreSQL Database:
- Instance: AWS RDS db.t4g.large (2 vCPU, 8GB RAM)
- Multi-AZ enabled (high availability)
- 100 GB SSD gp3
- Backup: Daily, retained 30 days
- Cost: ~$150/month

Redis Cache:
- Instance: AWS ElastiCache cache.t4g.medium (1 vCPU, 1.4GB)
- Memory: Sufficient for 24-hour test result caching
- Cost: ~$50/month

Total Monthly Infrastructure:
- Servers: $288
- Database: $150
- Cache: $50
- Load Balancer: $20
- Network/Storage: $40
- TOTAL: ~$548/month (scales to $1,500 at peak)
```

---

## 2. Caching Strategy

### 2.1 Multi-Layer Cache Architecture

```
┌─────────────────────────────────────┐
│   Browser/Client Cache (60 min)     │
│   - Test list by category           │
│   - User profile                    │
└──────────────────┬──────────────────┘
                   │
┌──────────────────▼──────────────────┐
│   CDN Cache (CloudFront)            │
│   - Static assets                   │
│   - JavaScript bundles              │
│   - CSS files                       │
│   TTL: 24 hours                     │
└──────────────────┬──────────────────┘
                   │
┌──────────────────▼──────────────────┐
│   Application Cache (Redis)         │
└──────────────────┬──────────────────┘
    │              │              │
    ▼              ▼              ▼
┌──────────┐ ┌──────────┐ ┌──────────┐
│ Test     │ │ Session  │ │ Search   │
│ Results  │ │ Data     │ │ Results  │
│TTL: 24h  │ │TTL: 4h   │ │TTL: 1h   │
└──────────┘ └──────────┘ └──────────┘
    │              │              │
    └──────────────┬──────────────┘
                   │
        ┌──────────▼─────────────┐
        │   PostgreSQL Database  │
        │   (Source of Truth)    │
        └────────────────────────┘
```

### 2.2 Cache Implementation

```typescript
// Redis Cache Keys Structure
interface CacheKeys {
  // Test recommendations (TTL: 24 hours)
  tests:keyword_hash: 'tests:{sha256_hash(keywords)}',
  tests:popular:category: 'tests:popular:{category}',
  
  // Session data (TTL: 4 hours)
  session:user_id: 'session:{uuid}',
  session:messages: 'session:{uuid}:messages',
  
  // User data (TTL: 1 hour)
  user:profile: 'user:{uuid}:profile',
  user:bookings: 'user:{uuid}:bookings',
  
  // Search suggestions (TTL: 12 hours)
  suggestions:symptoms: 'suggestions:symptoms:{query_prefix}',
  
  // API rate limits (TTL: 60 seconds)
  ratelimit:user: 'rl:user:{uuid}',
  ratelimit:ip: 'rl:ip:{ip_address}'
}

// Cache Implementation
class CacheService {
  async getOrSet<T>(
    key: string,
    ttl: number,
    factory: () => Promise<T>
  ): Promise<T> {
    try {
      // 1. Try cache
      const cached = await redis.get(key);
      if (cached) return JSON.parse(cached);
      
      // 2. Cache miss, fetch from source
      const data = await factory();
      
      // 3. Store in cache
      await redis.setEx(key, ttl, JSON.stringify(data));
      
      return data;
    } catch (error) {
      // Cache error doesn't block request
      logger.warn('Cache error, falling back to direct query', { key, error });
      return factory();
    }
  }

  async invalidate(pattern: string): Promise<void> {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  }
}

// Usage Example
const tests = await cacheService.getOrSet(
  `tests:${keywordHash}`,
  86400, // 24 hours
  () => testSearchService.searchTests(keywords)
);
```

### 2.3 Cache Warming (Pre-populate Cache)

```typescript
// Run during off-peak hours (3 AM UTC)
async function warmCache() {
  const categories = await database.query(
    'SELECT DISTINCT category FROM diagnostic_tests'
  );

  for (const { category } of categories) {
    // Pre-fetch popular tests
    const tests = await testSearchService.getTrendingTests(5);
    await redis.setEx(
      `tests:popular:${category}`,
      86400,
      JSON.stringify(tests)
    );
  }

  // Pre-fetch common symptoms
  const topSymptoms = await database.query(
    'SELECT keyword FROM symptom_keywords ORDER BY mention_frequency DESC LIMIT 100'
  );

  for (const { keyword } of topSymptoms) {
    const suggestions = await testSearchService.getTestNameSuggestions(keyword.substring(0, 3), 5);
    await redis.setEx(
      `suggestions:${keyword.substring(0, 3)}`,
      43200, // 12 hours
      JSON.stringify(suggestions)
    );
  }

  logger.info('Cache warming complete');
}

// Schedule with cron
schedule.scheduleJob('0 3 * * *', warmCache);
```

---

## 3. Database Optimization

### 3.1 Query Performance Tuning

```sql
-- 1. Index on frequently searched columns
CREATE INDEX CONCURRENTLY idx_tests_category_active 
ON diagnostic_tests(category) 
WHERE is_active = true;

-- 2. Composite index for common filter combinations
CREATE INDEX CONCURRENTLY idx_tests_category_price 
ON diagnostic_tests(category, price_inr) 
WHERE is_active = true;

-- 3. Partial index for active tests (most queries)
CREATE INDEX CONCURRENTLY idx_tests_active_booking 
ON diagnostic_tests(booking_count DESC) 
WHERE is_active = true;

-- 4. Expression index for case-insensitive search
CREATE INDEX CONCURRENTLY idx_tests_name_lower 
ON diagnostic_tests(LOWER(test_name));

-- 5. BRIN index for time-series data (efficient for large tables)
CREATE INDEX CONCURRENTLY idx_messages_created_brin 
ON chat_messages USING BRIN (created_at);

-- 6. GiST index for full-text search
CREATE INDEX CONCURRENTLY idx_tests_fts_gist 
ON diagnostic_tests USING GiST (search_vector);

-- Analyze query plans
EXPLAIN ANALYZE
SELECT * FROM diagnostic_tests 
WHERE category = 'Hematology' AND is_active = true
ORDER BY booking_count DESC
LIMIT 5;
```

### 3.2 Query Optimization Patterns

```typescript
// ❌ BAD: N+1 queries (1,000 tests = 1,001 queries)
const tests = await testRepository.find({ category: 'Hematology' });
for (const test of tests) {
  test.symptoms = await symptomRepository.find({ test_id: test.id });
}

// ✓ GOOD: Single query with join
const tests = await testRepository
  .createQueryBuilder('t')
  .leftJoinAndSelect('t.symptoms', 's')
  .where('t.category = :category', { category: 'Hematology' })
  .getMany();

// ❌ BAD: Load all fields you don't need
const users = await userRepository.find();

// ✓ GOOD: Select only required columns
const users = await userRepository
  .createQueryBuilder('u')
  .select(['u.id', 'u.email', 'u.created_at'])
  .getMany();

// ❌ BAD: No pagination for large result sets
const allMessages = await messageRepository.find();

// ✓ GOOD: Paginate with limit/offset
const [messages, total] = await messageRepository.findAndCount({
  take: 20,
  skip: (page - 1) * 20,
  order: { created_at: 'DESC' }
});
```

---

## 4. Search Optimization

### 4.1 Full-Text Search vs Keyword Matching

```
Decision Matrix:

Query Type          | Method      | Latency | Accuracy
─────────────────────────────────────────────────────
"tired"             | Keyword     | <10ms   | 100%
"fatigue symptoms"  | Keyword     | <20ms   | 90%
"I feel exhausted"  | FTS + Cache | <50ms   | 95%
Ambiguous query     | AI + FTS    | <1s     | 98%
```

### 4.2 Search Implementation Strategy

```typescript
class OptimizedSearchService {
  async searchWithFallback(keywords: string[]): Promise<DiagnosticTest[]> {
    // 1. Calculate confidence from keywords
    const confidence = this.calculateConfidence(keywords);

    if (confidence > 0.8) {
      // High confidence: Use fast keyword path
      return this.keywordSearch(keywords);
    } else if (confidence > 0.5) {
      // Medium confidence: Use FTS with caching
      const cacheKey = this.generateCacheKey(keywords);
      return this.getCachedOrSearch(cacheKey, () =>
        this.fullTextSearch(keywords)
      );
    } else {
      // Low confidence: Use AI + FTS
      return this.aiEnhancedSearch(keywords);
    }
  }

  // Parallel search optimization
  async parallelSearch(keywords: string[]): Promise<DiagnosticTest[]> {
    const [keywordResults, ftsResults, categoryResults] = await Promise.all([
      this.keywordSearch(keywords),
      this.fullTextSearch(keywords),
      this.categorySearch(this.extractCategories(keywords)),
    ]);

    return this.blendResults([keywordResults, ftsResults, categoryResults]);
  }
}
```

---

## 5. Async Processing & Job Queue

### 5.1 Background Jobs for Non-Critical Operations

```typescript
// Use Bull for job queue
import Queue from 'bull';

const bookingQueue = new Queue('bookings', {
  redis: {
    host: process.env.REDIS_HOST,
    port: process.env.REDIS_PORT,
  },
});

// Job: Send booking confirmation email
bookingQueue.process(async (job) => {
  const { userId, bookingId } = job.data;
  await emailService.sendBookingConfirmation(userId, bookingId);
});

// Job: Generate PDF report
bookingQueue.process('generateReport', async (job) => {
  const { testId, userId } = job.data;
  await reportService.generateAndUpload(testId, userId);
});

// Enqueue jobs without blocking response
app.post('/api/bookings', async (req, res) => {
  const booking = await bookingService.create(req.body);

  // Queue async tasks
  await bookingQueue.add({
    userId: booking.user_id,
    bookingId: booking.id,
  });

  // Return response immediately
  res.status(201).json(booking);
});
```

---

## 6. Monitoring & Alerting

### 6.1 Key Performance Indicators (KPIs)

```
Metric                  | Target     | Alert Threshold
────────────────────────────────────────────────────
API Response Time       | <500ms     | >1000ms
Database Query Time     | <100ms     | >300ms
Cache Hit Rate          | >70%       | <50%
Error Rate              | <0.1%      | >0.5%
CPU Utilization         | <60%       | >80%
Memory Utilization      | <70%       | >85%
Disk Utilization        | <70%       | >85%
Availability            | 99.9%      | <99.5%
RPS per Instance        | 10-20      | >50
Queue Depth             | <100       | >500
```

### 6.2 Monitoring Implementation

```typescript
// Prometheus metrics
import prometheus from 'prom-client';

const httpRequestDuration = new prometheus.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.5, 1, 2, 5],
});

const databaseQueryDuration = new prometheus.Histogram({
  name: 'db_query_duration_seconds',
  help: 'Duration of database queries',
  labelNames: ['query_type'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1],
});

const cacheHits = new prometheus.Counter({
  name: 'cache_hits_total',
  help: 'Total cache hits',
  labelNames: ['cache_type'],
});

// Middleware for request tracking
app.use((req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000;
    httpRequestDuration
      .labels(req.method, req.route?.path || req.path, res.statusCode)
      .observe(duration);
  });

  next();
});

// Expose metrics endpoint
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', prometheus.register.contentType);
  res.end(await prometheus.register.metrics());
});
```

### 6.3 Alerting Rules (Prometheus)

```yaml
# alerts.yml
groups:
  - name: application_alerts
    interval: 30s
    rules:
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) > 0.001
        for: 5m
        annotations:
          summary: "High error rate detected"

      - alert: SlowDatabaseQueries
        expr: histogram_quantile(0.95, db_query_duration_seconds) > 0.3
        for: 5m
        annotations:
          summary: "Database queries are slow"

      - alert: LowCacheHitRate
        expr: |
          rate(cache_hits_total[5m]) / 
          rate(cache_requests_total[5m]) < 0.5
        for: 10m
        annotations:
          summary: "Cache hit rate below 50%"

      - alert: HighMemoryUsage
        expr: container_memory_usage_bytes / container_spec_memory_limit_bytes > 0.85
        for: 5m
        annotations:
          summary: "Memory usage above 85%"
```

---

## 7. AutoScaling Configuration

### 7.1 AWS ECS AutoScaling Policy

```bash
# Target Tracking Scaling
aws autoscaling put-scaling-policy \
  --auto-scaling-group-name diagnostic-chatbot-asg \
  --policy-name cpu-scaling \
  --policy-type TargetTrackingScaling \
  --target-tracking-configuration \
    TargetValue=70,PredefinedMetricSpecification='{PredefinedMetricType=ASGAverageCPUUtilization}',ScaleOutCooldown=60,ScaleInCooldown=300

# Memory-based scaling
aws autoscaling put-scaling-policy \
  --auto-scaling-group-name diagnostic-chatbot-asg \
  --policy-name memory-scaling \
  --policy-type TargetTrackingScaling \
  --target-tracking-configuration \
    TargetValue=80,PredefinedMetricSpecification='{PredefinedMetricType=ASGAverageMemoryUtilization}'
```

### 7.2 Scaling Policies

```
Scale Up:
- CPU > 75% for 2 min → Add 1 instance (max 10)
- Memory > 80% for 2 min → Add 1 instance
- Queue depth > 500 → Add 2 instances

Scale Down:
- CPU < 30% for 10 min → Remove 1 instance (min 2)
- Memory < 40% for 10 min → Remove 1 instance
- Request rate low → Consolidate instances
```

---

## 8. Load Testing

### 8.1 Load Test with k6

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export let options = {
  stages: [
    { duration: '2m', target: 10 },   // Ramp to 10 users
    { duration: '5m', target: 50 },   // Ramp to 50 users
    { duration: '10m', target: 100 }, // Ramp to 100 users
    { duration: '5m', target: 50 },   // Ramp down to 50 users
    { duration: '2m', target: 0 },    // Ramp down to 0
  ],
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<2000'],
    http_req_failed: ['rate<0.1'],
  },
};

export default function () {
  // Test chat endpoint
  const payload = JSON.stringify({
    user_message: 'I feel tired and my hair falls out',
    session_id: null,
    chat_history: [],
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${__ENV.AUTH_TOKEN}`,
    },
  };

  const res = http.post(
    'http://localhost:3000/api/chat/message',
    payload,
    params
  );

  check(res, {
    'status is 200': (r) => r.status === 200,
    'response time < 500ms': (r) => r.timings.duration < 500,
    'has tests': (r) => JSON.parse(r.body).recommendation.tests.length > 0,
  });

  sleep(1);
}
```

### 8.2 Running Load Tests

```bash
# Regular load test
k6 run --vus 100 --duration 30s load-test.js

# With custom environment
k6 run \
  --environment production \
  --vus 500 \
  --duration 5m \
  load-test.js

# Generate report
k6 run --out=json=results.json load-test.js
k6 show results.json
```

---

## 9. Cost Optimization

### 9.1 Cost Reduction Strategies

```
Area              | Current | Optimization      | Savings
─────────────────────────────────────────────────
Servers           | $288/mo | Auto-scale 2-10   | 60% variance
Database          | $150/mo | Read replicas RDS | 15%
Cache             | $50/mo  | Cluster mode      | 20%
API Calls (LLM)   | $45/day | Use GPT-3.5-turbo | 65%
Bandwidth         | $40/mo  | CloudFront CDN    | 50%
───────────────────────────────────────────────────
Total Monthly     | ~$600   | With opts: ~$350  | 40%
```

### 9.2 Reserved Instances

```bash
# Cost comparison for annual usage

On-Demand: $0.10/hour × 24 × 365 = $876
1-Yr Reserved: $500 (40% saving)
3-Yr Reserved: $350 (60% saving)

Strategy: Use 2 On-Demand + 2 Reserved instances
- Baseline (2 Reserved): $200/month
- Peak overflow (2 On-Demand): $50-100/month
- Total: $250-300/month (50% savings)
```

---

## Summary Table: Scalability Targets

| Metric | Target | How to Achieve |
|--------|--------|---|
| **Concurrency** | 150 users | Load balancer + auto-scaling ECS |
| **Response Time** | <500ms P95 | Redis cache + query optimization |
| **Cache Hit Rate** | >70% | Strategic cache warming + TTL tuning |
| **Error Rate** | <0.1% | Health checks + circuit breakers |
| **Daily Users** | 10K+ | Horizontal scaling + async processing |
| **Cost per User** | <$0.10 | Reserved instances + optimization |

This architecture scales efficiently from 1K to 100K+ daily users with automatic resource management.
