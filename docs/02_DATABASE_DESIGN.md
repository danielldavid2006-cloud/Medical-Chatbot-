# Database Design - Diagnostic Chatbot System

## Overview
PostgreSQL schema designed for HIPAA-ready medical data with full-text search, audit trails, and optimal indexing for 10K+ daily users.

---

## 1. Core Database Tables

### Table: `diagnostic_tests`
Stores 2500+ available diagnostic tests with searchable metadata.

```sql
CREATE TABLE diagnostic_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code VARCHAR(50) UNIQUE NOT NULL,
  test_name VARCHAR(255) NOT NULL,
  description TEXT,
  
  -- Medical details
  category VARCHAR(100) NOT NULL, -- 'Hematology', 'Endocrinology', etc.
  sample_type VARCHAR(100), -- 'Blood', 'Urine', 'Saliva'
  preparation_instructions TEXT,
  
  -- Clinical information
  normal_range_male VARCHAR(255),
  normal_range_female VARCHAR(255),
  fasting_required BOOLEAN DEFAULT false,
  time_to_result_hours INT DEFAULT 24,
  
  -- Cost & booking
  price_inr INT, -- Store in paise for precision
  discount_percentage DECIMAL(5,2) DEFAULT 0,
  estimated_days_for_result INT DEFAULT 1,
  
  -- Metadata
  relevance_score DECIMAL(3,2), -- Auto-calculated
  tags TEXT[], -- Array of searchable tags
  related_conditions TEXT[], -- Conditions it tests
  
  -- For full-text search indexing
  search_vector TSVECTOR,
  
  -- Audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  is_active BOOLEAN DEFAULT true,
  
  -- Optimization
  view_count INT DEFAULT 0,
  booking_count INT DEFAULT 0,
  average_rating DECIMAL(3,2),
  
  CONSTRAINT valid_price CHECK (price_inr >= 0),
  CONSTRAINT valid_discount CHECK (discount_percentage BETWEEN 0 AND 100)
);

-- Full-text search index (for keyword-based search)
CREATE INDEX idx_diagnostic_tests_search ON diagnostic_tests 
  USING GIN (search_vector);

-- Frequently queried columns
CREATE INDEX idx_tests_category ON diagnostic_tests(category) 
  WHERE is_active = true;

CREATE INDEX idx_tests_active ON diagnostic_tests(is_active);

-- Array search for related conditions
CREATE INDEX idx_tests_conditions ON diagnostic_tests 
  USING GIN (related_conditions);

-- Optimize autocomplete
CREATE INDEX idx_tests_name_gin ON diagnostic_tests 
  USING GIN (to_tsvector('english', test_name));

-- For sorting by popularity
CREATE INDEX idx_tests_booking_count ON diagnostic_tests(booking_count DESC);
```

**Rationale:**
- `test_code`: Unique identifier for billing/external systems
- `search_vector`: TSVECTOR for PostgreSQL full-text search (BM25 ranking)
- `related_conditions`: Array for fast multi-condition matching
- `tags`: Synonyms and alternate names (e.g., "TSH" → "Thyroid Stimulating Hormone")
- `is_active`: Soft-delete pattern for audit compliance

---

### Table: `symptom_keywords`
Maps user-spoken symptoms to diagnostic tests.

```sql
CREATE TABLE symptom_keywords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword VARCHAR(100) NOT NULL,
  normalized_keyword VARCHAR(100) NOT NULL, -- Lowercase, stemmed
  
  -- Categorization
  symptom_category VARCHAR(100), -- 'Fatigue', 'Hair Loss', 'Pain'
  severity_level VARCHAR(20), -- 'mild', 'moderate', 'severe'
  
  -- Mapping to tests
  test_id UUID NOT NULL REFERENCES diagnostic_tests(id) ON DELETE CASCADE,
  relevance_weight DECIMAL(4,3) DEFAULT 0.5, -- 0-1 scale
  
  -- Occurrence metrics
  mention_frequency INT DEFAULT 1,
  co_occurrence_keywords TEXT[], -- What words appear together?
  
  -- Temporal data
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT valid_weight CHECK (relevance_weight BETWEEN 0 AND 1)
);

-- Optimize keyword lookups
CREATE UNIQUE INDEX idx_keyword_test ON symptom_keywords(normalized_keyword, test_id);

CREATE INDEX idx_symptoms_category ON symptom_keywords(symptom_category);

-- For autocomplete suggestions
CREATE INDEX idx_keyword_tsvector ON symptom_keywords 
  USING GIN (to_tsvector('english', keyword));

-- Find co-occurring symptoms
CREATE INDEX idx_co_occurrence ON symptom_keywords USING GIN (co_occurrence_keywords);
```

