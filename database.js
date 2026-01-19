const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');

async function setupDatabase() {
    // Открываем (или создаем) файл базы данных
    const db = await open({
        filename: './database.db',
        driver: sqlite3.Database
    });

    // Создаем таблицу пользователей, если она не существует
    // Добавляем поля для email и телефона
    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE,
            phone TEXT UNIQUE,
            password TEXT NOT NULL,
            name TEXT NOT NULL,
            balance REAL DEFAULT 1000
        )
    `);

    console.log('Database and users table are ready.');
    return db;
}

module.exports = setupDatabase();