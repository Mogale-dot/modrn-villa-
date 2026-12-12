const loginForm = document.querySelector('#dashboard-login-form');
const loginStatus = document.querySelector('#dashboard-login-status');
const sessionTokenKey = 'modernVillaDashboardAccessToken';
const sessionRefreshTokenKey = 'modernVillaDashboardRefreshToken';
const sessionExpiryKey = 'modernVillaDashboardTokenExpiry';
const API_ROOT = 'http://127.0.0.1:8000/api';

function hasActiveDashboardSession() {
    const token = sessionStorage.getItem(sessionTokenKey);
    const refreshToken = sessionStorage.getItem(sessionRefreshTokenKey);
    return Boolean(token && refreshToken);
}

if (hasActiveDashboardSession()) {
    window.location.replace('dashboard.html');
} else {
    sessionStorage.removeItem(sessionTokenKey);
    sessionStorage.removeItem(sessionRefreshTokenKey);
    sessionStorage.removeItem(sessionExpiryKey);
}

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
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: data.get('email'), password: data.get('password') })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.detail || 'Sign-in failed. Check your email and password.');

            sessionStorage.setItem(sessionTokenKey, result.access_token);
            sessionStorage.setItem(sessionRefreshTokenKey, result.refresh_token);
            sessionStorage.setItem(sessionExpiryKey, String(Date.now() + Number(result.expires_in) * 1000));
            window.location.replace('dashboard.html');
        } catch (error) {
            loginStatus.textContent = error instanceof TypeError
                ? 'Could not reach the server. Make sure the backend is running, then try again.'
                : error.message;
        } finally {
            submitButton.disabled = false;
        }
    });
}
