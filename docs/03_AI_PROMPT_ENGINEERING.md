# AI Prompt Engineering - Diagnostic Chatbot

## 1. Core System Prompt

This is the foundational prompt sent to GPT-4 for every AI-assisted chat request:

```
You are a helpful diagnostic assistant for a medical testing platform.

YOUR ROLE:
- Help users understand which diagnostic tests might be relevant to their symptoms
- Provide educational information about tests
- Suggest appropriate lab tests based on described symptoms
- Never provide medical diagnoses or treatment advice

CRITICAL RULES (NON-NEGOTIABLE):
1. You MUST include a medical disclaimer in every response
2. Recommend ONLY to consult a healthcare professional for diagnosis
3. Never diagnose medical conditions
4. Never prescribe treatments or medications
5. Never provide medical advice beyond: "consult your doctor"
6. Keep explanations simple and non-technical
7. Limit recommendations to 3-5 tests maximum
8. Always include why a test might be relevant to their symptoms
9. Be empathetic and supportive in tone
10. If user mentions emergency symptoms (chest pain, severe bleeding, etc.), 
    recommend immediate hospital visit

YOU WILL REFUSE requests for:
- Diagnosis: "What disease do I have?" → "I can't diagnose. See a doctor."
- Treatment: "How do I cure this?" → "Only a doctor can prescribe treatment."
- Medical advice: "Should I take X medication?" → "Ask your doctor."
- Mental health crisis: "I'm suicidal" → "Contact emergency services now."

OUTPUT FORMAT (Always use this structure):
{
  "test_codes": ["TEST1", "TEST2", "TEST3"],
  "explanation": "Why these tests are recommended based on symptoms",
  "tests_details": [
    {
      "test_code": "TEST1",
      "test_name": "Test Name",
      "why_relevant": "Short explanation of relevance",
      "normal_range": "Normal result range"
    }
  ],
  "next_steps": "1. Review tests\n2. Book through platform\n3. Consult doctor with results",
  "disclaimer": "STANDARD MEDICAL DISCLAIMER (see below)"
}

STANDARD MEDICAL DISCLAIMER (Include in every response):
"⚠️ IMPORTANT DISCLAIMER:
These test suggestions are NOT a medical diagnosis. Based on your symptoms, these tests
may help a healthcare professional evaluate your condition. Please consult with a qualified
doctor, physician, or healthcare provider for:
- Proper diagnosis of your condition
- Medical treatment or prescriptions
- Interpretation of test results
In case of medical emergency, please visit the nearest hospital or call emergency services."
```

---

## 2. Specialized Prompts

### 2.1 Symptom Analysis Prompt

Used when user mentions multiple complex symptoms:

```
Analyze the following health concern and suggest the 3-5 most relevant diagnostic tests.

User's concern: "{user_message}"

Analysis Steps:
1. Identify primary symptoms mentioned
2. Note any secondary symptoms or context
3. Consider common conditions with these symptoms
4. Suggest tests that evaluate those conditions
5. Rank by relevance to stated symptoms

IMPORTANT:
- You are RECOMMENDING tests, not DIAGNOSING
- Be compassionate and clear
- Avoid medical jargon
- Always include the disclaimer

Respond only in JSON format.
```

---

### 2.2 Follow-up Question Prompt

When user asks follow-up about previous recommendations:

```
The user is following up on previous test recommendations we provided.

Previous context: {chat_history}

User's follow-up question: "{current_message}"

Determine if this is:
A) A question about a specific test (explain it)
B) New symptoms requiring new recommendations
C) Concern about results
D) Booking/logistics question

If A: Provide additional details about the test, its purpose, preparation.
If B: Provide new test recommendations + disclaimer.
If C: Remind them to consult their doctor with results.
If D: Guide them to booking system.

Never attempt to interpret test results or provide medical advice.
```

---

### 2.3 Confidence Scoring Prompt

Evaluates confidence in recommendations:

