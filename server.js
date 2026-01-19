const express = require('express');
const http = require('http');
const path = require('path');
const socketIo = require('socket.io');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const dbPromise = require('./database');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// 1. Middleware
app.use(express.json());
const sessionMiddleware = session({
    store: new SQLiteStore({ db: 'sessions.db', dir: './' }),
    secret: 'a_very_secret_key_for_crash_game',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
});
app.use(sessionMiddleware);
io.use((socket, next) => sessionMiddleware(socket.request, {}, next));

// 2. API роуты
const authRouter = require('./routes/auth');
app.use('/api/auth', authRouter);

// 3. Статические файлы
app.use(express.static(path.join(__dirname, 'public')));

// 4. Защита игровых страниц
const authMiddleware = (req, res, next) => {
    if (req.session.user) {
        next();
    } else {
        res.redirect('/auth.html');
    }
};
app.get('/', authMiddleware, (req, res) => { res.sendFile(path.join(__dirname, 'public', 'index.html')); });
app.get('/index.html', authMiddleware, (req, res) => { res.sendFile(path.join(__dirname, 'public', 'index.html')); });

// --- Игровая логика ---
const GAME_STATES = { BETTING: 'betting', RUNNING: 'running', CRASHED: 'crashed' };
const BETTING_DURATION = 7000;
const CRASHED_DURATION = 5000;

let gameState = { phase: GAME_STATES.BETTING, duration: BETTING_DURATION, crashPoint: 0, multiplier: 1.00 };
let players = {};
let gameHistory = [];

async function cashOutPlayer(socketId) {
    const player = players[socketId];
    if (!player || !player.bet || player.cashOutAt) return;
    
    player.cashOutAt = gameState.multiplier;
    const winAmount = player.bet * player.cashOutAt;
    player.balance += winAmount;
    player.winAmount = winAmount;

    try {
        const db = await dbPromise;
        await db.run('UPDATE users SET balance = ? WHERE id = ?', player.balance, player.id);
        io.to(socketId).emit('updateBalance', player.balance);
        io.emit('playerUpdate', players);
    } catch (error) { console.error("DB Error on Cashout:", error); }
}

function getCrashPoint() { const r = Math.random(); const crash = 1 / (1 - r); return Math.max(1, crash); }
function getHistoryColor(point) { if (point >= 10) return 'gold'; if (point >= 2) return 'green'; return 'red'; }
function startGameLoop() { switch (gameState.phase) { case GAME_STATES.BETTING: gameState.crashPoint = getCrashPoint(); gameState.multiplier = 1.00; io.emit('gameState', { phase: GAME_STATES.BETTING, duration: BETTING_DURATION }); setTimeout(() => { gameState.phase = GAME_STATES.RUNNING; startGameLoop(); }, BETTING_DURATION); break; case GAME_STATES.RUNNING: io.emit('gameState', { phase: GAME_STATES.RUNNING }); const gameTickInterval = setInterval(() => { gameState.multiplier += 0.01 + (gameState.multiplier * 0.015); Object.values(players).forEach(player => { if (player.bet && player.autoCashout > 0 && !player.cashOutAt && gameState.multiplier >= player.autoCashout) { cashOutPlayer(player.socketId); } }); if (gameState.multiplier >= gameState.crashPoint) { clearInterval(gameTickInterval); gameState.phase = GAME_STATES.CRASHED; startGameLoop(); } else { io.emit('gameTick', { multiplier: gameState.multiplier }); } }, 100); break; case GAME_STATES.CRASHED: gameHistory.unshift({ point: gameState.crashPoint, color: getHistoryColor(gameState.crashPoint) }); if (gameHistory.length > 20) gameHistory.pop(); io.emit('gameState', { phase: GAME_STATES.CRASHED, crashPoint: gameState.crashPoint }); io.emit('gameCrashed', { history: gameHistory }); Object.values(players).forEach(p => { p.bet = null; p.cashOutAt = null; p.winAmount = null; p.autoCashout = null; }); io.emit('playerUpdate', players); setTimeout(() => { gameState.phase = GAME_STATES.BETTING; startGameLoop(); }, CRASHED_DURATION); break; } }

io.on('connection', async (socket) => {
    const session = socket.request.session;
    if (!session || !session.user) { return socket.disconnect(true); }
    
    try {
        const db = await dbPromise;
        const userFromDb = await db.get('SELECT * FROM users WHERE id = ?', session.user.id);
        if (!userFromDb) { return socket.disconnect(true); }

        console.log('User connected:', userFromDb.name);

        players[socket.id] = {
            id: userFromDb.id, socketId: socket.id, name: userFromDb.name,
            balance: userFromDb.balance, email: userFromDb.email, phone: userFromDb.phone,
            bet: null, cashOutAt: null, winAmount: null, autoCashout: null
        };

        socket.emit('init', { user: players[socket.id], players, history: gameHistory, gameState });
        socket.broadcast.emit('playerUpdate', players);

        socket.on('placeBet', async ({ betAmount, autoCashout }) => {
            const player = players[socket.id];
            if (gameState.phase !== GAME_STATES.BETTING || !player || player.bet) return;
            const bet = parseFloat(betAmount);
            if (isNaN(bet) || bet <= 0 || bet > player.balance) return;
            player.balance -= bet; player.bet = bet; player.autoCashout = parseFloat(autoCashout) || 0;
            await db.run('UPDATE users SET balance = ? WHERE id = ?', player.balance, player.id);
            io.to(socket.id).emit('updateBalance', player.balance);
            io.emit('playerUpdate', players);
        });

        socket.on('cashOut', () => { if (gameState.phase === GAME_STATES.RUNNING) { cashOutPlayer(socket.id); } });
        
        socket.on('changeNickname', async (newName) => {
            const player = players[socket.id];
            if (player && newName && newName.trim().length > 0) {
                const finalName = newName.trim().slice(0, 15);
                player.name = finalName;
                await db.run('UPDATE users SET name = ? WHERE id = ?', finalName, player.id);
                io.emit('playerUpdate', players); 
            }
        });

        socket.on('disconnect', () => {
            console.log('User disconnected:', socket.id);
            delete players[socket.id];
            io.emit('playerUpdate', players);
        });

    } catch (error) { socket.disconnect(true); }
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    startGameLoop();
});