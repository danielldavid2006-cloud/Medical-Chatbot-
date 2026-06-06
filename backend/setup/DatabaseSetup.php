<?php

/**
 * Database initialization script for Soriya Diagnostic Chatbot
 * Creates all required tables and relationships
 */

class DatabaseSetup {
    private $host = 'localhost';
    private $db_name = 'soriya_diagnostics';
    private $db_user = 'root';
    private $db_pass = ''; // Default XAMPP password is empty
    private $conn;

    public function __construct($host = 'localhost', $db_user = 'root', $db_pass = '') {
        $this->host = $host;
        $this->db_user = $db_user;
        $this->db_pass = $db_pass;
    }

    /**
     * Connect to MySQL server (without selecting database)
     */
    public function connectServer() {
        try {
            $this->conn = new PDO(
                'mysql:host=' . $this->host,
                $this->db_user,
                $this->db_pass
            );
            $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            return true;
        } catch (PDOException $e) {
            echo "Connection Error: " . $e->getMessage();
            return false;
        }
    }

    /**
     * Create database
     */
    public function createDatabase() {
        try {
            $sql = "CREATE DATABASE IF NOT EXISTS `" . $this->db_name . "` 
                    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci";
            $this->conn->exec($sql);
            echo "✅ Database created/exists: " . $this->db_name . "\n";
            return true;
        } catch (PDOException $e) {
            echo "❌ Error creating database: " . $e->getMessage() . "\n";
            return false;
        }
    }

    /**
     * Connect to the created database
     */
    public function connectDatabase() {
        try {
            $this->conn = new PDO(
                'mysql:host=' . $this->host . ';dbname=' . $this->db_name,
                $this->db_user,
                $this->db_pass
            );
            $this->conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            return true;
        } catch (PDOException $e) {
            echo "Connection Error: " . $e->getMessage();
            return false;
        }
    }

    /**
     * Create all tables
     */
    public function createTables() {
        $tables = $this->getTableDefinitions();
        
        foreach ($tables as $tableName => $sql) {
            try {
                $this->conn->exec($sql);
                echo "✅ Table created/exists: " . $tableName . "\n";
            } catch (PDOException $e) {
                echo "❌ Error creating table " . $tableName . ": " . $e->getMessage() . "\n";
            }
        }
    }