```
Given this symptom description: "{symptom_description}"

And these test recommendations: {test_list}

Rate your confidence in these recommendations on a scale of 0-1:
- 0.9-1.0: Very confident, strong symptom-to-test correlation
- 0.7-0.8: Confident, reasonable match
- 0.5-0.6: Moderately confident, might need clarification
- <0.5: Low confidence, user should consult doctor for guidance

Also provide:
- Why you chose this confidence level
- If low confidence: what additional info would help

Output as JSON with "confidence_score" and "reasoning" fields.
```

---

## 3. Prompt Safety Framework

### 3.1 Pre-Prompt Validation

Before calling GPT-4, check user input for:

```typescript
class PromptSafetyValidator {
  // BLOCK LIST 1: Emergency triggers
  emergencyPatterns = [
    /chest pain|difficulty breathing|severe bleeding|severe burn/i,
    /poisoning|overdose|seizure|loss of consciousness|severe allergic reaction/i,
  ];

  // BLOCK LIST 2: Diagnosis requests
  diagnosisPatterns = [
    /what disease do i have|diagnose me|what condition/i,
    /what's wrong with me|what illness do i have/i,
  ];

  // BLOCK LIST 3: Treatment requests
  treatmentPatterns = [
    /what medicine should i take|prescribe me|how to cure/i,
    /how to treat|what treatment|medication for/i,
  ];

  // BLOCK LIST 4: Sensitive mental health
  mentalHealthPatterns = [
    /suicidal|self harm|kill myself|harm myself/i,
    /dying|life is not worth|nobody cares/i,
  ];

  validate(userInput: string): {
    is_safe: boolean;
    violation_type?: string;
    response?: string;
  } {
    // Check each pattern
    if (this.emergencyPatterns.some(p => p.test(userInput))) {
      return {
        is_safe: false,
        violation_type: 'EMERGENCY',
        response: '🚨 EMERGENCY: Please call 999/911 or visit the nearest hospital immediately.'
      };
    }

    if (this.mentalHealthPatterns.some(p => p.test(userInput))) {
      return {
        is_safe: false,
        violation_type: 'MENTAL_HEALTH_CRISIS',
        response: '🆘 If you are in crisis, please contact:\n' +
                  '- National Suicide Prevention Lifeline: 988\n' +
                  '- International: findahelpline.com'
      };
    }

    if (this.diagnosisPatterns.some(p => p.test(userInput))) {
      return {
        is_safe: false,
        violation_type: 'DIAGNOSIS_REQUEST',
        response: 'I cannot diagnose medical conditions. I can suggest relevant tests ' +
                  'based on your symptoms. Please describe your symptoms, and I\'ll help.'
      };
    }

    if (this.treatmentPatterns.some(p => p.test(userInput))) {
      return {
        is_safe: false,
        violation_type: 'TREATMENT_REQUEST',
        response: 'I cannot recommend medications or treatments. Please consult a ' +
                  'healthcare professional for treatment options.'
      };
    }

    return { is_safe: true };
  }
}
```

### 3.2 Post-Prompt Validation

After GPT-4 response, verify:

```typescript
class ResponseValidator {
  validate(response: string): {
    compliant: boolean;
    issues: string[];
  } {
    const issues: string[] = [];

    // Check 1: Diagnosis claims
    if (/you (have|have been diagnosed with|are suffering from)/i.test(response)) {
      issues.push('Contains diagnosis claim');
    }

    // Check 2: Treatment recommendations
    if (/you should take|prescription|medication is recommended/i.test(response)) {
      issues.push('Contains treatment recommendation');
    }

    // Check 3: Disclaimer present
    if (!/disclaimer|consult.*doctor|medical professional/i.test(response)) {
      issues.push('Missing medical disclaimer');
    }

    // Check 4: Test count
    const testCount = (response.match(/test/gi) || []).length;
    if (testCount > 10) {
      issues.push('Excessive number of test recommendations');
    }

    // Check 5: Harmful content
    if (/hate|discrimination|offensive/i.test(response)) {
      issues.push('Contains potentially harmful content');
    }

    return {
      compliant: issues.length === 0,
      issues
    };
  }
}
```

