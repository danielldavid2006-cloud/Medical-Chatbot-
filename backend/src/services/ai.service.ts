import OpenAI from 'openai';
import winston from 'winston';
import { DiagnosticTestQueries, DiagnosticTestWithKeywords } from '../database/queries';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: 'ai-service' },
  transports: [
    new winston.transports.Console({
      format: winston.format.simple(),
    }),
  ],
});

/**
 * AI Service for diagnostic recommendations
 * Uses OpenRouter (OpenAI-compatible API) to provide intelligent medical test recommendations
 */
class AIService {
  private client: OpenAI;
  private model = 'openai/gpt-3.5-turbo'; // Using OpenRouter's OpenAI model

  constructor() {
    const apiKey = process.env.OPENROUTER_API_KEY;
    
    // Validate API key - warn if missing or looks like demo
    if (!apiKey) {
      logger.warn('⚠️ WARNING: OPENROUTER_API_KEY is not set in .env file');
    } else if (apiKey.includes('sk-your') || apiKey.includes('dummy')) {
      logger.warn('⚠️ WARNING: OPENROUTER_API_KEY appears to be a placeholder. Real API will fail.');
    } else {
      logger.info('✅ OpenRouter API Key detected. AI mode active.');
    }
    
    // Use OpenRouter's API endpoint with OpenAI SDK (OpenRouter is OpenAI-compatible)
    this.client = new OpenAI({
      apiKey: apiKey || 'sk-placeholder-for-startup',
      baseURL: 'https://openrouter.ai/api/v1',
      defaultHeaders: {
        'HTTP-Referer': process.env.OPENROUTER_SITE_URL || 'http://localhost:3000',
        'X-OpenRouter-Title': process.env.OPENROUTER_SITE_NAME || 'Diagnostic Chatbot',
      },
    });
  }

  /**
   * Generate a detailed description for a diagnostic test
   * Returns a concise explanation of what the test does and what it detects
   */
  private generateTestDescription(testName: string, category: string, aiReason?: string): string {
    // Map of test names to their detailed descriptions
    const testDescriptions: { [key: string]: string } = {
      'Abdominal Ultrasound': 'A non-invasive imaging test that uses sound waves to visualize the organs in your abdomen, including the liver, pancreas, kidneys, and gallbladder, to detect abnormalities, inflammation, or infections.',
      'Blood Sugar (Fasting & Random)': 'Measures glucose levels in your blood to diagnose diabetes or prediabetes. Fasting tests measure blood sugar after 8+ hours without food, while random tests can be done at any time.',
      'Chest X-Ray': 'An imaging test that uses low-dose radiation to visualize your lungs, heart, and chest cavity to detect infections, fluid, tumors, or other abnormalities affecting respiratory health.',
      'Complete Blood Count (CBC)': 'Analyzes your red blood cells, white blood cells, and platelets to detect infections, anemia, blood disorders, or immune system issues.',
      'COVID-19 RT-PCR Test': 'Detects the presence of the coronavirus that causes COVID-19 by analyzing respiratory samples, providing accurate diagnosis of active infection.',
      'Electrocardiogram (ECG)': 'Records the electrical activity of your heart to detect arrhythmias, heart damage, inflammation, or other cardiac conditions.',
      'H. Pylori Test': 'Detects Helicobacter pylori bacteria in your stomach, which can cause ulcers and gastritis. Tests can be done via blood, breath, or stool samples.',
      'Kidney Function Test (RFT)': 'Measures creatinine and blood urea nitrogen to assess how well your kidneys are filtering waste from your blood and managing fluid balance.',
      'Lipid Profile': 'Measures cholesterol and triglyceride levels to assess your cardiovascular risk and monitor heart health.',
      'Liver Function Test (LFT)': 'Evaluates liver enzymes and proteins to assess liver health and detect inflammation, damage, or disease.',
      'PSA (Prostate Specific Antigen)': 'Measures a protein produced by the prostate gland to screen for prostate cancer or benign prostate enlargement.',
      'Rheumatoid Factor & ANA': 'Blood tests that detect antibodies associated with autoimmune diseases like rheumatoid arthritis and lupus.',
      'Skin Biopsy': 'A tissue sample from your skin examined under a microscope to diagnose skin conditions, infections, or skin cancer.',
      'Thyroid Profile (TSH, T3, T4)': 'Measures thyroid hormones to diagnose thyroid dysfunction, including hypothyroidism and hyperthyroidism, which affect metabolism and energy levels.',
      'Vitamin B12 & Folate': 'Measures these essential vitamins to detect deficiencies that can cause anemia, fatigue, nerve damage, and cognitive issues.',
    };

    // Return specific description if available, otherwise use AI reason with category
    if (testDescriptions[testName]) {
      return testDescriptions[testName];
    }

    // Fallback description if test not in map
    if (aiReason) {
      return `${testName} is a ${category} test recommended because ${aiReason.toLowerCase()}. This test helps detect and diagnose various ${category.toLowerCase()} conditions.`;
    }

    return `${testName} is a diagnostic test in the ${category} field that helps identify specific health conditions and abnormalities.`;
  }

