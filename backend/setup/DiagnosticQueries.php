<?php

/**
 * Sample queries for the diagnostic chatbot database
 */

class DiagnosticQueries {
    private $conn;

    public function __construct($dbConnection) {
        $this->conn = $dbConnection;
    }

    // ===== USER QUERIES =====
    
    /**
     * Get user profile with chat sessions count
     */
    public function getUserProfile($userId) {
        $sql = "SELECT u.*, COUNT(cs.id) as totalSessions
                FROM users u
                LEFT JOIN chat_sessions cs ON u.id = cs.userId
                WHERE u.id = :userId
                GROUP BY u.id";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['userId' => $userId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * Get all active users
     */
    public function getActiveUsers() {
        $sql = "SELECT id, email, firstName, lastName, createdAt
                FROM users
                WHERE isActive = true AND emailVerified = true
                ORDER BY createdAt DESC";
        
        $stmt = $this->conn->query($sql);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Create new user
     */
    public function createUser($userData) {
        $sql = "INSERT INTO users (id, email, passwordHash, firstName, lastName, phone, city, state)
                VALUES (:id, :email, :passwordHash, :firstName, :lastName, :phone, :city, :state)";
        
        $stmt = $this->conn->prepare($sql);
        return $stmt->execute($userData);
    }


    // ===== CHAT SESSION QUERIES =====
    
    /**
     * Get user's chat history
     */
    public function getUserChatHistory($userId) {
        $sql = "SELECT id, sessionStart, totalMessages, totalTestsRecommended, testsBooked
                FROM chat_sessions
                WHERE userId = :userId
                ORDER BY sessionStart DESC";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['userId' => $userId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get session details with all messages
     */
    public function getSessionDetails($sessionId) {
        $sql = "SELECT cs.*, cm.id as messageId, cm.role, cm.content, cm.createdAt, cm.tokensUsed
                FROM chat_sessions cs
                LEFT JOIN chat_messages cm ON cs.id = cm.sessionId
                WHERE cs.id = :sessionId
                ORDER BY cm.createdAt ASC";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['sessionId' => $sessionId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Create new chat session
     */
    public function createChatSession($userId) {
        $sessionId = uniqid('session_', true);
        $sql = "INSERT INTO chat_sessions (id, userId, chiefComplaint)
                VALUES (:id, :userId, :chiefComplaint)";
        
        $stmt = $this->conn->prepare($sql);
        return $stmt->execute(['id' => $sessionId, 'userId' => $userId, 'chiefComplaint' => null]);
    }


    // ===== DIAGNOSTIC TEST QUERIES =====
    
    /**
     * Get top trending tests by booking count
     */
    public function getTopTests($limit = 10) {
        $sql = "SELECT id, testCode, testName, category, priceInr, bookingCount, averageRating
                FROM diagnostic_tests
                WHERE isActive = true
                ORDER BY bookingCount DESC
                LIMIT :limit";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get tests by category
     */
    public function getTestsByCategory($category) {
        $sql = "SELECT * FROM diagnostic_tests
                WHERE category = :category
                AND isActive = true
                ORDER BY averageRating DESC";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['category' => $category]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Search tests by keyword
     */
    public function searchTestsByKeyword($keyword) {
        $sql = "SELECT DISTINCT dt.*
                FROM diagnostic_tests dt
                LEFT JOIN symptom_keywords sk ON dt.id = sk.testId
                WHERE LOWER(dt.testName) LIKE :keyword
                OR LOWER(sk.keyword) LIKE :keyword
                AND dt.isActive = true
                ORDER BY dt.bookingCount DESC";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['keyword' => '%' . strtolower($keyword) . '%']);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get symptom keyword matches for AI
     */
    public function getSymptomMatches($symptom) {
        $sql = "SELECT sk.keyword, sk.normalizedKeyword, dt.id as testId, dt.testName, dt.priceInr, sk.relevanceWeight
                FROM symptom_keywords sk
                JOIN diagnostic_tests dt ON sk.testId = dt.id
                WHERE LOWER(sk.normalizedKeyword) LIKE :symptom
                OR LOWER(sk.keyword) LIKE :symptom
                ORDER BY sk.relevanceWeight DESC
                LIMIT 10";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['symptom' => '%' . strtolower($symptom) . '%']);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }


    // ===== BOOKING QUERIES =====
    
    /**
     * Get pending bookings
     */
    public function getPendingBookings() {
        $sql = "SELECT db.*, dt.testName, u.email, u.firstName, u.lastName
                FROM diagnostic_bookings db
                JOIN diagnostic_tests dt ON db.testId = dt.id
                JOIN chat_sessions cs ON db.sessionId = cs.id
                JOIN users u ON cs.userId = u.id
                WHERE db.status = 'pending'
                ORDER BY db.createdAt DESC";
        
        $stmt = $this->conn->query($sql);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get user's booking history
     */
    public function getUserBookings($userId) {
        $sql = "SELECT db.id, db.sessionId, dt.testName, db.quantity, db.priceInr, db.finalPrice, db.status, db.appointmentDate
                FROM diagnostic_bookings db
                JOIN diagnostic_tests dt ON db.testId = dt.id
                WHERE db.userId = :userId
                ORDER BY db.createdAt DESC";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->execute(['userId' => $userId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Create booking
     */
    public function createBooking($bookingData) {
        $sql = "INSERT INTO diagnostic_bookings 
                (id, sessionId, userId, testId, quantity, priceInr, discountInr, finalPrice)
                VALUES (:id, :sessionId, :userId, :testId, :quantity, :priceInr, :discountInr, :finalPrice)";
        
        $stmt = $this->conn->prepare($sql);
        return $stmt->execute($bookingData);
    }

    /**
     * Revenue report
     */
    public function getRevenueReport($days = 30) {
        $sql = "SELECT 
                    DATE(createdAt) as bookingDate,
                    COUNT(*) as totalBookings,
                    SUM(finalPrice) as totalRevenue,
                    AVG(finalPrice) as avgBookingValue
                FROM diagnostic_bookings
                WHERE paymentStatus = 'completed'
                AND createdAt >= DATE_SUB(NOW(), INTERVAL :days DAY)
                GROUP BY DATE(createdAt)
                ORDER BY bookingDate DESC";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->bindValue(':days', $days, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }


    // ===== ANALYTICS =====
    
    /**
     * Get most recommended tests
     */
    public function getMostRecommendedTests($limit = 15) {
        $sql = "SELECT 
                    dt.testName,
                    COUNT(db.id) as recommendationCount,
                    SUM(CASE WHEN db.status = 'completed' THEN 1 ELSE 0 END) as completedBookings,
                    ROUND(SUM(CASE WHEN db.status = 'completed' THEN 1 ELSE 0 END) * 100.0 / COUNT(db.id), 2) as conversionRate
                FROM diagnostic_bookings db
                JOIN diagnostic_tests dt ON db.testId = dt.id
                GROUP BY dt.testName
                ORDER BY recommendationCount DESC
                LIMIT :limit";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get API usage analytics
     */
    public function getApiUsageAnalytics($date = null) {
        $dateFilter = $date ? " AND DATE(createdAt) = :date" : " AND DATE(createdAt) = CURDATE()";
        
        $sql = "SELECT 
                    endpoint,
                    COUNT(*) as requestCount,
                    AVG(responseTimeMs) as avgResponseTime,
                    SUM(tokensUsed) as totalTokens,
                    SUM(llmApiCostUsd) as totalCost
                FROM api_usage_metrics
                WHERE 1=1" . $dateFilter . "
                GROUP BY endpoint
                ORDER BY requestCount DESC";
        
        $stmt = $this->conn->prepare($sql);
        if ($date) {
            $stmt->execute(['date' => $date]);
        } else {
            $stmt->execute();
        }
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get user engagement metrics
     */
    public function getUserEngagementMetrics() {
        $sql = "SELECT 
                    u.id,
                    u.email,
                    u.firstName,
                    COUNT(DISTINCT cs.id) as sessionCount,
                    COALESCE(SUM(cs.totalMessages), 0) as totalMessages,
                    COUNT(DISTINCT db.id) as testsBooked,
                    COALESCE(SUM(db.finalPrice), 0) as totalSpent,
                    MAX(cs.sessionStart) as lastActive
                FROM users u
                LEFT JOIN chat_sessions cs ON u.id = cs.userId
                LEFT JOIN diagnostic_bookings db ON cs.id = db.sessionId
                WHERE u.isActive = true
                GROUP BY u.id
                HAVING sessionCount > 0
                ORDER BY totalSpent DESC";
        
        $stmt = $this->conn->query($sql);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get symptom analysis
     */
    public function getSymptomAnalysis() {
        $sql = "SELECT 
                    sk.symptomCategory,
                    sk.keyword,
                    COUNT(DISTINCT db.userId) as patientCount,
                    COUNT(db.id) as bookingCount,
                    ROUND(AVG(dt.averageRating), 2) as avgTestRating
                FROM symptom_keywords sk
                JOIN diagnostic_tests dt ON sk.testId = dt.id
                LEFT JOIN diagnostic_bookings db ON dt.id = db.testId
                GROUP BY sk.symptomCategory, sk.keyword
                ORDER BY patientCount DESC
                LIMIT 50";
        
        $stmt = $this->conn->query($sql);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }


    // ===== TRAINING DATA & COMPLIANCE =====
    
    /**
     * Get AI training data consent summary
     */
    public function getTrainingDataSummary() {
        $sql = "SELECT 
                    COUNT(*) as totalRecords,
                    SUM(CASE WHEN userConsentForTraining = true THEN 1 ELSE 0 END) as consentGiven,
                    SUM(CASE WHEN compliantForFineTuning = true THEN 1 ELSE 0 END) as compliantForTraining,
                    ROUND(SUM(CASE WHEN compliantForFineTuning = true THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 2) as complianceRate
                FROM ai_training_data";
        
        $stmt = $this->conn->query($sql);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * Get audit log for user
     */
    public function getUserAuditLog($userId, $limit = 50) {
        $sql = "SELECT id, tableName, action, changedBy, changedAt, ipAddress
                FROM audit_log
                WHERE changedBy = :userId
                ORDER BY changedAt DESC
                LIMIT :limit";
        
        $stmt = $this->conn->prepare($sql);
        $stmt->bindValue(':userId', $userId);
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->execute();
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}

?>
