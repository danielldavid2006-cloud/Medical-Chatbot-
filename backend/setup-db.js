import mysql from 'mysql2/promise';

async function setupDatabase() {
  try {
    const connection = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: '',
    });

    console.log('Creating medical_test_db database...');
    await connection.execute('CREATE DATABASE IF NOT EXISTS medical_test_db');
    console.log('✅ Database created successfully');
    
    await connection.end();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
}

setupDatabase();
