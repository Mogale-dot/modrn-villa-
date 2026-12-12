const resetRequestForm = document.querySelector('#dashboard-reset-request-form');
const resetUpdateForm = document.querySelector('#dashboard-reset-update-form');
const resetStatus = document.querySelector('#dashboard-reset-status');
const resetTitle = document.querySelector('#dashboard-reset-title');
const resetIntro = document.querySelector('#dashboard-reset-intro');
const resetApiRoot = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:8000/api`
    : '/api';
const resetApi = `${resetApiRoot}/dashboard`;

function readRecoverySession() {
    const params = new URLSearchParams(window.location.hash.slice(1));
    if (params.get('type') !== 'recovery') return null;
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    return accessToken && refreshToken ? { accessToken, refreshToken } : null;
}

const recoverySession = readRecoverySession();
if (recoverySession) {
    resetRequestForm.hidden = true;
    resetUpdateForm.hidden = false;
    resetTitle.textContent = 'Choose a new password.';
    resetIntro.textContent = 'Choose a new password for your owner account.';
    // Keep recovery credentials in memory only and remove them from the address bar.
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
} else if (window.location.hash) {
    resetStatus.textContent = 'That reset link is invalid or expired. Request a new one.';
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
}

resetRequestForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = resetRequestForm.querySelector('[type="submit"]');
    button.disabled = true;
    resetStatus.textContent = 'Sending reset instructions…';
    try {
        const response = await fetch(`${resetApi}/password-reset`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: new FormData(resetRequestForm).get('email') })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.detail || 'Could not request a password reset.');
        resetStatus.textContent = result.message;
        resetRequestForm.reset();
    } catch (error) {
        resetStatus.textContent = error instanceof TypeError
            ? 'Could not reach the server. Make sure the backend is running, then try again.'
            : error.message;
    } finally {
        button.disabled = false;
    }
});

resetUpdateForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = resetUpdateForm.querySelector('[type="submit"]');
    const data = new FormData(resetUpdateForm);
    const password = data.get('password');
    if (password !== data.get('confirm_password')) {
        resetStatus.textContent = 'The passwords do not match.';
        return;
    }

    button.disabled = true;
    resetStatus.textContent = 'Updating your password…';
    try {
        const response = await fetch(`${resetApi}/password-update`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                access_token: recoverySession.accessToken,
                refresh_token: recoverySession.refreshToken,
                password
            })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.detail || 'Could not update your password.');
        recoverySession.accessToken = '';
        recoverySession.refreshToken = '';
        resetUpdateForm.hidden = true;
        resetStatus.textContent = result.message;
        window.setTimeout(() => window.location.replace('dashboard-login.html'), 1800);
    } catch (error) {
        resetStatus.textContent = error instanceof TypeError
            ? 'Could not reach the server. Make sure the backend is running, then try again.'
            : error.message;
    } finally {
        button.disabled = false;
    }
});
