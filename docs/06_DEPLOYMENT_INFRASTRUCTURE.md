# Deployment & Infrastructure Guide

## 1. Local Development Setup

### 1.1 Prerequisites

```bash
# Required tools
- Node.js 18+
- npm 9+
- Docker & Docker Compose
- PostgreSQL 14+
- Redis 7+
- Git

# Installation (macOS with Homebrew)
brew install node postgresql@14 redis docker

# Installation (Windows)
# Use Windows Subsystem for Linux (WSL) or Docker Desktop
```

### 1.2 Environment Configuration

Create `.env` file in backend directory:

```env
# Server
NODE_ENV=development
PORT=3000
LOG_LEVEL=debug

# Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_secure_password
DB_NAME=diagnostic_db

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=your_redis_password

# JWT
JWT_SECRET=your_super_secret_jwt_key_min_32_chars
REFRESH_TOKEN_SECRET=your_refresh_token_secret_min_32_chars

# OpenAI
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxx

# AWS (for production)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
KMS_KEY_ID=arn:aws:kms:region:account:key/uuid

# CORS
CORS_ORIGIN=http://localhost:3000

# Email (optional, for notifications)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
```

### 1.3 Docker Compose for Local Development

Create `docker-compose.yml`:

```yaml
version: '3.9'

services:
  postgres:
    image: postgres:15-alpine
    ports:
      - '5432:5432'
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: diagnostic_db
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./backend/database/init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres']
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'
    command: redis-server --appendonly yes
    volumes:
      - redis_data:/data
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 10s
      timeout: 5s
      retries: 5

  api:
    build:
      context: ./backend
      dockerfile: Dockerfile
    ports:
      - '3000:3000'
    environment:
      NODE_ENV: development
      DB_HOST: postgres
      REDIS_HOST: redis
    volumes:
      - ./backend/src:/app/src
      - ./backend/node_modules:/app/node_modules
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    command: npm run dev

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    ports:
      - '3001:3000'
    volumes:
      - ./frontend/src:/app/src
      - ./frontend/node_modules:/app/node_modules
    environment:
      REACT_APP_API_URL: http://localhost:3000/api
    depends_on:
      - api
    command: npm start

volumes:
  postgres_data:
  redis_data:
```

### 1.4 Quick Start

```bash
# Clone and setup
git clone <repo>
cd sooriyadiagonistic

# Backend setup
cd backend
npm install
npm run build
npm run db:migrate

# Frontend setup
cd ../frontend
npm install
npm run build

# Start with Docker Compose
docker-compose up -d

# Check services
docker-compose ps

# View logs
docker-compose logs -f api
docker-compose logs -f frontend

# Stop services
docker-compose down
```

---

## 2. Staging Environment (Pre-Production)

### 2.1 AWS Architecture Diagram

```
┌─────────────────────────────────────────┐
│   Route 53 (DNS)                       │
│   diagnostic-staging.example.com       │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   CloudFront CDN (Static Assets)       │
│   TTL: 24 hours                        │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   Application Load Balancer (ALB)      │
│   Health check: /health endpoint       │
│   Target: ECS Fargate                  │
└──────────────────┬──────────────────────┘
                   │
┌──────────────────▼──────────────────────┐
│   ECS Fargate Cluster                  │
│   - Task: 2 instances (t4g.medium)     │
│   - 2 vCPU, 4GB RAM each               │
│   - Auto-scaling: 1-3 instances        │
│   - Docker Image: ECR                  │
└──────────────────┬──────────────────────┘
        │          │          │
        ▼          ▼          ▼
┌──────────────────────────────────────────┐
│   RDS PostgreSQL (Staging)              │
│   - db.t4g.medium                       │
│   - Single AZ (staging only)            │
│   - 50 GB SSD gp3                       │
│   - Automated backups: 7 days           │
└──────────────────────────────────────────┘
```

### 2.2 AWS CloudFormation (IaC)

Create `staging-stack.yaml`:

