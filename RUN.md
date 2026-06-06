# 🚀 Soori-ya Diagnostic Chatbot - Quick Start Guide

## **Project Overview**
- **Type**: AI-Powered Medical Diagnostic Test Recommendation Chatbot
- **Stack**: React (Frontend) + Node.js/Express (Backend) + OpenRouter API (AI)
- **Status**: ✅ AI-ONLY MODE (Demo mode completely removed)

---

## **Key Changes Made** 🔧

### **Removed**
- ❌ Demo mode (all fallback logic removed)
- ❌ Semantic keyword matching fallback
- ❌ Database-based fake recommendations
- ❌ getDemoRecommendationsFromDatabase() function (500+ lines)
- ❌ getDemoRecommendations() wrapper

### **Current Implementation**
✅ **AI-ONLY**: OpenRouter API → GPT-3.5-turbo for recommendations  
✅ **Error Handling**: Throws clear errors if API fails (no hidden fallbacks)  
✅ **API Validation**: Required OPENROUTER_API_KEY in .env  

---

## **Environment Setup** ⚙️

### **File: `.env`** (Backend)
Located at: `backend/.env`

**Required Variables:**
```
NODE_ENV=development
PORT=3001
CORS_ORIGIN=http://localhost:3000

# CRITICAL: OpenRouter API Key (Already set)
OPENROUTER_API_KEY=sk-or-v1-YOUR_API_KEY_HERE
OPENROUTER_SITE_URL=http://localhost:3000
OPENROUTER_SITE_NAME=Soori-ya Diagnostic Chatbot

# Database (XAMPP MySQL)
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=medical_test_db
```

**⚠️ IMPORTANT**: 
- API key is already configured ✅
- Do NOT change OPENROUTER_API_KEY unless updating to a new key
- Never commit API keys to git

---

## **Quick Start** 🏃

### **Option 1: Production Mode (Lightweight - RECOMMENDED)**

```bash
# 1. Kill any existing processes
taskkill /FI "IMAGENAME eq node.exe" /F

# 2. Start Backend (Terminal 1)
cd backend
npm run dev
# Expected: Listening on port 3001 ✅

# 3. Start Frontend (Terminal 2)
cd frontend/build
npx http-server -p 3000
# Expected: Serving on http://localhost:3000 ✅

# 4. Open Browser
# Visit: http://localhost:3000
```

### **Option 2: Development Mode (Uses more memory)**

```bash
# 1. Start Backend
cd backend
npm run dev

# 2. Start Frontend (in separate terminal)
cd frontend
npm start
# WARNING: Uses ~500MB memory, may cause "out of memory" errors on slow systems
```

---

## **Project Structure** 📁

```
sooriyadiagonistic/
├── backend/
│   ├── src/
│   │   ├── services/
│   │   │   └── ai.service.ts          ⭐ AI integration (CRITICAL FILE)
│   │   ├── index.ts                   🔧 Main server entry
│   │   └── api/
│   │       └── chat.routes.ts         📍 Chat endpoints
│   ├── .env                           🔐 Environment variables
│   └── package.json
│
├── frontend/
│   ├── public/
│   │   └── index.html                 💬 Chat UI
│   ├── build/                         📦 Production build (ready to serve)
│   └── src/
│       ├── components/
│       │   └── DiagnosticChatbot.tsx  🎨 Main chat component
│       └── App.tsx
│
└── RUN.md                             📋 This file
```

---

## **Ports & Services** 🔌

| Service | Port | URL | Status |
|---------|------|-----|--------|
| Backend API | 3001 | `http://localhost:3001/api` | ✅ Node.js Express |
| Frontend | 3000 | `http://localhost:3000` | ✅ React App |
| Database | 3306 | (MySQL via XAMPP) | ℹ️ Auto started |

---

## **API Endpoint** 🔗

### **Main Chat Endpoint**
```
POST /api/chat/message
Content-Type: application/json

{
  "message": "I have fever and cough for 2 weeks",
  "sessionId": "optional-session-id"
}

Response:
{
  "recommendation": {
    "tests": [
      {
        "test_name": "Chest X-Ray",
        "category": "Radiology",
        "explanation": "...",
        "relevance_score": 0.85,
        "confidence": 85
      }
    ],
    "disclaimer": "⚠️ Medical Disclaimer..."
  }
}
```

