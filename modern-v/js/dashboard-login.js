const loginForm = document.querySelector('#dashboard-login-form');
const loginStatus = document.querySelector('#dashboard-login-status');
const passwordInput = document.querySelector('#dashboard-password');
const passwordVisibilityToggle = document.querySelector('.password-visibility-toggle');
const API_ROOT = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:8000/api`
    : '/api';

passwordVisibilityToggle?.addEventListener('click', () => {
    const isVisible = passwordInput.type === 'text';
    passwordInput.type = isVisible ? 'password' : 'text';
    passwordVisibilityToggle.setAttribute('aria-pressed', String(!isVisible));
    passwordVisibilityToggle.setAttribute('aria-label', isVisible ? 'Show password' : 'Hide password');
});

let loginCooldownUntil = 0;
let loginCooldownTimer;

function formatWaitTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (!minutes) return `${seconds} second${seconds === 1 ? '' : 's'}`;
    if (!seconds) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
    return `${minutes} minute${minutes === 1 ? '' : 's'} ${seconds} second${seconds === 1 ? '' : 's'}`;
}

function startLoginCooldown(seconds, submitButton) {
    loginCooldownUntil = Date.now() + seconds * 1000;
    window.clearInterval(loginCooldownTimer);
    const updateCountdown = () => {
        const remaining = Math.max(0, Math.ceil((loginCooldownUntil - Date.now()) / 1000));
        if (!remaining) {
            window.clearInterval(loginCooldownTimer);
            submitButton.disabled = false;
            loginStatus.textContent = 'You can try signing in now.';
            return;
        }
        submitButton.disabled = true;
        loginStatus.textContent = `Too many login attempts. Try again in ${formatWaitTime(remaining)}.`;
    };
    updateCountdown();
    loginCooldownTimer = window.setInterval(updateCountdown, 1000);
}

for (const key of ['modernVillaDashboardAccessToken', 'modernVillaDashboardRefreshToken', 'modernVillaDashboardTokenExpiry']) sessionStorage.removeItem(key);
fetch(`${API_ROOT}/dashboard/session`, { credentials: 'include' })
    .then((response) => { if (response.ok) window.location.replace('dashboard.html'); })
    .catch(() => {});

if (loginForm && loginStatus) {
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitButton = loginForm.querySelector('[type="submit"]');
        const data = new FormData(loginForm);
        submitButton.disabled = true;
        loginStatus.textContent = 'Checking your account…';

        try {
            const response = await fetch(`${API_ROOT}/dashboard/login`, {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: data.get('email'), password: data.get('password') })
            });
            const result = await response.json().catch(() => ({}));
            if (response.status === 429) {
                const retryAfter = Number(response.headers.get('Retry-After'));
                if (Number.isFinite(retryAfter) && retryAfter > 0) {
                    startLoginCooldown(retryAfter, submitButton);
                    return;
                }
            }
            if (!response.ok) throw new Error(result.detail || 'Sign-in failed. Check your email and password.');

            window.location.replace('dashboard.html');
        } catch (error) {
            loginStatus.textContent = error instanceof TypeError
                ? 'Could not reach the server. Make sure the backend is running, then try again.'
                : error.message;
        } finally {
            if (Date.now() >= loginCooldownUntil) submitButton.disabled = false;
        }
    });
}