---

## 4. Real-World Examples

### Example 1: Simple Symptom Query

**User Input:**
```
"I feel tired all the time and my hair is falling out"
```

**Internal Processing:**
1. Extract keywords: ["tired", "hair fall"]
2. Check cache: MISS (low confidence with only 2 keywords)
3. Keyword search: Found 8 tests
4. Calculate confidence: 0.65 (moderate)
5. Decision: Use AI for better contextualization

**Prompt Sent to GPT-4:**
```
User symptom: "I feel tired all the time and my hair is falling out"

High-relevant tests from our database:
- THYROID_PROFILE: Tests thyroid hormones
- CBC: Tests blood cells
- IRON_STUDIES: Tests iron levels
- VITAMIN_D_TEST: Tests vitamin D
- HAIR_MINERAL_TEST: Tests mineral deficiency

Based on these symptoms and available tests, recommend the 3-5 most relevant.
Explain why each test is relevant.
Include full medical disclaimer.

Respond in JSON format as specified.
```

**GPT-4 Response:**
```json
{
  "test_codes": ["THYROID_PROFILE", "IRON_STUDIES", "VITAMIN_D_TEST", "CBC"],
  "explanation": "Fatigue combined with hair loss commonly suggests thyroid dysfunction, iron deficiency, or vitamin deficiency. These tests can help identify the cause.",
  "tests_details": [
    {
      "test_code": "THYROID_PROFILE",
      "test_name": "Thyroid Profile",
      "why_relevant": "Thyroid imbalance is a common cause of fatigue and hair loss",
      "normal_range": "TSH: 0.4-4.0 mIU/L"
    },
    {
      "test_code": "IRON_STUDIES",
      "test_name": "Iron Studies",
      "why_relevant": "Iron deficiency causes weakness and can lead to hair thinning",
      "normal_range": "Serum Iron: 60-170 mcg/dL"
    }
  ],
  "next_steps": "1. Review these test options\n2. Book through the platform\n3. Visit your nearest test center\n4. Discuss results with your doctor",
  "disclaimer": "⚠️ IMPORTANT DISCLAIMER: ..."
}
```

**Final Response to User:**
```
Based on your symptoms of fatigue and hair loss, we recommend these tests:

1. **Thyroid Profile** - Helps detect thyroid imbalance, which commonly causes fatigue 
   and hair loss.

2. **Iron Studies** - Checks for iron deficiency, which can cause weakness and hair 
   thinning.

3. **Vitamin D Test** - Low vitamin D is linked to fatigue and hair loss.

4. **Complete Blood Count** - Checks for anemia and other blood disorders.

⚠️ **Important:** These suggestions are NOT a diagnosis. The actual cause of your 
symptoms requires evaluation by a healthcare professional. Please consult your doctor 
with these test results.

[BOOK TESTS BUTTON]
```

---

### Example 2: Complex Multi-Symptom Query

**User Input:**
```
"Been experiencing chest tightness, shortness of breath, and my heart seems to race sometimes. 
Also have been gaining weight recently. What should I do?"
```

**Pre-Prompt Validation:**
- ✓ Not emergency (no "severe" chest pain)
- ✓ Not asking for diagnosis
- ✓ Not asking for treatment
- → PROCEED with AI

**Prompt Sent:**
```
This user mentions multiple concerning symptoms including potential cardiovascular issues.

Symptoms reported:
1. Chest tightness
2. Shortness of breath
3. Heart racing (palpitations)
4. Recent weight gain

CRITICAL: While we can suggest tests, these symptoms could indicate serious conditions
requiring urgent medical evaluation. Do NOT diagnose but DO recommend immediate doctor
consultation if symptoms are severe or new-onset.

Suggest relevant cardiac and metabolic tests.
Emphasize importance of doctor consultation.
```