**Rationale:**
- `normalized_keyword`: Allows case-insensitive, stemmed matching ("tiredness" = "tired" = "fatigue")
- `relevance_weight`: Not all symptoms equally point to a test (hair loss → thyroid: 0.8)
- `co_occurrence_keywords`: "Fatigue AND hair loss" → Thyroid (higher confidence)
- `mention_frequency`: Track trends, boost frequently-mentioned symptoms

---

### Table: `chat_sessions`
Tracks user conversations for personalization & analytics.

```sql
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  
  -- Session metadata
  session_start TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  session_end TIMESTAMP,
  
  -- Anonymous session tracking
  device_fingerprint VARCHAR(255), -- For anonymous users
  ip_address INET, -- For geo-location & fraud detection
  user_agent VARCHAR(500),
  
  -- Session analytics
  total_messages INT DEFAULT 0,
  total_tests_recommended INT DEFAULT 0,
  session_duration_seconds INT,
  
  -- Booking outcome
  tests_booked INT DEFAULT 0,
  booking_value_inr INT,
  
  -- Status
  is_active BOOLEAN DEFAULT true,
  ended_reason VARCHAR(100), -- 'user_logout', 'timeout', 'booking_complete'
  
  -- Medical data (encrypted)
  chief_complaint VARCHAR(255), -- User's main reason for visit
  symptoms_discussed TEXT[], -- All symptoms mentioned
  comorbidities TEXT[],
  
  -- For HIPAA audit trail
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT valid_duration CHECK (session_duration_seconds IS NULL 
    OR session_duration_seconds >= 0)
);

-- Find active sessions
CREATE INDEX idx_sessions_user_active ON chat_sessions(user_id, is_active);

-- Session analytics queries
CREATE INDEX idx_sessions_period ON chat_sessions(session_start, session_end);

-- Detect fraud/bot patterns
CREATE INDEX idx_sessions_fingerprint ON chat_sessions(device_fingerprint);
```

**Rationale:**
- `device_fingerprint`: Detect bots, prevent abuse (hash of user agent + timezone)
- `ip_address`: INET type for efficient geo-location queries
- `symptoms_discussed`: Full history for personalization
- Encrypted fields (in application layer) for sensitive data
- HIPAA audit trail enabled

---

### Table: `chat_messages`
Individual messages in each conversation (immutable audit log).

```sql
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  
  -- Message type & role
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')), -- Who sent?
  message_type VARCHAR(50), -- 'symptom_input', 'test_recommendation', 'booking_prompt'
  
  -- Content (stored as-is, immutable)
  content TEXT NOT NULL,
  
  -- AI processing metadata
  tokens_used INT, -- For cost tracking
  model_used VARCHAR(100), -- 'gpt-4', 'gpt-3.5-turbo'
  temperature DECIMAL(3,2), -- Model creativity parameter
  
  -- Message quality metrics
  user_satisfaction INT, -- 1-5 rating (if user rates response)
  was_helpful BOOLEAN, -- Did user find this helpful?
  
  -- For compliance & audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ip_address INET,
  
  -- For debugging
  error_details JSONB, -- If message failed to process
  processing_time_ms INT
);

-- Fast lookups by session
CREATE INDEX idx_messages_session ON chat_messages(session_id, created_at DESC);

-- Analytics: message type distribution
CREATE INDEX idx_messages_type ON chat_messages(role, message_type);

-- Cost tracking
CREATE INDEX idx_messages_tokens ON chat_messages(tokens_used DESC);
```

**Rationale:**
- Immutable log for HIPAA compliance ("write once, no delete")
- `tokens_used`: Track OpenAI API spend per user/session
- `error_details`: JSONB for flexible error tracking without schema changes
- Timestamps for all compliance requirements