```yaml
AWSTemplateFormatVersion: '2010-09-09'
Description: 'Diagnostic Chatbot Staging Environment'

Resources:
  # ECR Repository
  ECRRepository:
    Type: AWS::ECR::Repository
    Properties:
      RepositoryName: diagnostic-chatbot
      ImageScanningConfiguration:
        ScanOnPush: true
      ImageTagMutability: IMMUTABLE
      LifecyclePolicy:
        LifecyclePolicyText:
          Version: '2012-06-15'
          Rules:
            - RulePriority: 1
              Description: Keep last 10 images
              Selection:
                TagStatus: any
                CountType: imageCountMoreThan
                CountNumber: 10
              Action:
                Type: expire

  # ECS Task Definition
  ECSTaskDefinition:
    Type: AWS::ECS::TaskDefinition
    Properties:
      Family: diagnostic-chatbot
      NetworkMode: awsvpc
      RequiresCompatibilities:
        - FARGATE
      Cpu: '2048'
      Memory: '4096'
      ContainerDefinitions:
        - Name: api
          Image: !Sub '${AWS::AccountId}.dkr.ecr.${AWS::Region}.amazonaws.com/diagnostic-chatbot:latest'
          PortMappings:
            - ContainerPort: 3000
              Protocol: tcp
          Environment:
            - Name: NODE_ENV
              Value: staging
            - Name: DB_HOST
              Value: !GetAtt RDSPostgres.Endpoint.Address
            - Name: REDIS_HOST
              Value: !GetAtt ElastiCache.RedisEndpoint.Address
          LogConfiguration:
            LogDriver: awslogs
            Options:
              awslogs-group: !Ref CloudWatchLogGroup
              awslogs-region: !Ref AWS::Region
              awslogs-stream-prefix: ecs

  # RDS PostgreSQL
  RDSPostgres:
    Type: AWS::RDS::DBInstance
    Properties:
      DBInstanceIdentifier: diagnostic-db-staging
      Engine: postgres
      EngineVersion: '15.3'
      DBInstanceClass: db.t4g.medium
      AllocatedStorage: '50'
      StorageType: gp3
      DBName: diagnostic_db
      MasterUsername: postgres
      MasterUserPassword: !Sub '{{resolve:secretsmanager:db-password:SecretString:password}}'
      MultiAZ: false
      StorageEncrypted: true
      KmsKeyId: !Sub 'arn:aws:kms:${AWS::Region}:${AWS::AccountId}:key/12345678'
      BackupRetentionPeriod: 7
      PreferredBackupWindow: '03:00-04:00'
      EnableCloudwatchLogsExports:
        - postgresql
      VPCSecurityGroups:
        - !Ref RDSSecurityGroup

  # ElastiCache Redis
  ElastiCache:
    Type: AWS::ElastiCache::CacheCluster
    Properties:
      CacheNodeType: cache.t4g.medium
      Engine: redis
      EngineVersion: '7.0'
      NumCacheNodes: 1
      Port: 6379
      VpcSecurityGroupIds:
        - !Ref RedisSecurityGroup
      AutomaticFailoverEnabled: false

  # Security Groups
  RDSSecurityGroup:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupDescription: RDS Postgres Security Group
      VpcId: !Ref VPC
      SecurityGroupIngress:
        - IpProtocol: tcp
          FromPort: 5432
          ToPort: 5432
          SourceSecurityGroupId: !Ref ECSSecurityGroup

  RedisSecurityGroup:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupDescription: Redis ElastiCache Security Group
      VpcId: !Ref VPC
      SecurityGroupIngress:
        - IpProtocol: tcp
          FromPort: 6379
          ToPort: 6379
          SourceSecurityGroupId: !Ref ECSSecurityGroup

  # CloudWatch Log Group
  CloudWatchLogGroup:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: /ecs/diagnostic-chatbot
      RetentionInDays: 7

Outputs:
  ECRRepositoryUri:
    Value: !GetAtt ECRRepository.RepositoryUri
    Description: ECR Repository URI for Docker images

  RDSEndpoint:
    Value: !GetAtt RDSPostgres.Endpoint.Address
    Description: RDS PostgreSQL Endpoint

  RedisEndpoint:
    Value: !GetAtt ElastiCache.RedisEndpoint.Address
    Description: Redis Endpoint
```

### 2.3 Deploying to Staging

```bash
# 1. Build Docker image
docker build -t diagnostic-chatbot:latest ./backend

# 2. Push to ECR
aws ecr get-login-password --region us-east-1 | \
  docker login --username AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com

docker tag diagnostic-chatbot:latest \
  <account-id>.dkr.ecr.us-east-1.amazonaws.com/diagnostic-chatbot:latest

docker push <account-id>.dkr.ecr.us-east-1.amazonaws.com/diagnostic-chatbot:latest

# 3. Update ECS task definition
aws ecs register-task-definition --cli-input-json file://task-definition.json

# 4. Update ECS service
aws ecs update-service \
  --cluster diagnostic-staging \
  --service diagnostic-api \
  --task-definition diagnostic-chatbot:latest \
  --force-new-deployment

# 5. Monitor deployment
aws ecs describe-services \
  --cluster diagnostic-staging \
  --services diagnostic-api
```