  /**
   * Get test recommendations from AI based on symptoms
   * IMPORTANT: This project is AI-ONLY. No demo/fallback modes.
   */
  async getRecommendations(symptoms: string): Promise<{
    tests: Array<{
      test_name: string;
      category: string;
      price_inr: number;
      explanation: string;
      relevance_score: number;
      time_to_result_hours?: number;
      fasting_required?: boolean;
      sample_type?: string;
      preparation_instructions?: string;
      description?: string;
    }>;
    disclaimer: string;
  }> {
    const trimmedSymptoms = symptoms.trim();
    
    if (!trimmedSymptoms) {
      throw new Error('Empty symptoms provided');
    }

    logger.info('Getting recommendations', { 
      symptomsLength: trimmedSymptoms.length,
      symptomsPreview: trimmedSymptoms.substring(0, 50),
    });

    // Validate API key before making request
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey || apiKey.includes('sk-your') || apiKey.includes('dummy') || apiKey === 'sk-placeholder-for-startup') {
      const errorMsg = '❌ API Error: OpenRouter API key is invalid or missing. Please set a valid OPENROUTER_API_KEY in .env file';
      logger.error(errorMsg);
      throw new Error(errorMsg);
    }

    logger.info('🚀 Calling OpenRouter AI API (AI-ONLY MODE)');
    return await this.getRealAIRecommendations(trimmedSymptoms);
  }

  /**
   * Get real AI recommendations from OpenRouter API
   */
  private async getRealAIRecommendations(symptoms: string) {
    try {
      logger.info('🤖 Calling OpenRouter API for intelligent recommendations', { symptoms });
      
      const systemPrompt = `You are a medical diagnostic AI assistant specialized in recommending appropriate medical tests. 
Analyze patient symptoms holistically and recommend the MOST RELEVANT tests.

AVAILABLE TESTS (15 total):
1. Abdominal Ultrasound - Radiology - For abdominal pain, digestive issues, organ imaging
2. Blood Sugar (Fasting & Random) - Endocrinology - For metabolic issues, diabetes screening
3. Chest X-Ray - Radiology - For respiratory issues, chest pain, breathing problems
4. Complete Blood Count (CBC) - Hematology - For infections, anemia, general health check
5. COVID-19 RT-PCR - Infectious Disease - For respiratory illness with fever/cough
6. ECG - Cardiology - For chest pain, irregular heartbeat, cardiac risk
7. H. Pylori Test - Gastroenterology - For stomach pain, ulcers, digestive issues
8. Kidney Function Test (RFT) - Nephrology - For swelling, dark urine, high BP, kidney issues
9. Lipid Profile - Cardiology - For heart disease risk, high cholesterol, metabolic issues
10. Liver Function Test (LFT) - Hepatology - For jaundice, abdominal pain, liver issues
11. PSA - Urology - For prostate screening in men over 40
12. Rheumatoid Factor & ANA - Rheumatology - For joint pain, inflammation, autoimmune symptoms
13. Skin Biopsy - Dermatology - For skin lesions, rashes, suspected skin cancer
14. Thyroid Profile (TSH, T3, T4) - Endocrinology - For fatigue, weight changes, temperature sensitivity
15. Vitamin B12 & Folate - Nutrition - For weakness, numbness, neurological symptoms

RECOMMENDATION STRATEGY:
1. Analyze EACH symptom individually
2. Match symptoms to relevant tests (not all tests match every symptom)
3. Return 4-6 most relevant tests based on symptom analysis
4. VARY recommendations based on different symptom combinations
5. Avoid recommending the same tests repeatedly - different symptoms = different tests
6. Prioritize tests that directly address the reported symptoms

CRITICAL RULES:
- Only recommend tests that match the specific symptoms mentioned
- Do NOT recommend all general tests for every query
- Think like a medical professional - be selective and targeted
- Each recommendation must have a clear connection to stated symptoms

Return ONLY valid JSON (no markdown, no code blocks):
{
  "tests": [
    {"name": "Test Name", "category": "Category", "reason": "Specific reason for this patient's symptoms"},
    ...
  ]
}`;

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Patient symptoms: ${symptoms}\n\nAnalyze these symptoms carefully and recommend the MOST RELEVANT tests. Be selective - only recommend tests that directly address these specific symptoms. Vary your recommendations based on the unique symptom profile.` }
        ],
        max_tokens: 500,
        temperature: 0.4,
      });

      const content = response.choices[0]?.message?.content || '{}';
      logger.info('OpenRouter API response', { responseLength: content.length });
      
      // Parse JSON response
      let recommendedTests: any[] = [];
      try {
        // Extract JSON from potential markdown code blocks
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        const jsonStr = jsonMatch ? jsonMatch[0] : content;
        const parsed = JSON.parse(jsonStr);
        recommendedTests = parsed.tests || [];
      } catch (parseError) {
        logger.error('Failed to parse OpenRouter response', { error: parseError });
        throw new Error(`Failed to parse AI response: ${parseError}`);
      }

      // Fetch test database for pricing and additional info
      const testDatabase = await DiagnosticTestQueries.getAllTestsWithKeywords();
      
      // Create multiple mapping strategies for test name matching
      const testMapByName = new Map();
      const testMapByCode = new Map();
      const testMapByKeyword = new Map();
      
      testDatabase.forEach(test => {
        testMapByName.set(test.testName.toLowerCase(), test);
        testMapByCode.set(test.testCode?.toLowerCase(), test);
        
        // Extract key terms from test name for fuzzy matching
        const keyTerms = test.testName.toLowerCase().split(/[\s\-()]+/);
        keyTerms.forEach(term => {
          if (term && term.length > 2) {
            if (!testMapByKeyword.has(term)) {
              testMapByKeyword.set(term, []);
            }
            testMapByKeyword.get(term).push(test);
          }
        });
      });

      // Function to find best matching test
      const findMatchingTest = (aiTestName: string): any => {
        const query = aiTestName.toLowerCase().trim();
        
        // 1. Try exact match
        if (testMapByName.has(query)) {
          return testMapByName.get(query);
        }
        
        // 2. Try code match
        if (testMapByCode.has(query)) {
          return testMapByCode.get(query);
        }
        
        // 3. Try keyword matching - find best match
        const queryTerms = query.split(/[\s\-()]+/).filter(t => t.length > 2);
        let bestMatch = null;
        let bestScore = 0;
        
        for (const [keyword, tests] of testMapByKeyword.entries()) {
          if (queryTerms.some(term => term.includes(keyword) || keyword.includes(term))) {
            // All tests with this keyword are matches
            tests.forEach((test: DiagnosticTestWithKeywords) => {
              const matchScore = queryTerms.filter(term => 
                test.testName.toLowerCase().includes(term)
              ).length;
              if (matchScore > bestScore) {
                bestScore = matchScore;
                bestMatch = test;
              }
            });
          }
        }
        
        return bestMatch;
      };

      // Match recommended tests with database
      const formattedTests: Array<{
        test_name: string;
        category: string;
        price_inr: number;
        explanation: string;
        relevance_score: number;
        time_to_result_hours?: number;
        fasting_required?: boolean;
        sample_type?: string;
        preparation_instructions?: string;
        description?: string;
      }> = [];

      for (const aiTest of recommendedTests.slice(0, 6)) {
        const dbTest = findMatchingTest(aiTest.name);
        if (dbTest) {
          formattedTests.push({
            test_name: String(dbTest.testName),
            category: String(dbTest.category),
            price_inr: Number(dbTest.priceInr),
            explanation: aiTest.reason || `${dbTest.testName} is recommended for your symptoms.`,
            relevance_score: 0.85,
            time_to_result_hours: dbTest.timeToResultHours ? Number(dbTest.timeToResultHours) : undefined,
            fasting_required: dbTest.fastingRequired ? Boolean(dbTest.fastingRequired) : undefined,
            sample_type: dbTest.sampleType ? String(dbTest.sampleType) : undefined,
            preparation_instructions: dbTest.fastingRequired ? 'Fasting for 8-12 hours recommended' : 'No special preparation needed',
            description: this.generateTestDescription(dbTest.testName, dbTest.category, aiTest.reason),
          });
        }
      }

      // If AI recommendations matched with database, return them
      if (formattedTests.length > 0) {
        logger.info('✅ AI successfully recommended tests', { count: formattedTests.length });
        return {
          tests: formattedTests,
          disclaimer: '🤖 AI-powered recommendations based on your symptoms. This is not a medical diagnosis. Please consult a qualified healthcare professional.',
        };
      }

      // No matches found - throw error instead of falling back
      throw new Error('AI returned tests but none matched the database. Please try again with different symptoms.');
    } catch (error: any) {
      logger.error('❌ AI Service Error - NO FALLBACK AVAILABLE:', { 
        error: error.message,
        type: error.constructor.name 
      });
      
      // Throw error with clear message - no demo mode fallback
      throw new Error(
        `AI Service failed: ${error.message}. This is an AI-powered system with no fallback mode. ` +
        `Possible causes: API key invalid, network issue, API rate limit exceeded. ` +
        `Please contact support or try again later.`
      );
    }
  }



  /**
   * Extract symptom keywords for suggestions
   */
  async getSymptonSuggestions(query: string): Promise<string[]> {
    const commonSymptoms = [
      'Fever',
      'Cough',
      'Headache',
      'Fatigue',
      'Hair Fall',
      'Weight Gain',
      'Weight Loss',
      'Dizziness',
      'Nausea',
      'Chest Pain',
      'Back Pain',
      'Joint Pain',
      'Throat Pain',
      'Weakness',
      'Anxiety',
    ];

    // Simple keyword matching for suggestions
    const queryLower = query.toLowerCase();
    return commonSymptoms.filter(symptom =>
      symptom.toLowerCase().includes(queryLower)
    );
  }


}

// Lazy singleton pattern - create instance only when first accessed
let serviceInstance: AIService | null = null;
export const getAIService = (): AIService => {
  if (!serviceInstance) {
    serviceInstance = new AIService();
  }
  return serviceInstance;
};

// Backwards compatibility export that works with existing code
export const aiService = {
  getRecommendations: (symptoms: string) => getAIService().getRecommendations(symptoms),
  getSymptonSuggestions: (query: string) => getAIService().getSymptonSuggestions(query),
} as any;