---

### Table: `users`
User accounts with anonymization support.

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Authentication
  email VARCHAR(255) UNIQUE,
  phone_number VARCHAR(20) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  
  -- Personal (optional, for personalized recs)
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  date_of_birth DATE,
  gender VARCHAR(20), -- 'M', 'F', 'Other', 'Prefer not to say'
  
  -- Address (for test center proximity)
  country VARCHAR(100),
  state VARCHAR(100),
  city VARCHAR(100),
  postal_code VARCHAR(20),
  
  -- Medical profile (encrypted)
  existing_conditions TEXT[], -- Pre-existing diseases
  current_medications TEXT[],
  allergies TEXT[],
  
  -- Account status
  is_active BOOLEAN DEFAULT true,
  is_email_verified BOOLEAN DEFAULT false,
  is_phone_verified BOOLEAN DEFAULT false,
  email_verification_token VARCHAR(255),
  
  -- Privacy
  anonymize_after_days INT DEFAULT 365, -- Auto-anonymize data
  consent_medical_analysis BOOLEAN DEFAULT false,
  consent_marketing BOOLEAN DEFAULT false,
  
  -- Preferences
  language_preference VARCHAR(10) DEFAULT 'en',
  notification_preference VARCHAR(20) DEFAULT 'email', -- 'email', 'sms', 'none'
  
  -- Account metrics
  total_sessions INT DEFAULT 0,
  total_bookings INT DEFAULT 0,
  lifetime_value_inr INT DEFAULT 0,
  
  -- Audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login TIMESTAMP,
  deleted_at TIMESTAMP -- Soft-delete for GDPR
);

-- Authentication lookups
CREATE UNIQUE INDEX idx_users_email ON users(email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX idx_users_phone ON users(phone_number) WHERE phone_number IS NOT NULL;

-- Session queries
CREATE INDEX idx_users_active ON users(is_active);

-- Analytics
CREATE INDEX idx_users_created ON users(created_at);

-- GDPR right-to-be-forgotten
CREATE INDEX idx_users_deleted ON users(deleted_at) WHERE deleted_at IS NOT NULL;
```

---

### Table: `diagnostic_bookings`
Tracks test bookings for revenue & follow-up.

```sql
CREATE TABLE diagnostic_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id),
  user_id UUID NOT NULL REFERENCES users(id),
  
  -- Test details
  test_id UUID NOT NULL REFERENCES diagnostic_tests(id),
  quantity INT DEFAULT 1,
  price_inr INT NOT NULL,
  discount_inr INT DEFAULT 0,
  final_price_inr INT NOT NULL,
  
  -- Appointment
  appointment_date DATE,
  appointment_time TIME,
  test_center_id VARCHAR(100), -- External system reference
  
  -- Status tracking
  status VARCHAR(50) NOT NULL CHECK (status IN 
    ('pending', 'confirmed', 'completed', 'cancelled', 'no_show')),
  status_updated_at TIMESTAMP,
  
  -- Results
  result_report_url VARCHAR(255), -- S3 URL to PDF
  result_available_at TIMESTAMP,
  
  -- Payment
  payment_method VARCHAR(50), -- 'credit_card', 'debit_card', 'gpay'
  payment_status VARCHAR(50), -- 'pending', 'completed', 'failed', 'refunded'
  transaction_id VARCHAR(255),
  
  -- Satisfaction
  user_feedback_rating INT CHECK (user_feedback_rating BETWEEN 1 AND 5),
  user_feedback_text TEXT,
  
  -- Audit
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Find user bookings
CREATE INDEX idx_bookings_user ON diagnostic_bookings(user_id, created_at DESC);

-- Status tracking for fulfillment
CREATE INDEX idx_bookings_status ON diagnostic_bookings(status) WHERE status != 'completed';

-- Analytics: revenue by test
CREATE INDEX idx_bookings_test ON diagnostic_bookings(test_id, created_at);

