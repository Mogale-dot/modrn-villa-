const quoteForm = document.querySelector('#quote-form');
const projectType = document.querySelector('#project-type');
const otherProjectField = document.querySelector('#other-project-field');
const otherProjectInput = document.querySelector('#other-project');
const phoneInput = document.querySelector('#phone');
const quoteStatus = document.querySelector('#quote-form-status');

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
