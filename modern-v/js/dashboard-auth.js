const dashboardLoginForm = document.querySelector('#dashboard-login-form');
const dashboardLoginStatus = document.querySelector('#dashboard-login-status');
const dashboardLoginPanel = document.querySelector('#dashboard-login');
const dashboardPreview = document.querySelector('#dashboard-preview');
const dashboardBackButton = document.querySelector('#dashboard-back-button');
const dashboardSessionKey = 'modernVillaDashboardAccessToken';
let dashboardExpiryTimer;

// Require a fresh sign-in each time the dashboard page is opened.
sessionStorage.removeItem(dashboardSessionKey);

function signOutDashboard() {
    window.clearTimeout(dashboardExpiryTimer);
    sessionStorage.removeItem(dashboardSessionKey);
    if (dashboardPreview && dashboardLoginPanel) {
        dashboardPreview.hidden = true;
        dashboardLoginPanel.hidden = false;
        dashboardLoginForm?.reset();
        dashboardLoginStatus.textContent = 'You have been signed out.';
        dashboardLoginForm?.querySelector('input')?.focus();
    }
    window.dispatchEvent(new Event('dashboard-signed-out'));
}

window.signOutDashboard = signOutDashboard;

if (dashboardLoginForm && dashboardLoginStatus && dashboardLoginPanel && dashboardPreview) {
    dashboardLoginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitButton = dashboardLoginForm.querySelector('[type="submit"]');
        const formData = new FormData(dashboardLoginForm);
        submitButton.disabled = true;
        dashboardLoginStatus.textContent = 'Checking your account…';

        try {
            const response = await fetch('http://127.0.0.1:8000/api/dashboard/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: formData.get('email'),
                    password: formData.get('password')
                })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(result.detail || 'Sign-in failed. Check your email and password.');
            }

            sessionStorage.setItem(dashboardSessionKey, result.access_token);
            window.clearTimeout(dashboardExpiryTimer);
            dashboardLoginPanel.hidden = true;
            dashboardPreview.hidden = false;
            dashboardLoginStatus.textContent = '';
            dashboardPreview.querySelector('h1')?.focus();
            window.dispatchEvent(new Event('dashboard-authenticated'));

            dashboardExpiryTimer = window.setTimeout(signOutDashboard, Math.max(1, result.expires_in) * 1000);
        } catch (error) {
            dashboardLoginStatus.textContent = error instanceof TypeError
                ? 'Could not reach the server. Make sure the backend is running, then try again.'
                : error.message;
        } finally {
            submitButton.disabled = false;
        }
    });
}

dashboardBackButton?.addEventListener('click', signOutDashboard);
