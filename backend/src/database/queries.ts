import { getDatabase } from './connection';
import { RowDataPacket } from 'mysql2';

export interface DiagnosticTest extends RowDataPacket {
  id: string;
  testCode: string;
  testName: string;
  category: string;
  description?: string;
  sampleType?: string;
  priceInr: number;
  fastingRequired?: boolean;
  timeToResultHours?: number;
  relatedConditions?: any;
  tags?: any;
  bookingCount?: number;
  averageRating?: number;
  isActive: boolean;
}

export interface DiagnosticTestWithKeywords extends DiagnosticTest {
  keywords?: string[];
  explanation?: string;
}

export class DiagnosticTestQueries {
  /**
   * Get all active diagnostic tests
   */
  static async getAllTests(): Promise<DiagnosticTest[]> {
    const pool = getDatabase();
    const [rows] = await pool.query(
      'SELECT * FROM diagnostic_tests WHERE isActive = true ORDER BY bookingCount DESC'
    );
    return rows as DiagnosticTest[];
  }

  /**
   * Get all tests with their keywords
   */
  static async getAllTestsWithKeywords(): Promise<DiagnosticTestWithKeywords[]> {
    const pool = getDatabase();
    const tests = await this.getAllTests() as DiagnosticTestWithKeywords[];
    
    // Fetch keywords for each test
    for (const test of tests) {
      const [keywordRows] = await pool.query(
        'SELECT keyword FROM symptom_keywords WHERE testId = ? ORDER BY relevanceWeight DESC',
        [test.id]
      );
      test.keywords = (keywordRows as any[]).map(k => k.keyword);
      test.explanation = test.description;
    }
    
    return tests;
  }

  /**
   * Get tests by category
   */
  static async getTestsByCategory(category: string): Promise<DiagnosticTest[]> {
    const pool = getDatabase();
    const [rows] = await pool.query(
      'SELECT * FROM diagnostic_tests WHERE category = ? AND isActive = true ORDER BY averageRating DESC',
      [category]
    );
    return rows as DiagnosticTest[];
  }

  /**
   * Search tests by keyword
   */
  static async searchTestsByKeyword(keyword: string): Promise<DiagnosticTest[]> {
    const pool = getDatabase();
    const searchTerm = `%${keyword.toLowerCase()}%`;
    const [rows] = await pool.query(
      `SELECT DISTINCT dt.* FROM diagnostic_tests dt
       LEFT JOIN symptom_keywords sk ON dt.id = sk.testId
       WHERE (LOWER(dt.testName) LIKE ? OR LOWER(sk.keyword) LIKE ?)
       AND dt.isActive = true
       ORDER BY dt.bookingCount DESC`,
      [searchTerm, searchTerm]
    );
    return rows as DiagnosticTest[];
  }

  /**
   * Get symptom matches for AI recommendations
   */
  static async getSymptomMatches(symptom: string): Promise<any[]> {
    const pool = getDatabase();
    const searchTerm = `%${symptom.toLowerCase()}%`;
    const [rows] = await pool.query(
      `SELECT sk.keyword, sk.normalizedKeyword, dt.id as testId, dt.testName, 
              dt.priceInr, dt.category, dt.description, sk.relevanceWeight
       FROM symptom_keywords sk
       JOIN diagnostic_tests dt ON sk.testId = dt.id
       WHERE (LOWER(sk.normalizedKeyword) LIKE ? OR LOWER(sk.keyword) LIKE ?)
       AND dt.isActive = true
       ORDER BY sk.relevanceWeight DESC
       LIMIT 10`,
      [searchTerm, searchTerm]
    );
    return rows as any[];
  }

  /**
   * Get top trending tests
   */
  static async getTopTests(limit: number = 10): Promise<DiagnosticTest[]> {
    const pool = getDatabase();
    const [rows] = await pool.query(
      'SELECT * FROM diagnostic_tests WHERE isActive = true ORDER BY bookingCount DESC LIMIT ?',
      [limit]
    );
    return rows as DiagnosticTest[];
  }

  /**
   * Get tests by multiple keywords
   */
  static async getTestsBySymptoms(symptoms: string[]): Promise<any[]> {
    if (symptoms.length === 0) {
      return [];
    }

    const pool = getDatabase();
    const placeholders = symptoms.map(() => '?').join(',');
    const [rows] = await pool.query(
      `SELECT DISTINCT dt.id, dt.testName, dt.category, dt.description, 
              dt.priceInr, dt.fastingRequired, SUM(sk.relevanceWeight) as totalRelevance
       FROM diagnostic_tests dt
       LEFT JOIN symptom_keywords sk ON dt.id = sk.testId
       WHERE sk.normalizedKeyword IN (${placeholders})
       AND dt.isActive = true
       GROUP BY dt.id
       ORDER BY totalRelevance DESC`,
      symptoms.map(s => s.toLowerCase().trim())
    );
    return rows as any[];
  }

  /**
   * Get a single test by ID with keywords
   */
  static async getTestById(testId: string): Promise<DiagnosticTestWithKeywords | null> {
    const pool = getDatabase();
    const [tests] = await pool.query(
      'SELECT * FROM diagnostic_tests WHERE id = ?',
      [testId]
    );
    
    if (!tests || (tests as any[]).length === 0) return null;
    
    const test = (tests as any[])[0] as DiagnosticTestWithKeywords;
    const [keywordRows] = await pool.query(
      'SELECT keyword FROM symptom_keywords WHERE testId = ? ORDER BY relevanceWeight DESC',
      [testId]
    );
    test.keywords = (keywordRows as any[]).map(k => k.keyword);
    return test;
  }

  /**
   * Update test description by ID
   */
  static async updateTestDescription(testId: string, description: string): Promise<boolean> {
    const pool = getDatabase();
    const [result] = await pool.query(
      'UPDATE diagnostic_tests SET description = ? WHERE id = ?',
      [description, testId]
    );
    return (result as any).affectedRows > 0;
  }

  /**
   * Get all tests for batch processing (with keywords)
   */
  static async getAllTestsForProcessing(): Promise<DiagnosticTestWithKeywords[]> {
    const pool = getDatabase();
    const [tests] = await pool.query(
      'SELECT * FROM diagnostic_tests WHERE isActive = true ORDER BY testName'
    );
    
    const testsWithKeywords: DiagnosticTestWithKeywords[] = [];
    for (const test of tests as any[]) {
      const [keywordRows] = await pool.query(
        'SELECT keyword FROM symptom_keywords WHERE testId = ? ORDER BY relevanceWeight DESC',
        [test.id]
      );
      test.keywords = (keywordRows as any[]).map(k => k.keyword);
      testsWithKeywords.push(test as DiagnosticTestWithKeywords);
    }
    return testsWithKeywords;
  }
}
