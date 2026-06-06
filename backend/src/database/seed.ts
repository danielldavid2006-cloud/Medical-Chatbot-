import mysql from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';

const DIAGNOSTIC_TESTS = [
  {
    testCode: 'CBC',
    testName: 'Complete Blood Count (CBC)',
    category: 'Hematology',
    sampleType: 'Blood',
    priceInr: 299,
    fastingRequired: false,
    timeToResultHours: 24,
  },
  {
    testCode: 'TSH',
    testName: 'Thyroid Profile (TSH, T3, T4)',
    category: 'Endocrinology',
    sampleType: 'Blood',
    priceInr: 499,
    fastingRequired: false,
    timeToResultHours: 24,
  },
  {
    testCode: 'LIPID',
    testName: 'Lipid Profile',
    category: 'Cardiology',
    sampleType: 'Blood',
    priceInr: 399,
    fastingRequired: true,
    timeToResultHours: 24,
  },
  {
    testCode: 'LFT',
    testName: 'Liver Function Test (LFT)',
    category: 'Hepatology',
    sampleType: 'Blood',
    priceInr: 449,
    fastingRequired: false,
    timeToResultHours: 24,
  },
  {
    testCode: 'RFT',
    testName: 'Kidney Function Test (RFT)',
    category: 'Nephrology',
    sampleType: 'Blood',
    priceInr: 399,
    fastingRequired: false,
    timeToResultHours: 24,
  },
  {
    testCode: 'FBS',
    testName: 'Blood Sugar (Fasting & Random)',
    category: 'Endocrinology',
    sampleType: 'Blood',
    priceInr: 199,
    fastingRequired: true,
    timeToResultHours: 24,
  },
  {
    testCode: 'B12',
    testName: 'Vitamin B12 & Folate',
    category: 'Nutrition',
    sampleType: 'Blood',
    priceInr: 599,
    fastingRequired: false,
    timeToResultHours: 48,
  },
  {
    testCode: 'RTPCR',
    testName: 'COVID-19 RT-PCR Test',
    category: 'Infectious Disease',
    sampleType: 'Nasal Swab',
    priceInr: 449,
    fastingRequired: false,
    timeToResultHours: 24,
  },
  {
    testCode: 'XRay',
    testName: 'Chest X-Ray',
    category: 'Radiology',
    sampleType: 'X-Ray',
    priceInr: 299,
    fastingRequired: false,
    timeToResultHours: 2,
  },
  {
    testCode: 'ECG',
    testName: 'Electrocardiogram (ECG)',
    category: 'Cardiology',
    sampleType: 'Electrical Recording',
    priceInr: 249,
    fastingRequired: false,
    timeToResultHours: 1,
  },
  {
    testCode: 'ABDUS',
    testName: 'Abdominal Ultrasound',
    category: 'Radiology',
    sampleType: 'Ultrasound',
    priceInr: 599,
    fastingRequired: true,
    timeToResultHours: 1,
  },
  {
    testCode: 'HPYLORI',
    testName: 'H. Pylori Test',
    category: 'Gastroenterology',
    sampleType: 'Blood/Stool/Breath',
    priceInr: 399,
    fastingRequired: false,
    timeToResultHours: 48,
  },
  {
    testCode: 'RA',
    testName: 'Rheumatoid Factor & ANA',
    category: 'Rheumatology',
    sampleType: 'Blood',
    priceInr: 649,
    fastingRequired: false,
    timeToResultHours: 48,
  },
  {
    testCode: 'BIOPSY',
    testName: 'Skin Biopsy',
    category: 'Dermatology',
    sampleType: 'Skin Sample',
    priceInr: 1299,
    fastingRequired: false,
    timeToResultHours: 72,
  },
  {
    testCode: 'PSA',
    testName: 'PSA (Prostate Specific Antigen)',
    category: 'Urology',
    sampleType: 'Blood',
    priceInr: 449,
    fastingRequired: true,
    timeToResultHours: 24,
  },
];

