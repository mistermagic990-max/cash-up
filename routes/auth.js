const express = require('express');
const bcrypt = require('bcryptjs');
const dbPromise = require('../database');
const router = express.Router();

router.post('/register', async (req, res) => {
    try {
        const db = await dbPromise;
        const { email, password, name, phone } = req.body;
        if (!email || !password || !name || !phone) return res.status(400).json({ message: 'Все поля обязательны' });
        
        const existingUser = await db.get('SELECT * FROM users WHERE email = ? OR phone = ?', email.toLowerCase(), phone);
        if (existingUser) return res.status(400).json({ message: 'Email или телефон уже используются' });
        
        const hashedPassword = await bcrypt.hash(password, 10);
        await db.run('INSERT INTO users (email, phone, password, name) VALUES (?, ?, ?, ?)', email.toLowerCase(), phone, hashedPassword, name);
        res.status(201).json({ message: 'Регистрация успешна' });
    } catch (error) { res.status(500).json({ message: 'Ошибка сервера' }); }
});

router.post('/login', async (req, res) => {
    try {
        const db = await dbPromise;
        const { identifier, password } = req.body;
        
        const user = await db.get('SELECT * FROM users WHERE email = ? OR phone = ?', identifier.toLowerCase(), identifier);
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ message: 'Неверные данные для входа' });
        }
        
        req.session.user = { id: user.id, name: user.name, email: user.email, phone: user.phone };
        res.status(200).json({ message: 'Вход успешен' });
    } catch (error) { res.status(500).json({ message: 'Ошибка сервера' }); }
});

router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).json({ message: 'Не удалось выйти' });
        res.clearCookie('connect.sid');
        res.status(200).json({ message: 'Вы успешно вышли' });
    });
});

module.exports = router;