const dashboardTokenKey = 'modernVillaDashboardAccessToken';
const dashboardRefreshTokenKey = 'modernVillaDashboardRefreshToken';
const dashboardExpiryKey = 'modernVillaDashboardTokenExpiry';
const dashboardLoginUrl = 'dashboard-login.html';
const dashboardAuthApi = 'http://127.0.0.1:8000/api/dashboard';
let dashboardExpiryTimer;

function clearDashboardSession() {
    sessionStorage.removeItem(dashboardTokenKey);
    sessionStorage.removeItem(dashboardRefreshTokenKey);
    sessionStorage.removeItem(dashboardExpiryKey);
}

function signOutDashboard() {
    window.clearTimeout(dashboardExpiryTimer);
    clearDashboardSession();
    window.dispatchEvent(new Event('dashboard-signed-out'));
    window.location.replace(dashboardLoginUrl);
}

window.signOutDashboard = signOutDashboard;

function scheduleDashboardRefresh() {
    window.clearTimeout(dashboardExpiryTimer);
    const expiresAt = Number(sessionStorage.getItem(dashboardExpiryKey));
    const refreshDelay = Math.max(0, expiresAt - Date.now() - 60_000);
    dashboardExpiryTimer = window.setTimeout(refreshDashboardSession, refreshDelay);
}

async function refreshDashboardSession() {
    const refreshToken = sessionStorage.getItem(dashboardRefreshTokenKey);
    if (!refreshToken) {
        signOutDashboard();
        return;
    }

    try {
        const response = await fetch(`${dashboardAuthApi}/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: refreshToken })
        });
        const result = await response.json().catch(() => ({}));
        if (response.status === 401) {
            signOutDashboard();
            return;
        }
        if (!response.ok) throw new Error(result.detail || 'Could not refresh your session');

        // Supabase rotates refresh tokens, so save the new pair together.
        sessionStorage.setItem(dashboardTokenKey, result.access_token);
        sessionStorage.setItem(dashboardRefreshTokenKey, result.refresh_token);
        sessionStorage.setItem(dashboardExpiryKey, String(Date.now() + Number(result.expires_in) * 1000));
        scheduleDashboardRefresh();
    } catch (error) {
        const expiresAt = Number(sessionStorage.getItem(dashboardExpiryKey));
        if (Date.now() >= expiresAt) {
            signOutDashboard();
            return;
        }
        // Retry transient network/service errors while the current token remains valid.
        dashboardExpiryTimer = window.setTimeout(refreshDashboardSession, Math.min(10_000, expiresAt - Date.now()));
    }
}

const dashboardMain = document.querySelector('#dashboard-main');
const signOutButton = document.querySelector('#dashboard-back-button');

async function initializeDashboardSession() {
    const accessToken = sessionStorage.getItem(dashboardTokenKey);
    const refreshToken = sessionStorage.getItem(dashboardRefreshTokenKey);
    const expiresAt = Number(sessionStorage.getItem(dashboardExpiryKey));

    if (!refreshToken) {
        signOutDashboard();
        return;
    }

    const refreshAttempted = !accessToken || !expiresAt || expiresAt <= Date.now() + 30_000;
    if (refreshAttempted) {
        await refreshDashboardSession();
    }

    if (sessionStorage.getItem(dashboardTokenKey) && Number(sessionStorage.getItem(dashboardExpiryKey)) > Date.now()) {
        if (dashboardMain) dashboardMain.hidden = false;
        if (!refreshAttempted) scheduleDashboardRefresh();
    }
}

signOutButton?.addEventListener('click', signOutDashboard);
initializeDashboardSession();
