const dashboardApiRoot = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:8000/api`
    : '/api';
const dashboardAuthApi = `${dashboardApiRoot}/dashboard`;
let dashboardExpiryTimer;
let dashboardExpiresAt = 0;

function csrfToken() {
    return document.cookie.split('; ').find((entry) => entry.startsWith('mv_csrf='))?.split('=').slice(1).join('=') || '';
}

function clearLegacyDashboardTokens() {
    for (const key of ['modernVillaDashboardAccessToken', 'modernVillaDashboardRefreshToken', 'modernVillaDashboardTokenExpiry']) {
        sessionStorage.removeItem(key);
    }
}

async function signOutDashboard() {
    window.clearTimeout(dashboardExpiryTimer);
    await fetch(`${dashboardAuthApi}/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': csrfToken() }
    }).catch(() => {});
    window.dispatchEvent(new Event('dashboard-signed-out'));
    window.location.replace('dashboard-login.html');
}

window.signOutDashboard = signOutDashboard;

async function refreshDashboardSession() {
    try {
        const response = await fetch(`${dashboardAuthApi}/refresh`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'X-CSRF-Token': csrfToken() }
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.detail || 'Could not refresh your session');
        dashboardExpiresAt = Date.now() + Number(result.expires_in) * 1000;
        window.clearTimeout(dashboardExpiryTimer);
        dashboardExpiryTimer = window.setTimeout(refreshDashboardSession, Math.max(0, dashboardExpiresAt - Date.now() - 60_000));
        return true;
    } catch (error) {
        if (error instanceof TypeError && Date.now() < dashboardExpiresAt) {
            dashboardExpiryTimer = window.setTimeout(refreshDashboardSession, Math.min(10_000, dashboardExpiresAt - Date.now()));
            return false;
        }
        signOutDashboard();
        return false;
    }
}

async function initializeDashboardSession() {
    clearLegacyDashboardTokens();
    try {
        let response = await fetch(`${dashboardAuthApi}/session`, { credentials: 'include' });
        if (response.status === 401) {
            if (!await refreshDashboardSession()) return;
            response = await fetch(`${dashboardAuthApi}/session`, { credentials: 'include' });
        } else if (response.ok) {
            if (!await refreshDashboardSession()) return;
        }
        if (!response.ok) throw new Error('Your session has ended. Sign in again.');
        const dashboardMain = document.querySelector('#dashboard-main');
        if (dashboardMain) dashboardMain.hidden = false;
        window.dispatchEvent(new Event('dashboard-session-ready'));
    } catch {
        signOutDashboard();
    }
}

document.querySelector('#dashboard-back-button')?.addEventListener('click', signOutDashboard);
initializeDashboardSession();