-- Payment reconciliation
CREATE INDEX idx_bookings_payment ON diagnostic_bookings(payment_status, transaction_id);
```

---

### Table: `ai_training_data`
Store conversations for optional fine-tuning (with consent).

```sql
CREATE TABLE ai_training_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  
  -- Conversation pair
  user_message TEXT NOT NULL,
  assistant_response TEXT NOT NULL,
  
  -- Labels (for supervised fine-tuning)
  label_accuracy VARCHAR(20), -- 'accurate', 'partially_accurate', 'inaccurate'
  label_relevance VARCHAR(20), -- 'highly_relevant', 'relevant', 'irrelevant'
  
  -- Feedback source
  feedback_source VARCHAR(100), -- 'user_rating', 'doctor_review', 'internal_audit'
  feedback_provider_id UUID REFERENCES users(id),
  
  -- Consent & usage
  user_consent_for_training BOOLEAN NOT NULL DEFAULT false,
  compliant_for_fine_tuning BOOLEAN GENERATED ALWAYS AS 
    (user_consent_for_training AND label_accuracy != 'inaccurate') STORED,
  
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT only_use_if_consented CHECK (user_consent_for_training)
);

-- Find high-quality training examples
CREATE INDEX idx_training_quality ON ai_training_data(label_accuracy, label_relevance) 
  WHERE compliant_for_fine_tuning = true;

-- Audit training data usage
CREATE INDEX idx_training_consent ON ai_training_data(user_consent_for_training);
```

---

### Table: `api_usage_metrics`
Track API calls for rate limiting & billing (immutable log).

```sql
CREATE TABLE api_usage_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Identification
  user_id UUID REFERENCES users(id),
  api_key_id VARCHAR(255),
  
  -- Request details
  endpoint VARCHAR(255) NOT NULL,
  method VARCHAR(20) NOT NULL, -- GET, POST, etc.
  status_code INT NOT NULL,
  
  -- Performance
  response_time_ms INT NOT NULL,
  request_size_bytes INT,
  response_size_bytes INT,
  
  -- AI costs
  tokens_used INT,
  llm_api_cost_usd DECIMAL(10,6),
  
  -- Validation
  was_valid_request BOOLEAN,
  was_rate_limited BOOLEAN DEFAULT false,
  error_message VARCHAR(255),
  
  -- Timestamp (immutable for audit)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ip_address INET
);

-- Rate limiting lookups (recent calls by user/IP)
CREATE INDEX idx_metrics_user_time ON api_usage_metrics(user_id, created_at DESC);
CREATE INDEX idx_metrics_ip_time ON api_usage_metrics(ip_address, created_at DESC);

-- Cost tracking
CREATE INDEX idx_metrics_cost ON api_usage_metrics(llm_api_cost_usd DESC);

-- Error analysis
CREATE INDEX idx_metrics_errors ON api_usage_metrics(error_message) 
  WHERE error_message IS NOT NULL;
```

---

## 2. Full-Text Search Triggers

Auto-update `search_vector` when test data changes:

```sql
CREATE OR REPLACE FUNCTION update_test_search_vector()
RETURNS TRIGGER AS $$
BEGIN
  NEW.search_vector := 
    to_tsvector('english', COALESCE(NEW.test_name, '')) ||
    to_tsvector('english', COALESCE(NEW.description, '')) ||
    to_tsvector('english', COALESCE(array_to_string(NEW.tags, ' '), '')) ||
    to_tsvector('english', COALESCE(array_to_string(NEW.related_conditions, ' '), ''));
  RETURN NEW;
END
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_test_search
BEFORE INSERT OR UPDATE ON diagnostic_tests
FOR EACH ROW
EXECUTE FUNCTION update_test_search_vector();
```

---

## 3. Materialized View: Popular Tests by Category

For faster dashboard queries:

```sql
CREATE MATERIALIZED VIEW popular_tests_by_category AS
SELECT 
  category,
  test_id,
  test_name,
  booking_count,
  average_rating,
  price_inr
FROM (
  SELECT 
    dt.category,
    dt.id as test_id,
    dt.test_name,
    dt.booking_count,
    dt.average_rating,
    dt.price_inr,
    ROW_NUMBER() OVER (PARTITION BY dt.category 
      ORDER BY dt.booking_count DESC) as rank
  FROM diagnostic_tests dt
  WHERE dt.is_active = true
) ranked
WHERE rank <= 10;

