document.addEventListener('DOMContentLoaded', () => {
    const snowCanvas = document.getElementById('snow-canvas');
    if (snowCanvas) {
        const snowCtx = snowCanvas.getContext('2d');
        let snowflakes = [], angle = 0;
        function setupSnow() { snowCanvas.width = window.innerWidth; snowCanvas.height = window.innerHeight; snowflakes = []; for (let i = 0; i < Math.floor(window.innerWidth / 6); i++) { snowflakes.push({ x: Math.random() * snowCanvas.width, y: Math.random() * snowCanvas.height, r: Math.random() * 2 + 1, d: Math.random() }); } }
        function animateSnow() { snowCtx.clearRect(0, 0, snowCanvas.width, snowCanvas.height); snowCtx.fillStyle = "rgba(255, 255, 255, 0.7)"; snowCtx.beginPath(); angle += 0.01; snowflakes.forEach(f => { f.y += Math.pow(f.d, 2) + 1; f.x += Math.sin(angle) * 2; if (f.y > snowCanvas.height) { f.x = Math.random() * snowCanvas.width; f.y = -10; } snowCtx.moveTo(f.x, f.y); snowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2); }); snowCtx.fill(); requestAnimationFrame(animateSnow); }
        setupSnow(); animateSnow(); window.addEventListener('resize', setupSnow);
    }
    
    const loginContainer = document.getElementById('login-container');
    const registerContainer = document.getElementById('register-container');
    const showRegisterLink = document.getElementById('show-register');
    const showLoginLink = document.getElementById('show-login');

    showRegisterLink.addEventListener('click', (e) => { e.preventDefault(); loginContainer.classList.add('hidden'); registerContainer.classList.remove('hidden'); });
    showLoginLink.addEventListener('click', (e) => { e.preventDefault(); registerContainer.classList.add('hidden'); loginContainer.classList.remove('hidden'); });

    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const loginError = document.getElementById('login-error');
    const registerError = document.getElementById('register-error');

    async function handleAuth(url, body, errorElement) {
        try {
            const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
            const data = await response.json();
            if (!response.ok) { errorElement.textContent = data.message; return false; }
            return true;
        } catch (error) { errorElement.textContent = 'Ошибка сети. Попробуйте снова.'; return false; }
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = { identifier: document.getElementById('login-identifier').value, password: document.getElementById('login-password').value };
        const success = await handleAuth('/api/auth/login', body, loginError);
        if (success) { window.location.href = '/'; }
    });

    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const body = { name: document.getElementById('register-name').value, email: document.getElementById('register-email').value, phone: document.getElementById('register-phone').value, password: document.getElementById('register-password').value };
        const success = await handleAuth('/api/auth/register', body, registerError);
        if (success) {
            registerContainer.classList.add('hidden'); loginContainer.classList.remove('hidden');
            loginError.textContent = 'Регистрация успешна! Теперь вы можете войти.';
        }
    });
});