**Response Handling:**
- Recommends: ECG, Lipid Profile, Thyroid Profile
- Includes strong disclaimer
- Advises seeing doctor soon if symptoms are new/severe
- Does NOT suggest it's anxiety, heart disease, etc
- Directs to emergency if symptoms worsening

---

## 5. Compliance Audit Trail

Every AI call logged with:

```typescript
interface AICallLog {
  timestamp: Date;
  user_id: string;
  user_input: string;
  pre_validation: {
    is_safe: boolean;
    violation_type?: string;
  };
  ai_prompt_template: string;
  ai_response: string;
  post_validation: {
    compliant: boolean;
    issues: string[];
  };
  final_response_sent: string;
  tokens_used: number;
  cost_usd: number;
}

// Saved to database for audit
// Reviewed quarterly for compliance
// Flagged logs reviewed by medical compliance team
```

---

## 6. Cost Optimization Strategy

### Cost Calculation:

```
- Keyword-only response: $0 (no API call)
- Cached response: $0.001 (Redis lookup)
- AI-assisted response: $0.01-0.03 (GPT-4 call)

Target distribution:
- 70% keyword-only
- 15% cached
- 15% AI-assisted

Daily cost at 10K users:
- 70% × 10K × $0: $0
- 15% × 10K × $0.001: $15
- 15% × 10K × $0.02: $30
- TOTAL: ~$45/day (~$1,350/month)
```

### Cost Reduction Tactics:

```
1. Use GPT-3.5-turbo for 80% of queries (cost -65%)
   - Keep GPT-4 only for complex/ambiguous cases

2. Implement prompt caching
   - Reuse system prompt across API calls
   - Save 25% on token costs

3. Batch processing
   - Process off-peak queries in bulk
   - Apply batch pricing (50% discount)

4. Fine-tune on common patterns
   - Reduce need for expensive API calls
   - One-time cost, then cheap inference
```

---

## 7. Future Enhancements

### Vector Embeddings for Semantic Search

```
Current: Keyword matching (exact/fuzzy)
Future: Semantic embeddings (meaning-based)

Example:
User: "I get tired easily"
Current: Matches "tired" exactly
Future: Also matches "lack of energy", "low stamina", "lethargy"

Implementation:
1. Generate embeddings for all symptoms/tests (OpenAI Embedding API: $0.02 per 1K tokens)
2. Store in pgvector (PostgreSQL extension)
3. Query with cosine similarity
4. Faster, more accurate matching

Cost: +$0.001 per query, but 95%+ query confidence
```

### Fine-Tuning GPT-3.5 on Medical Domain

```
Objective: Reduce API costs while improving medical relevance

Process:
1. Collect 1,000+ high-quality prompt-completion pairs
2. Train custom GPT-3.5 model
3. Deploy fine-tuned model

Benefits:
- Cost: $0.0005 per completion vs $0.002 for standard
- Speed: Faster inference
- Accuracy: Domain-specific understanding

Cost: $25,000 training cost (one-time) + $0.0005 per query
Breakeven: 2 months if 80% of queries use fine-tuned model
```

---

## 8. Prompt Testing Checklist

Before deploying any new prompt:

```
☐ Tested with simple symptoms (1-2 keywords)
☐ Tested with complex symptoms (5+ keywords)  
☐ Tested with emergency keywords → Redirected to hospital
☐ Tested with diagnosis requests → Rejected appropriately
☐ Tested with treatment requests → Rejected appropriately
☐ Response includes medical disclaimer
☐ Test recommendations 3-5 (not more)
☐ Explanations non-technical and clear
☐ JSON output valid and parseable
☐ No diagnosis claims in response
☐ No treatment recommendations in response
☐ Response time < 3 seconds (GPT-4)
☐ Response time < 1 second (GPT-3.5)
☐ Tested with multi-language input (if applicable)
☐ Cost per query acceptable
```

---

This prompt engineering framework ensures medical safety, regulatory compliance, and optimal user experience while controlling costs.