---

## **Common Issues & Solutions** 🐛

### **Issue: "Cannot reach this page"**
```
❌ Frontend not responding on port 3000

Solution:
1. Kill processes: taskkill /FI "IMAGENAME eq node.exe" /F
2. Wait 3 seconds
3. Start Backend first: cd backend && npm run dev
4. Then Frontend: cd frontend/build && npx http-server -p 3000
5. Verify ports: netstat -ano | Where-Object {$_ -match ":(3000|3001)\s"}
```

### **Issue: "Out of Memory" Error**
```
❌ Frontend dev server crashed with memory error

Solution:
- Use production build mode instead of npm start
- npm start loads full webpack dev server (~500MB)
- Production build uses http-server (~50MB)
- Recommended: cd frontend/build && npx http-server -p 3000
```

### **Issue: "Error: Empty symptoms provided"**
```
❌ API returns error for empty input

Solution:
- Always provide a description of symptoms
- Examples:
  ✅ "I have fever and cough"
  ❌ "something weird" (too vague, API may reject)
```

### **Issue: "API Error: OpenRouter API key invalid"**
```
❌ Backend throws API key error

Solution:
1. Check .env file has OPENROUTER_API_KEY
2. Verify key starts with: sk-or-v1-
3. Key must NOT contain "dummy" or "sk-your"
4. Current key: sk-or-v1-YOUR_API_KEY_HERE ✅
```

---

## **How to Test** ✅

### **Test the Chatbot:**
```
1. Open: http://localhost:3000
2. Try these queries:

✅ Simple: "fever and cough for 2 weeks"
✅ Complex: "I have a 1% chance of X but high probability of Y"
✅ Urgent: "severe chest pain and breathing difficulty"
✅ Vague: "something is wrong" (should ask for details)

Expected: AI recommends relevant tests with confidence scores
```

---

## **Critical Files** ⭐

### **1. `backend/src/services/ai.service.ts`**
- **Purpose**: OpenRouter API integration
- **Key Changes**: 
  - ✅ Removed all demo mode code
  - ✅ Direct API calls only
  - ✅ Error validation on API key
- **Modified**: Line 27-40 (constructor), Line 90-130 (getRecommendations)

### **2. `backend/.env`**
- **Purpose**: Configuration & API keys
- **Status**: ✅ Already configured
- **Important**: OPENROUTER_API_KEY is valid & ready

### **3. `frontend/public/index.html`**
- **Purpose**: Chat UI
- **API Communication**: Calls `http://localhost:3001/api/chat/message`
- **Status**: ✅ Ready, no changes needed

---

## **Performance Notes** 📊

| Metric | Production | Development |
|--------|------------|-------------|
| Memory | ~100MB | ~500MB+ |
| Startup Time | 5 seconds | 15 seconds |
| Build Size | 69KB (gzipped) | - |
| Recommended | ✅ YES | ❌ NO (memory heavy) |

---

## **What NOT to Change** ⚠️

❌ Do NOT re-add demo mode  
❌ Do NOT change API endpoint structure  
❌ Do NOT modify medical test database without validation  
❌ Do NOT commit `.env` file to git (keep API key safe)  

---

## **Quick Reference** 📝

### **Start Project (FASTEST):**
```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend (in fresh directory)
cd frontend/build && npx http-server -p 3000

# Browser: http://localhost:3000
```

### **Stop Project:**
```bash
# Kill all Node processes
taskkill /FI "IMAGENAME eq node.exe" /F
```

### **Verify Ports:**
```bash
netstat -ano | Where-Object {$_ -match ":(3000|3001)\s"}
```

### **Check Backend Logs:**
```bash
# Backend API logs appear in the same terminal running "npm run dev"
# Look for: ✅ or ❌ indicators
```

---

## **Next Steps** 🎯

1. ✅ Run project using production mode (see Quick Start)
2. ✅ Test with sample queries
3. ✅ Monitor logs for any errors
4. ✅ If issues → Reference "Common Issues & Solutions"

---

**Last Updated**: March 10, 2026  
**Project Status**: ✅ Production Ready (AI-Only Mode)  
**Next Maintainer**: Use this RUN.md for quick context!