const SYMPTOM_KEYWORDS = [
  // CBC related
  ['fever', 'cbc'],
  ['fatigue', 'cbc'],
  ['weakness', 'cbc'],
  ['pale', 'cbc'],
  ['infection', 'cbc'],
  // Thyroid related
  ['weight gain', 'tsh'],
  ['weight loss', 'tsh'],
  ['fatigue', 'tsh'],
  ['cold intolerance', 'tsh'],
  ['heat intolerance', 'tsh'],
  // Lipid related
  ['chest pain', 'lipid'],
  ['shortness of breath', 'lipid'],
  ['family history heart disease', 'lipid'],
  ['high cholesterol', 'lipid'],
  ['blood pressure', 'lipid'],
  // Liver related
  ['jaundice', 'lft'],
  ['abdominal pain', 'lft'],
  ['dark urine', 'lft'],
  ['pale stool', 'lft'],
  ['liver disease', 'lft'],
  // Kidney related
  ['swelling', 'rft'],
  ['high blood pressure', 'rft'],
  ['dark urine', 'rft'],
  ['protein in urine', 'rft'],
  ['kidney disease', 'rft'],
  // Blood Sugar related
  ['frequent urination', 'fbs'],
  ['excessive thirst', 'fbs'],
  ['unexplained weight loss', 'fbs'],
  ['blurred vision', 'fbs'],
  ['diabetes', 'fbs'],
  // B12 related
  ['numbness', 'b12'],
  ['tingling', 'b12'],
  ['memory loss', 'b12'],
  ['vitamin deficiency', 'b12'],
  ['anemia', 'b12'],
  // COVID related
  ['cough', 'rtpcr'],
  ['fever', 'rtpcr'],
  ['loss of taste', 'rtpcr'],
  ['loss of smell', 'rtpcr'],
  ['covid symptoms', 'rtpcr'],
  // Chest X-Ray related
  ['cough', 'xray'],
  ['chest pain', 'xray'],
  ['shortness of breath', 'xray'],
  ['pneumonia', 'xray'],
  ['tuberculosis', 'xray'],
  // ECG related
  ['chest pain', 'ecg'],
  ['irregular heartbeat', 'ecg'],
  ['heart palpitations', 'ecg'],
  ['shortness of breath', 'ecg'],
  ['arrhythmia', 'ecg'],
  // Abdominal Ultrasound related
  ['abdominal pain', 'abdus'],
  ['kidney stones', 'abdus'],
  ['gallstones', 'abdus'],
  ['liver enlargement', 'abdus'],
  ['pregnancy', 'abdus'],
  // H. Pylori related
  ['stomach pain', 'hpylori'],
  ['heartburn', 'hpylori'],
  ['nausea', 'hpylori'],
  ['stomach ulcer', 'hpylori'],
  ['indigestion', 'hpylori'],
  // Rheumatoid Factor related
  ['joint pain', 'ra'],
  ['joint swelling', 'ra'],
  ['arthritis', 'ra'],
  ['autoimmune disease', 'ra'],
  ['lupus', 'ra'],
  // Skin Biopsy related
  ['skin lesion', 'biopsy'],
  ['skin cancer', 'biopsy'],
  ['mole', 'biopsy'],
  ['suspicious skin growth', 'biopsy'],
  ['dermatology', 'biopsy'],
  // PSA related
  ['frequent urination', 'psa'],
  ['difficulty urinating', 'psa'],
  ['prostate cancer', 'psa'],
  ['prostate enlargement', 'psa'],
  ['male', 'psa'],
];