CREATE INDEX idx_popular_tests_category ON popular_tests_by_category(category);

-- Refresh nightly
REFRESH MATERIALIZED VIEW CONCURRENTLY popular_tests_by_category;
```

---

## 4. Indexing Strategy Summary

| Table | Index Type | Purpose | Query Pattern |
|-------|-----------|---------|---------------|
| `diagnostic_tests` | GIN (FTS) | Keyword search | `search_vector @@ to_tsquery()` |
| `diagnostic_tests` | B-tree (category) | Filter by type | `WHERE category = 'Hematology'` |
| `symptom_keywords` | Unique (keyword, test) | Prevent duplicates | `INSERT` validation |
| `chat_sessions` | B-tree (user_id) | User history | `WHERE user_id = $1` |
| `chat_messages` | B-tree (session_id, created_at) | Message retrieval | Range queries |
| `diagnostic_bookings` | B-tree (status) | Order fulfillment | `WHERE status = 'pending'` |
| `api_usage_metrics` | B-tree (user_id, created_at) | Rate limiting | Time-based lookups |

---

## 5. Data Privacy & Compliance

### Encryption Strategy
```sql
-- Sensitive fields encrypted at application level
-- Store encrypted values in these columns:
-- - users.password_hash (bcrypt)
-- - users.existing_conditions (AES-256)
-- - users.current_medications (AES-256)
-- - chat_sessions.chief_complaint (AES-256)

-- Use PostgreSQL pgcrypto extension:
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Example: Encrypt on INSERT
INSERT INTO users (email, existing_conditions) VALUES (
  'user@example.com',
  pgp_sym_encrypt('Diabetes,Hypertension', 'encryption_key_from_env')
);

-- Example: Decrypt on SELECT
SELECT email, pgp_sym_decrypt(existing_conditions, 'encryption_key_from_env')
FROM users
WHERE id = 'user-uuid';
```

### Audit Trail

```sql
-- Track all data modifications
CREATE TABLE audit_log (
  id BIGSERIAL PRIMARY KEY,
  table_name VARCHAR(100),
  record_id UUID,
  action VARCHAR(20), -- INSERT, UPDATE, DELETE
  old_values JSONB,
  new_values JSONB,
  changed_by UUID REFERENCES users(id),
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  ip_address INET
);

CREATE INDEX idx_audit_record ON audit_log(table_name, record_id);

