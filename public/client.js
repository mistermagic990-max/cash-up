document.addEventListener('DOMContentLoaded', () => {
    const socket = io();

    const elements = {
        balance: document.getElementById('balance-display'),
        multiplier: document.getElementById('multiplier-display'),
        gameInfo: document.getElementById('game-info'),
        historyBar: document.getElementById('history-bar'),
        betAmount: document.getElementById('bet-amount'),
        autoCashout: document.getElementById('auto-cashout'),
        betButton: document.getElementById('bet-button'),
        playersList: document.getElementById('players-list'),
        playersCount: document.getElementById('players-count'),
        rocket: document.getElementById('rocket'),
        betModifiers: document.getElementById('bet-modifiers'),
        // ИЗМЕНЕНИЕ: Находим оба блока кнопок
        quickBetPlus: document.getElementById('quick-bet-plus'),
        quickBetMinus: document.getElementById('quick-bet-minus'),
        toastContainer: document.getElementById('toast-container'),
        snowCanvas: document.getElementById('snow-canvas'),
        starsCanvas: document.getElementById('stars-canvas'),
        navCrash: document.getElementById('nav-crash'),
        navProfile: document.getElementById('nav-profile'),
        crashView: document.getElementById('crash-view'),
        profileView: document.getElementById('profile-view'),
        profileNickname: document.getElementById('profile-nickname'),
        profileEmail: document.getElementById('profile-email'),
        profilePhone: document.getElementById('profile-phone'),
        logoutButton: document.getElementById('logout-button')
    };
    
    const sounds = { background: new Audio('/sounds/background.mp3'), click: new Audio('/sounds/click.mp3'), win: new Audio('/sounds/win.mp3'), crash: new Audio('/sounds/crash.mp3') };
    sounds.background.loop = true; sounds.background.volume = 0.3;
    let isAudioUnlocked = false;

    let myId;
    let localPlayers = {};
    let localGameState = {};
    let countdownInterval;
    const snowCtx = elements.snowCanvas.getContext('2d');
    const starsCtx = elements.starsCanvas.getContext('2d');
    let snowflakes = [], stars = [], angle = 0;
    let shownMilestones = [];
    const multiplierMilestones = [1.5, 2, 3, 5, 7, 10, 15, 25, 50, 100, 200, 500, 1000];

    function unlockAudio() { if (isAudioUnlocked) return; for (const key in sounds) { const sound = sounds[key]; sound.play().then(() => { sound.pause(); sound.currentTime = 0; }).catch(e => {}); } isAudioUnlocked = true; sounds.background.play().catch(e => console.error("Фоновая музыка не может быть запущена:", e)); }
    function playSound(sound) { if (!isAudioUnlocked) return; sound.currentTime = 0; sound.play().catch(e => {}); }
    function showView(viewName) {
        elements.crashView.classList.add('view-hidden');
        elements.profileView.classList.add('view-hidden');
        elements.navCrash.classList.remove('active');
        elements.navProfile.classList.remove('active');
        if (viewName === 'crash') {
            elements.crashView.classList.remove('view-hidden');
            elements.navCrash.classList.add('active');
        } else if (viewName === 'profile') {
            elements.profileView.classList.remove('view-hidden');
            elements.navProfile.classList.add('active');
        }
    }
    function animateFlight(multiplier) { const progress = Math.min(1, Math.log10(multiplier) / Math.log10(50)); elements.rocket.style.left = `${2 + progress * 80}%`; elements.rocket.style.bottom = `${5 + progress * 70}%`; elements.rocket.style.transform = `rotate(${30 - progress * 1}deg)`; }
    function resetAnimation() { elements.rocket.style.opacity = '1'; elements.rocket.style.left = '2%'; elements.rocket.style.bottom = '5%'; elements.rocket.style.transform = 'rotate(30deg)'; }
    function setupEffects() { elements.snowCanvas.width = window.innerWidth; elements.snowCanvas.height = window.innerHeight; snowflakes = []; for (let i = 0; i < Math.floor(window.innerWidth / 6); i++) { snowflakes.push({ x: Math.random() * elements.snowCanvas.width, y: Math.random() * elements.snowCanvas.height, r: Math.random() * 2 + 1, d: Math.random() }); } const gameWindow = elements.starsCanvas.parentElement; elements.starsCanvas.width = gameWindow.offsetWidth; elements.starsCanvas.height = gameWindow.offsetHeight; stars = []; for (let i = 0; i < 300; i++) { stars.push({ x: Math.random() * elements.starsCanvas.width, y: Math.random() * elements.starsCanvas.height, radius: Math.random() * 1.2, opacity: Math.random(), fade: Math.random() > 0.5 ? 'in' : 'out', speed: Math.random() * 0.05 }); } }
    function animateEffects() { snowCtx.clearRect(0, 0, elements.snowCanvas.width, elements.snowCanvas.height); starsCtx.clearRect(0, 0, elements.starsCanvas.width, elements.starsCanvas.height); snowCtx.fillStyle = "rgba(255, 255, 255, 0.7)"; snowCtx.beginPath(); angle += 0.01; snowflakes.forEach(f => { f.y += Math.pow(f.d, 2) + 1; f.x += Math.sin(angle) * 2; if (f.y > elements.snowCanvas.height) { f.x = Math.random() * elements.snowCanvas.width; f.y = -10; } snowCtx.moveTo(f.x, f.y); snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2); }); snowCtx.fill(); stars.forEach(star => { starsCtx.beginPath(); starsCtx.arc(star.x, star.y, star.radius, 0, Math.PI * 2); starsCtx.fillStyle = `rgba(255, 255, 255, ${star.opacity})`; starsCtx.fill(); if (star.fade === 'in') { star.opacity += star.speed; if (star.opacity >= 1) { star.opacity = 1; star.fade = 'out'; } } else { star.opacity -= star.speed; if (star.opacity <= 0) { star.opacity = 0; star.fade = 'in'; } } }); requestAnimationFrame(animateEffects); }
    function createMultiplierPopup(milestone) { const popup = document.createElement('div'); popup.className = 'path-multiplier'; popup.textContent = `${milestone}x`; elements.rocket.parentElement.appendChild(popup); setTimeout(() => { popup.remove(); }, 1800); }
    function updateGameState(state) { localGameState = state; clearInterval(countdownInterval); elements.multiplier.classList.remove('crashed'); switch (state.phase) { case 'betting': shownMilestones = []; elements.rocket.style.opacity = '1'; elements.multiplier.textContent = '1.00x'; resetAnimation(); const endTime = Date.now() + state.duration; countdownInterval = setInterval(() => { const timeLeft = Math.max(0, endTime - Date.now()); elements.gameInfo.textContent = `Начало через ${(timeLeft / 1000).toFixed(1)}с`; }, 100); break; case 'running': elements.gameInfo.textContent = 'Взлетаем!'; break; case 'crashed': playSound(sounds.crash); elements.rocket.style.opacity = '0'; elements.gameInfo.textContent = `Крушение!`; elements.multiplier.classList.add('crashed'); elements.multiplier.textContent = `${state.crashPoint.toFixed(2)}x`; const me = localPlayers[myId]; if (me && me.bet && !me.cashOutAt) { showToast(`Проигрыш: -${me.bet.toFixed(2)} ₽`, 'error'); } break; default: elements.gameInfo.textContent = 'Ожидание...'; break; } updateBetButton(state.phase); }
    function updateHistory(history, isInitialLoad = false) { elements.historyBar.innerHTML = ''; history.forEach(item => { const el = document.createElement('div'); el.className = `history-item ${item.color}`; el.textContent = `${item.point.toFixed(2)}x`; elements.historyBar.prepend(el); }); }
    function updateBetButton(phase) { const player = localPlayers[myId]; if (!player) return; if (phase === 'betting') { elements.betButton.disabled = !!player.bet; elements.betButton.textContent = player.bet ? 'Ставка сделана' : 'Сделать ставку'; elements.betButton.className = 'btn-bet'; } else if (phase === 'running') { if (player.bet && !player.cashOutAt) { elements.betButton.disabled = false; elements.betButton.className = 'btn-cashout'; elements.betButton.textContent = `Забрать ${(player.bet * (localGameState.multiplier || 1)).toFixed(2)} ₽`; } else { elements.betButton.disabled = true; elements.betButton.className = 'btn-bet'; elements.betButton.textContent = player.cashOutAt ? 'Выведено' : 'Ожидание...'; } } else { elements.betButton.disabled = false; elements.betButton.textContent = 'Сделать ставку'; elements.betButton.className = 'btn-bet'; } }
    function updatePlayersList() { let count = 0; elements.playersList.innerHTML = ''; Object.values(localPlayers).forEach(p => { if (!p.bet) return; count++; const li = document.createElement('li'); let status = `<span>${p.bet.toFixed(2)} ₽</span>`; if (p.cashOutAt) { status = `<span style="color: var(--green);">@ ${p.cashOutAt.toFixed(2)}x (+${p.winAmount.toFixed(2)} ₽)</span>`; } li.innerHTML = `<span>${p.name}</span>${status}`; elements.playersList.appendChild(li); }); elements.playersCount.textContent = count; }
    function showToast(message, type = 'success') { const toast = document.createElement('div'); toast.className = `toast ${type}`; toast.textContent = message; elements.toastContainer.appendChild(toast); setTimeout(() => { toast.remove(); }, 4000); }

    socket.on('init', (data) => {
        myId = data.user.socketId;
        localPlayers = data.players;
        elements.balance.textContent = `${data.user.balance.toFixed(2)} ₽`;
        updateHistory(data.history, true);
        updateGameState(data.gameState);
        updatePlayersList();
        elements.profileNickname.value = data.user.name;
        elements.profileEmail.value = data.user.email;
        elements.profilePhone.value = data.user.phone;
    });

    socket.on('gameState', updateGameState);
    socket.on('gameCrashed', ({ history }) => { updateHistory(history); });
    socket.on('gameTick', ({ multiplier }) => { if (localGameState.phase !== 'running') return; localGameState.multiplier = multiplier; elements.multiplier.textContent = `${multiplier.toFixed(2)}x`; animateFlight(multiplier); updateBetButton('running'); for (const milestone of multiplierMilestones) { if (multiplier >= milestone && !shownMilestones.includes(milestone)) { createMultiplierPopup(milestone); shownMilestones.push(milestone); } } });
    socket.on('playerUpdate', (players) => { const myOldState = localPlayers[myId]; localPlayers = players; const myNewState = localPlayers[myId]; if (myNewState && myNewState.cashOutAt && (!myOldState || !myOldState.cashOutAt)) { showToast(`Выигрыш: +${myNewState.winAmount.toFixed(2)} ₽`, 'success'); playSound(sounds.win); } if (myNewState) { elements.profileNickname.value = myNewState.name; } updatePlayersList(); updateBetButton(localGameState.phase); });
    socket.on('updateBalance', (balance) => { elements.balance.textContent = `${balance.toFixed(2)} ₽`; });

    document.body.addEventListener('click', unlockAudio, { once: true });
    document.body.addEventListener('touchend', unlockAudio, { once: true });
    document.body.addEventListener('click', (e) => { if (e.target.closest('button')) { playSound(sounds.click); } });
    elements.betButton.addEventListener('click', () => { if (elements.betButton.classList.contains('btn-bet')) { socket.emit('placeBet', { betAmount: elements.betAmount.value, autoCashout: elements.autoCashout.value }); } else { socket.emit('cashOut'); } });
    elements.navCrash.addEventListener('click', (e) => { e.preventDefault(); showView('crash'); });
    elements.navProfile.addEventListener('click', (e) => { e.preventDefault(); showView('profile'); });
    elements.profileNickname.addEventListener('blur', () => { const newName = elements.profileNickname.value; const myPlayer = localPlayers[myId]; if (myPlayer && myPlayer.name !== newName) { socket.emit('changeNickname', newName); showToast('Никнейм сохранен!', 'success'); } });
    elements.logoutButton.addEventListener('click', async () => { await fetch('/api/auth/logout', { method: 'POST' }); showToast('Вы вышли из аккаунта', 'success'); setTimeout(() => window.location.href = '/auth.html', 1000); });
    elements.betModifiers.addEventListener('click', (e) => { if (e.target.tagName !== 'BUTTON') return; const action = e.target.dataset.action; let currentBet = parseFloat(elements.betAmount.value) || 10; const balance = parseFloat(elements.balance.textContent); switch(action) { case 'min': currentBet = 10; break; case 'half': currentBet = Math.max(10, Math.floor(currentBet / 2)); break; case 'double': currentBet *= 2; break; case 'max': currentBet = Math.floor(balance); break; } elements.betAmount.value = Math.max(10, Math.min(currentBet, Math.floor(balance))); });
    
    // ИЗМЕНЕНИЕ: Обработчик для кнопок +/-
    function handleQuickBet(event) {
        if (event.target.tagName !== 'BUTTON') return;
        const value = parseInt(event.target.dataset.value, 10);
        const currentBet = parseInt(elements.betAmount.value, 10) || 0;
        elements.betAmount.value = Math.max(10, currentBet + value);
    }
    
    elements.quickBetPlus.addEventListener('click', handleQuickBet);
    elements.quickBetMinus.addEventListener('click', handleQuickBet);

    setupEffects();
    animateEffects();
    window.addEventListener('resize', setupEffects);
});