export async function initializeDatabaseSchema() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });

  try {
    // Create database
    await connection.execute(
      `CREATE DATABASE IF NOT EXISTS sooriya_diagnostic 
       CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    console.log('✅ Database created/exists');

    // Select the database
    await connection.changeUser({ database: 'sooriya_diagnostic' });

    // Create diagnostic_tests table
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS diagnostic_tests (
        id CHAR(36) PRIMARY KEY,
        testCode VARCHAR(50) UNIQUE NOT NULL,
        testName VARCHAR(255) NOT NULL,
        category VARCHAR(100) NOT NULL,
        sampleType VARCHAR(100),
        priceInr DECIMAL(10, 2) NOT NULL,
        fastingRequired BOOLEAN DEFAULT false,
        timeToResultHours INT,
        bookingCount INT DEFAULT 0,
        averageRating FLOAT DEFAULT 0,
        isActive BOOLEAN DEFAULT true,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE INDEX idx_testCode (testCode),
        INDEX idx_category (category),
        INDEX idx_isActive (isActive)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ diagnostic_tests table created');

    // Create symptom_keywords table
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS symptom_keywords (
        id CHAR(36) PRIMARY KEY,
        keyword VARCHAR(255) NOT NULL,
        normalizedKeyword VARCHAR(255) NOT NULL,
        testId CHAR(36) NOT NULL,
        relevanceWeight FLOAT DEFAULT 0.8,
        createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (testId) REFERENCES diagnostic_tests(id) ON DELETE CASCADE,
        UNIQUE INDEX idx_normalized_keyword_test (normalizedKeyword, testId),
        INDEX idx_keyword (keyword)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('✅ symptom_keywords table created');

  } finally {
    await connection.end();
  }
}

export async function seedDiagnosticData() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: 'sooriya_diagnostic',
  });

  try {
    // Disable foreign key checks temporarily
    await connection.execute('SET FOREIGN_KEY_CHECKS=0');
    
    // Clear existing data (ignore errors if tables don't exist)
    try {
      await connection.execute('DELETE FROM diagnostic_bookings');
      await connection.execute('DELETE FROM chat_messages');
      await connection.execute('DELETE FROM chat_sessions');
      await connection.execute('DELETE FROM symptom_keywords');
      await connection.execute('DELETE FROM diagnostic_tests');
    } catch (err: any) {
      // Tables don't exist yet, which is fine for new database
      if (!err.message.includes("doesn't exist")) {
        throw err;
      }
    }
    
    // Re-enable foreign key checks
    await connection.execute('SET FOREIGN_KEY_CHECKS=1');

    // Check if data already exists
    const [existingTests] = await connection.execute(
      'SELECT COUNT(*) as count FROM diagnostic_tests'
    );
    const testCount = (existingTests as any)[0]?.count || 0;
    
    if (testCount > 0) {
      console.log(`✅ Database already seeded with ${testCount} tests. Skipping seed.`);
      return;
    }

    // Insert diagnostic tests
    for (const test of DIAGNOSTIC_TESTS) {
      const testId = uuidv4();
      await connection.execute(
        `INSERT INTO diagnostic_tests 
         (id, testCode, testName, category, sampleType, priceInr, fastingRequired, timeToResultHours, isActive)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, true)`,
        [
          testId,
          test.testCode,
          test.testName,
          test.category,
          test.sampleType,
          test.priceInr,
          test.fastingRequired ? 1 : 0,
          test.timeToResultHours,
        ]
      );

      // Store testId for symptom keywords
      (test as any).testId = testId;
    }
    console.log(`✅ Inserted ${DIAGNOSTIC_TESTS.length} diagnostic tests`);

    // Insert symptom keywords
    for (const [keyword, testCode] of SYMPTOM_KEYWORDS) {
      const test = DIAGNOSTIC_TESTS.find(t => t.testCode.toLowerCase() === testCode.toLowerCase());
      if (test && (test as any).testId) {
        const keywordId = uuidv4();
        await connection.execute(
          `INSERT INTO symptom_keywords 
           (id, keyword, normalizedKeyword, testId, relevanceWeight)
           VALUES (?, ?, ?, ?, ?)`,
          [
            keywordId,
            keyword,
            keyword.toLowerCase().trim(),
            (test as any).testId,
            0.8,
          ]
        );
      }
    }
    console.log(`✅ Inserted ${SYMPTOM_KEYWORDS.length} symptom keywords`);

  } finally {
    await connection.end();
  }
}