-- Trigger for automatic audit
CREATE OR REPLACE FUNCTION audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, changed_at)
  VALUES (
    TG_TABLE_NAME,
    COALESCE(NEW.id, OLD.id),
    TG_OP,
    CASE WHEN TG_OP = 'DELETE' THEN row_to_json(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN row_to_json(NEW) ELSE NULL END,
    CURRENT_TIMESTAMP
  );
  RETURN COALESCE(NEW, OLD);
END
$$ LANGUAGE plpgsql;

-- Apply to sensitive tables
CREATE TRIGGER audit_users AFTER INSERT OR UPDATE OR DELETE ON users
FOR EACH ROW EXECUTE FUNCTION audit_trigger();

CREATE TRIGGER audit_bookings AFTER INSERT OR UPDATE OR DELETE ON diagnostic_bookings
FOR EACH ROW EXECUTE FUNCTION audit_trigger();
```

---

## 6. Data Retention & GDPR Compliance

```sql
-- Auto-anonymize old user data (GDPR)
CREATE OR REPLACE FUNCTION anonymize_old_users()
RETURNS void AS $$
BEGIN
  UPDATE users SET 
    first_name = NULL,
    last_name = NULL,
    date_of_birth = NULL,
    city = NULL,
    state = NULL,
    postal_code = NULL,
    email = CONCAT('anonymized_', id, '@example.com'),
    phone_number = NULL,
    updated_at = CURRENT_TIMESTAMP
  WHERE anonymize_after_days IS NOT NULL
    AND updated_at < CURRENT_TIMESTAMP - 
      INTERVAL '1 day' * anonymize_after_days
    AND deleted_at IS NULL;
END
$$ LANGUAGE plpgsql;

-- Run nightly via cron job:
-- SELECT cron.schedule('anonymize-users', '0 2 * * *', 
--   'SELECT anonymize_old_users()');
```

---

## 7. Performance Tuning Parameters

```sql
-- Optimize for read-heavy workload
ALTER SYSTEM SET shared_buffers = '16GB';
ALTER SYSTEM SET effective_cache_size = '48GB';
ALTER SYSTEM SET maintenance_work_mem = '2GB';
ALTER SYSTEM SET random_page_cost = 1.1; -- For SSD

-- Full-text search optimization
ALTER SYSTEM SET default_text_search_config = 'pg_catalog.english';

-- Connection pooling (via PgBouncer)
-- Min pool: 10 connections
-- Max pool: 100 connections
-- Idle timeout: 600 seconds

-- Reindex strategy (run weekly)
REINDEX INDEX CONCURRENTLY idx_diagnostic_tests_search;
REINDEX INDEX CONCURRENTLY idx_symptoms_category;
```

---

## 8. Database Initialization Script

Save as `init.sql`:

```sql
-- Create schema
CREATE SCHEMA IF NOT EXISTS public;

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For similarity search

-- Create all tables (run all CREATE TABLE statements above)
-- Create all indexes
-- Create triggers
-- Create functions

-- Seed test data
INSERT INTO diagnostic_tests (test_code, test_name, category, ...) VALUES
  ('THYROID_PROFILE', 'Thyroid Profile', 'Endocrinology', ...),
  ('CBC', 'Complete Blood Count', 'Hematology', ...),
  -- ... 2500+ tests
;

INSERT INTO symptom_keywords (keyword, normalized_keyword, test_id, relevance_weight) VALUES
  ('tired', 'tired', (SELECT id FROM diagnostic_tests WHERE test_code='THYROID_PROFILE'), 0.8),
  ('fatigue', 'fatigue', (SELECT id FROM diagnostic_tests WHERE test_code='THYROID_PROFILE'), 0.85),
  -- ... 10000+ symptom mappings
;

-- Create indexes
ANALYZE diagnostic_tests;
ANALYZE symptom_keywords;

-- Test data imported successfully
SELECT 
  COUNT(*) as total_tests,
  COUNT(DISTINCT category) as categories
FROM diagnostic_tests;
-- Expected: 2500+ tests, 50+ categories
```

---

## 9. Backup & Recovery Strategy

```bash
#!/bin/bash
# Daily backup (3 AM UTC)
pg_dump -U postgres \
  -h db.production.aws.rds.amazonaws.com \
  diagnostic_db | gzip > /backups/diagnostic_db_$(date +%Y%m%d).sql.gz

# Point-in-time recovery enabled (WAL archiving)
# Keep backups for 30 days (AWS S3)
aws s3 cp /backups/diagnostic_db_*.sql.gz s3://backups/diagnostic/
```

---

## Query Examples

### 1. Symptom Search (Most Common)
```sql
SELECT 
  dt.id, dt.test_name, dt.category, dt.price_inr,
  SUM(sk.relevance_weight) as total_relevance
FROM diagnostic_tests dt
JOIN symptom_keywords sk ON dt.id = sk.test_id
WHERE sk.normalized_keyword IN ('tired', 'fatigue', 'weakness')
GROUP BY dt.id
ORDER BY total_relevance DESC
LIMIT 5;

-- Expected: < 100ms (with proper indexes)
```

### 2. Full-Text Search
```sql
SELECT id, test_name, category, average_rating
FROM diagnostic_tests
WHERE search_vector @@ to_tsquery('english', 'thyroid & hormone')
ORDER BY ts_rank(search_vector, to_tsquery('english', 'thyroid & hormone')) DESC
LIMIT 5;

-- Expected: < 50ms
```

### 3. User Session Analytics
```sql
SELECT 
  COUNT(DISTINCT user_id) as unique_users,
  AVG(total_messages) as avg_messages_per_session,
  COUNT(CASE WHEN tests_booked > 0 THEN 1 END)::FLOAT / 
    COUNT(*) as booking_conversion_rate
FROM chat_sessions
WHERE session_start >= CURRENT_DATE - INTERVAL '7 days';

-- Expected: < 200ms
```

This database design supports the full diagnostic platform with healthcare compliance and scalability for 10K+ daily users.