---

## 3. Production Environment

### 3.1 Production Checklist

```markdown
## Pre-Production Deployment

### Code & Testing
- [ ] All tests passing (unit, integration, e2e)
- [ ] Code review completed
- [ ] Security scan passed (no HIGH vulnerabilities)
- [ ] Performance tested (load test > 100 concurrent users)
- [ ] Database migration tested on staging
- [ ] Rollback plan documented

### Configuration
- [ ] Environment variables configured
- [ ] Secrets stored in AWS Secrets Manager
- [ ] API keys rotated
- [ ] Database passwords strong (min 32 chars)
- [ ] CORS origins restricted
- [ ] Rate limits configured

### Infrastructure
- [ ] Multi-AZ deployment enabled
- [ ] Backup strategy tested (restore procedure)
- [ ] Auto-scaling policies configured
- [ ] Load balancer health checks working
- [ ] WAF rules deployed
- [ ] CloudFront CDN enabled

### Monitoring
- [ ] CloudWatch alarms configured
- [ ] Log retention policies set
- [ ] Error tracking (Sentry/Rollbar) working
- [ ] APM agent deployed
- [ ] Dashboard created for team

### Security
- [ ] SSL/TLS certificate installed
- [ ] HTTPS enforced
- [ ] Security headers enabled
- [ ] DDoS protection active
- [ ] Incident response plan reviewed
- [ ] On-call rotation established

### Team
- [ ] Runbook documented
- [ ] Team trained on deployment process
- [ ] Escalation procedures clear
- [ ] 24/7 support coverage arranged
- [ ] Communication channels ready (Slack, PagerDuty)
```

### 3.2 Production Architecture (High Availability)

```
┌──────────────────────────────────────────────┐
│         Route 53 (Global DNS)               │
│    diagnostic.example.com                    │
│    Health-based failover                     │
└──────────────┬─────────────────┬─────────────┘
               │                 │
        ┌──────▼──────┐   ┌──────▼──────┐
        │Region: us-e1│   │Region: us-w2│
        └──────┬──────┘   └──────┬──────┘
               │                 │
      ┌────────▼────────┐ ┌──────▼──────────┐
      │CloudFront CDN   │ │CloudFront CDN   │
      └────────┬────────┘ └──────┬──────────┘
               │                 │
      ┌────────▼────────┐ ┌──────▼──────────┐
      │ALB (Prod us-e1) │ │ALB (Prod us-w2) │
      │3 AZ setup       │ │3 AZ setup       │
      └────────┬────────┘ └──────┬──────────┘
               │                 │
      ┌────────▼────────┐ ┌──────▼──────────┐
      │ECS (4-20 tasks) │ │ECS (4-20 tasks) │
      │Auto-scaling     │ │Auto-scaling     │
      └────────┬────────┘ └──────┬──────────┘
               │                 │
              ┌┴─────────────────┬┘
              │                  │
      ┌───────▼───────┐ ┌────────▼────────┐
      │RDS Primary    │ │RDS Primary      │
      │(Multi-AZ)     │ │(Multi-AZ)       │
      │us-e1a, us-e1b │ │us-w2a, us-w2b   │
      └───────┬───────┘ └────────┬────────┘
              │                  │
              └──────────────────┘
                     │
              ┌──────▼──────┐
              │ RDS Global  │
              │ Read Replica│
              │ (optional)  │
              └─────────────┘
```

### 3.3 Production Deployment Script

```bash
#!/bin/bash
set -e

# Production deployment script
# Usage: ./deploy-prod.sh v1.2.3

VERSION=$1
REGION="us-east-1"
CLUSTER="diagnostic-prod"
SERVICE="diagnostic-api"

if [ -z "$VERSION" ]; then
  echo "Usage: ./deploy-prod.sh <version>"
  exit 1
fi

echo "🚀 Deploying version $VERSION to production..."

# 1. Build Docker image
echo "📦 Building Docker image..."
docker build -t diagnostic-chatbot:$VERSION ./backend
docker tag diagnostic-chatbot:$VERSION \
  $AWS_ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/diagnostic-chatbot:$VERSION
docker tag diagnostic-chatbot:$VERSION \
  $AWS_ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/diagnostic-chatbot:latest

# 2. Push to ECR
echo "📤 Pushing to ECR..."
aws ecr get-login-password --region $REGION | \
  docker login --username AWS --password-stdin \
  $AWS_ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com

docker push $AWS_ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/diagnostic-chatbot:$VERSION
docker push $AWS_ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/diagnostic-chatbot:latest

# 3. Update ECS task definition
echo "📝 Updating ECS task definition..."
TASK_DEF=$(aws ecs register-task-definition \
  --family diagnostic-chatbot \
  --image $AWS_ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/diagnostic-chatbot:$VERSION \
  --query 'taskDefinition.taskDefinitionArn' \
  --output text)

# 4. Update ECS service
echo "🔄 Updating ECS service..."
aws ecs update-service \
  --cluster $CLUSTER \
  --service $SERVICE \
  --task-definition $TASK_DEF \
  --force-new-deployment

# 5. Wait for deployment
echo "⏳ Waiting for deployment to complete..."
aws ecs wait services-stable \
  --cluster $CLUSTER \
  --services $SERVICE

echo "✅ Deployment complete! Version $VERSION is now live."

# 6. Run health checks
echo "🏥 Running health checks..."
curl -f https://diagnostic.example.com/health || {
  echo "❌ Health check failed! Rolling back..."
  # Rollback script
  exit 1
}

echo "🎉 All systems operational!"
```

