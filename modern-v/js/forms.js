// Quote request form behavior for ../qoute.html (loaded by that page as js/forms.js).
const quoteForm = document.querySelector('#quote-form');
const projectType = document.querySelector('#project-type');
const otherProjectField = document.querySelector('#other-project-field');
const otherProjectInput = document.querySelector('#other-project');
const phoneInput = document.querySelector('#phone');
const quoteStatus = document.querySelector('#quote-form-status');
const contactForm = document.querySelector('#contact-form');
const contactStatus = document.querySelector('#contact-form-status');
const API_ROOT = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:8000/api`
    : '/api';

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
    quoteForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitButton = quoteForm.querySelector('[type="submit"]');
        const data = Object.fromEntries(new FormData(quoteForm).entries());
        data.other_project = data.other_project?.trim() || null;
        submitButton.disabled = true;
        quoteStatus.textContent = 'Sending your quote request…';

        try {
            const response = await fetch(`${API_ROOT}/quote`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            if (!response.ok) throw new Error('The quote request could not be saved. Please check your details and try again.');
            quoteForm.reset();
            if (projectType && otherProjectField && otherProjectInput) {
                otherProjectField.hidden = true;
                otherProjectInput.required = false;
            }
            quoteStatus.textContent = 'Thank you. Your quote request has been sent and our team will be in touch.';
        } catch (error) {
            quoteStatus.textContent = error instanceof TypeError
                ? 'Could not reach the server. Please make sure the backend is running and try again.'
                : error.message;
        } finally {
            submitButton.disabled = false;
        }
    });
}

if (contactForm && contactStatus) {
    contactForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const submitButton = contactForm.querySelector('[type="submit"]');
        const data = Object.fromEntries(new FormData(contactForm).entries());
        submitButton.disabled = true;
        contactStatus.textContent = 'Sending your enquiry…';

        try {
            const response = await fetch(`${API_ROOT}/contact`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            if (!response.ok) throw new Error('Your enquiry could not be saved. Please check your details and try again.');
            contactForm.reset();
            contactStatus.textContent = 'Thanks for reaching out. Our team will be in touch.';
        } catch (error) {
            contactStatus.textContent = error instanceof TypeError
                ? 'Could not reach the server. Please make sure the backend is running and try again.'
                : error.message;
        } finally {
            submitButton.disabled = false;
        }
    });
}