    /**
     * Get table definitions
     */
    private function getTableDefinitions() {
        return [
            'users' => "
                CREATE TABLE IF NOT EXISTS users (
                    id CHAR(36) PRIMARY KEY,
                    email VARCHAR(255) UNIQUE NOT NULL,
                    passwordHash VARCHAR(255) NOT NULL,
                    firstName VARCHAR(100) NOT NULL,
                    lastName VARCHAR(100) NOT NULL,
                    dateOfBirth DATE,
                    phone VARCHAR(20),
                    address TEXT,
                    city VARCHAR(100),
                    state VARCHAR(100),
                    zipCode VARCHAR(10),
                    existingConditionsEncrypted LONGBLOB,
                    medicationsEncrypted LONGBLOB,
                    allergiesEncrypted LONGBLOB,
                    isActive BOOLEAN DEFAULT true,
                    emailVerified BOOLEAN DEFAULT false,
                    deletedAt TIMESTAMP NULL,
                    consentMedicalAnalysis BOOLEAN DEFAULT false,
                    languagePreference VARCHAR(10) DEFAULT 'en',
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_email (email),
                    INDEX idx_isActive (isActive)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'diagnostic_tests' => "
                CREATE TABLE IF NOT EXISTS diagnostic_tests (
                    id CHAR(36) PRIMARY KEY,
                    testCode VARCHAR(50) UNIQUE NOT NULL,
                    testName VARCHAR(255) NOT NULL,
                    category VARCHAR(100) NOT NULL,
                    description LONGTEXT,
                    sampleType VARCHAR(100),
                    priceInr DECIMAL(10, 2) NOT NULL,
                    fastingRequired BOOLEAN DEFAULT false,
                    timeToResultHours INT,
                    relatedConditions JSON,
                    tags JSON,
                    bookingCount INT DEFAULT 0,
                    averageRating FLOAT DEFAULT 0,
                    isActive BOOLEAN DEFAULT true,
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_testCode (testCode),
                    INDEX idx_category (category),
                    INDEX idx_isActive (isActive)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'symptom_keywords' => "
                CREATE TABLE IF NOT EXISTS symptom_keywords (
                    id CHAR(36) PRIMARY KEY,
                    keyword VARCHAR(255) NOT NULL,
                    normalizedKeyword VARCHAR(255) NOT NULL,
                    symptomCategory VARCHAR(100),
                    severityLevel ENUM('mild', 'moderate', 'severe') DEFAULT 'mild',
                    testId CHAR(36) NOT NULL,
                    relevanceWeight FLOAT DEFAULT 0.5,
                    mentionFrequency INT DEFAULT 0,
                    coOccurrenceKeywords JSON,
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (testId) REFERENCES diagnostic_tests(id) ON DELETE CASCADE,
                    UNIQUE INDEX idx_normalized_keyword_test (normalizedKeyword, testId),
                    INDEX idx_symptom_category (symptomCategory)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'chat_sessions' => "
                CREATE TABLE IF NOT EXISTS chat_sessions (
                    id CHAR(36) PRIMARY KEY,
                    userId CHAR(36) NOT NULL,
                    sessionStart TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    sessionEnd TIMESTAMP NULL,
                    totalMessages INT DEFAULT 0,
                    totalTestsRecommended INT DEFAULT 0,
                    testsBooked INT DEFAULT 0,
                    chiefComplaint TEXT,
                    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
                    INDEX idx_userId (userId),
                    INDEX idx_sessionStart (sessionStart)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'chat_messages' => "
                CREATE TABLE IF NOT EXISTS chat_messages (
                    id CHAR(36) PRIMARY KEY,
                    sessionId CHAR(36) NOT NULL,
                    role ENUM('user', 'assistant') NOT NULL,
                    content LONGTEXT NOT NULL,
                    modelUsed VARCHAR(100),
                    tokensUsed INT DEFAULT 0,
                    temperature FLOAT DEFAULT 0.7,
                    userSatisfaction INT,
                    wasHelpful BOOLEAN DEFAULT false,
                    errorDetails JSON,
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (sessionId) REFERENCES chat_sessions(id) ON DELETE CASCADE,
                    INDEX idx_sessionId (sessionId),
                    INDEX idx_role (role)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'diagnostic_bookings' => "
                CREATE TABLE IF NOT EXISTS diagnostic_bookings (
                    id CHAR(36) PRIMARY KEY,
                    sessionId CHAR(36) NOT NULL,
                    userId CHAR(36) NOT NULL,
                    testId CHAR(36) NOT NULL,
                    quantity INT DEFAULT 1,
                    priceInr DECIMAL(10, 2),
                    discountInr DECIMAL(10, 2) DEFAULT 0,
                    finalPrice DECIMAL(10, 2),
                    appointmentDate TIMESTAMP NULL,
                    status ENUM('pending', 'confirmed', 'completed', 'cancelled') DEFAULT 'pending',
                    resultReportUrl VARCHAR(500),
                    paymentMethod VARCHAR(100) DEFAULT 'credit_card',
                    paymentStatus ENUM('pending', 'completed', 'failed') DEFAULT 'pending',
                    userFeedbackRating INT,
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    FOREIGN KEY (sessionId) REFERENCES chat_sessions(id) ON DELETE CASCADE,
                    FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
                    FOREIGN KEY (testId) REFERENCES diagnostic_tests(id),
                    INDEX idx_userId (userId),
                    INDEX idx_status (status),
                    INDEX idx_paymentStatus (paymentStatus)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'audit_log' => "
                CREATE TABLE IF NOT EXISTS audit_log (
                    id CHAR(36) PRIMARY KEY,
                    tableName VARCHAR(100) NOT NULL,
                    recordId CHAR(36) NOT NULL,
                    action ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
                    oldValues JSON,
                    newValues JSON,
                    changedBy CHAR(36) NOT NULL,
                    changedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    ipAddress VARCHAR(45),
                    INDEX idx_table_record (tableName, recordId),
                    INDEX idx_action (action),
                    INDEX idx_changed_at (changedAt)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'api_usage_metrics' => "
                CREATE TABLE IF NOT EXISTS api_usage_metrics (
                    id CHAR(36) PRIMARY KEY,
                    userId CHAR(36),
                    apiKeyId VARCHAR(100),
                    endpoint VARCHAR(255) NOT NULL,
                    method VARCHAR(10) NOT NULL,
                    statusCode INT NOT NULL,
                    responseTimeMs INT,
                    tokensUsed INT DEFAULT 0,
                    llmApiCostUsd DECIMAL(10, 6) DEFAULT 0,
                    wasValidRequest BOOLEAN DEFAULT true,
                    wasRateLimited BOOLEAN DEFAULT false,
                    errorMessage TEXT,
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_user_id (userId),
                    INDEX idx_endpoint (endpoint),
                    INDEX idx_created_at (createdAt)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            ",

            'ai_training_data' => "
                CREATE TABLE IF NOT EXISTS ai_training_data (
                    id CHAR(36) PRIMARY KEY,
                    sessionId CHAR(36) NOT NULL,
                    userMessage LONGTEXT,
                    assistantResponse LONGTEXT,
                    labelAccuracy ENUM('accurate', 'partially_accurate', 'inaccurate') DEFAULT 'accurate',
                    labelRelevance FLOAT DEFAULT 0.5,
                    userConsentForTraining BOOLEAN DEFAULT false,
                    compliantForFineTuning BOOLEAN GENERATED ALWAYS AS (userConsentForTraining AND (labelAccuracy IN ('accurate', 'partially_accurate'))) STORED,
                    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (sessionId) REFERENCES chat_sessions(id) ON DELETE CASCADE,
                    INDEX idx_sessionId (sessionId),
                    INDEX idx_compliant (compliantForFineTuning)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            "
        ];
    }

    /**
     * Initialize complete database setup
     */
    public function initialize() {
        echo "\n=== Starting Database Setup ===\n";
        
        if (!$this->connectServer()) {
            return false;
        }
        
        if (!$this->createDatabase()) {
            return false;
        }
        
        if (!$this->connectDatabase()) {
            return false;
        }
        
        $this->createTables();
        
        echo "\n✅ Database setup completed!\n";
        return true;
    }

    /**
     * Get database connection
     */
    public function getConnection() {
        return $this->conn;
    }

    /**
     * Close connection
     */
    public function closeConnection() {
        $this->conn = null;
    }
}

// Execute setup if run directly
if (php_sapi_name() === 'cli') {
    $setup = new DatabaseSetup();
    $setup->initialize();
}

?>