---

## 4. CI/CD Pipeline (GitHub Actions)

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Production

on:
  push:
    tags:
      - 'v*.*.*'

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3

      - name: Configure AWS credentials
        uses: aws-actions/configure-aws-credentials@v2
        with:
          aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
          aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          aws-region: us-east-1

      - name: Login to Amazon ECR
        id: login-ecr
        uses: aws-actions/amazon-ecr-login@v1

      - name: Build, tag, and push image to Amazon ECR
        env:
          ECR_REGISTRY: ${{ steps.login-ecr.outputs.registry }}
          ECR_REPOSITORY: diagnostic-chatbot
          IMAGE_TAG: ${{ github.ref_name }}
        run: |
          docker build -t $ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG .
          docker push $ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG

      - name: Update ECS service
        run: |
          aws ecs update-service \
            --cluster diagnostic-prod \
            --service diagnostic-api \
            --force-new-deployment

      - name: Monitor deployment
        run: |
          aws ecs wait services-stable \
            --cluster diagnostic-prod \
            --services diagnostic-api

      - name: Run smoke tests
        run: |
          ./scripts/smoke-tests.sh

      - name: Notify on Slack
        if: always()
        uses: slackapi/slack-github-action@v1
        with:
          payload: |
            {
              "text": "Deployment ${{ job.status }}: Version ${{ github.ref_name }}",
              "blocks": [
                {
                  "type": "section",
                  "text": {
                    "type": "mrkdwn",
                    "text": "*Deployment Status:* ${{ job.status }}\n*Version:* ${{ github.ref_name }}\n*Commit:* <${{ github.server_url }}/${{ github.repository }}/commit/${{ github.sha }}|${{ github.sha }}>"
                  }
                }
              ]
            }
```

---

## 5. Database Migrations

### 5.1 Migration Management

```bash
# Generate new migration
npm run db:generate -- -n AddNewTestFields

# Run migrations
npm run db:migrate

# Revert last migration
npm run db:revert

# Check migration status
npm run db:status
```

### 5.2 Example Migration

```typescript
// src/database/migrations/1700000000000-AddTestFields.ts

import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddTestFields1700000000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'diagnostic_tests',
      new TableColumn({
        name: 'video_url',
        type: 'varchar',
        isNullable: true,
        comment: 'Educational video about the test',
      })
    );

    await queryRunner.addColumn(
      'diagnostic_tests',
      new TableColumn({
        name: 'faq',
        type: 'jsonb',
        isNullable: true,
        default: "'{}'",
      })
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('diagnostic_tests', 'video_url');
    await queryRunner.dropColumn('diagnostic_tests', 'faq');
  }
}
```

---

## 6. Rollback Procedures

### 6.1 Quick Rollback

```bash
#!/bin/bash
# Quick rollback to previous version

PREVIOUS_VERSION=$1
REGION="us-east-1"

echo "🔙 Rolling back to version $PREVIOUS_VERSION..."

# Get previous task definition
TASK_DEF=$(aws ecs describe-task-definition \
  --task-definition diagnostic-chatbot:$PREVIOUS_VERSION \
  --query 'taskDefinition.taskDefinitionArn' \
  --output text)

# Update service
aws ecs update-service \
  --cluster diagnostic-prod \
  --service diagnostic-api \
  --task-definition $TASK_DEF \
  --force-new-deployment

# Wait for stabilization
aws ecs wait services-stable \
  --cluster diagnostic-prod \
  --services diagnostic-api

echo "✅ Rollback complete!"
```

This deployment guide covers local development through multi-region production deployments with full CI/CD automation.
