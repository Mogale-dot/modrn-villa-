// Quote request form behavior for ../qoute.html (loaded by that page as js/forms.js).
const quoteForm = document.querySelector('#quote-form');
const projectType = document.querySelector('#project-type');
const otherProjectField = document.querySelector('#other-project-field');
const otherProjectInput = document.querySelector('#other-project');
const phoneInput = document.querySelector('#phone');
const quoteStatus = document.querySelector('#quote-form-status');
const contactForm = document.querySelector('#contact-form');
const contactStatus = document.querySelector('#contact-form-status');

if (projectType && otherProjectField && otherProjectInput) {
    const updateOtherProject = () => {
        const isOther = projectType.value === 'Other';
        otherProjectField.hidden = !isOther;
        otherProjectInput.required = isOther;
        if (!isOther) otherProjectInput.value = '';
    };

    projectType.addEventListener('change', updateOtherProject);
    updateOtherProject();
}

if (phoneInput) {
    phoneInput.addEventListener('input', () => {
        const digitCount = phoneInput.value.replace(/\D/g, '').length;
        phoneInput.setCustomValidity(digitCount > 0 && digitCount < 7 ? 'Please enter at least 7 digits for your cell number.' : '');
    });
}

if (quoteForm && quoteStatus) {
    quoteForm.addEventListener('submit', (event) => {
        event.preventDefault();
        quoteStatus.textContent = 'Your details are complete, but this form is not connected to a submission service yet.';
    });
}

if (contactForm && contactStatus) {
    contactForm.addEventListener('submit', (event) => {
        event.preventDefault();
        contactStatus.textContent = 'Thanks for reaching out. This demo form is not connected to an email service yet; please contact us by WhatsApp or phone.';
    });
}

// Prototype only: real sign-in must be wired to Supabase Auth before using real records.
const dashboardLoginForm = document.querySelector('#dashboard-login-form');
const dashboardLoginStatus = document.querySelector('#dashboard-login-status');
const dashboardLoginPanel = document.querySelector('#dashboard-login');
const dashboardPreview = document.querySelector('#dashboard-preview');
const dashboardPreviewButton = document.querySelector('#dashboard-preview-button');
const dashboardBackButton = document.querySelector('#dashboard-back-button');

if (dashboardLoginForm && dashboardLoginStatus) {
    dashboardLoginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        dashboardLoginStatus.textContent = 'Supabase sign-in is not configured yet. The dashboard remains locked.';
    });
}

if (dashboardPreviewButton && dashboardLoginPanel && dashboardPreview) {
    dashboardPreviewButton.addEventListener('click', () => {
        dashboardLoginPanel.hidden = true;
        dashboardPreview.hidden = false;
        dashboardPreview.querySelector('h1')?.focus();
    });
}

if (dashboardBackButton && dashboardLoginPanel && dashboardPreview) {
    dashboardBackButton.addEventListener('click', () => {
        dashboardPreview.hidden = true;
        dashboardLoginPanel.hidden = false;
        dashboardPreviewButton?.focus();
    });
}
