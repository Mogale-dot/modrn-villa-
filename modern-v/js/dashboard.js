const API_ROOT = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? `${window.location.protocol}//${window.location.hostname}:8000/api`
    : '/api';
function csrfToken() {
    return document.cookie.split('; ').find((entry) => entry.startsWith('mv_csrf='))?.split('=').slice(1).join('=') || '';
}
const pageSize = 100;
let currentTotal = 0;
let searchTimer;

const enquiryBody = document.querySelector('#dashboard-enquiries-body');
const dataStatus = document.querySelector('#dashboard-data-status');
const searchInput = document.querySelector('#enquiry-search');
const statusFilter = document.querySelector('#enquiry-status-filter');
const typeFilter = document.querySelector('#enquiry-type-filter');
const pageStatus = document.querySelector('#dashboard-page-status');
const enquiryDialog = document.querySelector('#enquiry-dialog');
const enquiryForm = document.querySelector('#enquiry-form');
const enquiryFormStatus = document.querySelector('#enquiry-form-status');
const enquiryDialogTitle = document.querySelector('#enquiry-dialog-title');

async function dashboardFetch(path, options = {}) {
    const method = options.method || 'GET';
    const response = await fetch(`${API_ROOT}${path}`, {
        ...options,
        credentials: 'include',
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...(!['GET', 'HEAD', 'OPTIONS'].includes(method) ? { 'X-CSRF-Token': csrfToken() } : {}),
            ...options.headers
        }
    });
    const result = response.status === 204 ? null : await response.json().catch(() => ({}));
    if (response.status === 401) {
        window.signOutDashboard?.();
        throw new Error(result?.detail || 'Your session has ended. Sign in again.');
    }
    if (!response.ok) throw new Error(result?.detail || 'The request could not be completed.');
    return result;
}

function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = String(value ?? 0);
}

function addCell(row, content, className = '') {
    const cell = document.createElement('td');
    if (className) cell.className = className;
    if (content instanceof Node) cell.append(content);
    else cell.textContent = content || '—';
    row.append(cell);
    return cell;
}

function displayDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function makeActionButton(label, className, callback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = label;
    button.addEventListener('click', callback);
    return button;
}

function renderEnquiries(items) {
    enquiryBody.replaceChildren();
    for (const enquiry of items) {
        const row = document.createElement('tr');
        const customer = document.createElement('span');
        const customerName = document.createElement('strong');
        customerName.textContent = enquiry.customer_name || '—';
        const customerEmail = document.createElement('small');
        customerEmail.textContent = enquiry.email || '';
        customer.append(customerName, customerEmail);
        addCell(row, customer);
        const phoneCell = addCell(row, enquiry.phone || '—');
        if (enquiry.phone) {
            const phoneLink = document.createElement('a');
            phoneLink.href = `tel:${enquiry.phone.replace(/[^+\d]/g, '')}`;
            phoneLink.textContent = enquiry.phone;
            phoneCell.replaceChildren(phoneLink);
        }
        addCell(row, enquiry.type === 'quote' ? 'Quote' : 'Contact');
        addCell(row, enquiry.project_type);
        addCell(row, displayDate(enquiry.created_at));

        const statusBadge = document.createElement('span');
        statusBadge.className = `dashboard-status status-${enquiry.status || 'new'}`;
        statusBadge.textContent = enquiry.status || 'new';
        addCell(row, statusBadge);

        const actions = document.createElement('div');
        actions.className = 'dashboard-row-actions';
        actions.append(
            makeActionButton('Edit', 'dashboard-row-button', () => openEditDialog(enquiry)),
            makeActionButton('Delete', 'dashboard-row-button dashboard-delete-button', () => deleteEnquiry(enquiry))
        );
        addCell(row, actions);
        enquiryBody.append(row);
    }
}

async function loadEnquiries() {
    dataStatus.textContent = 'Loading enquiries…';
    enquiryBody.replaceChildren();
    const params = new URLSearchParams({ page: '1', page_size: String(pageSize) });
    const q = searchInput.value.trim();
    if (q) params.set('q', q);
    if (statusFilter.value) params.set('status', statusFilter.value);
    if (typeFilter.value) params.set('type', typeFilter.value);

    try {
        const result = await dashboardFetch(`/enquiries?${params}`);
        currentTotal = result.total;
        const items = [...result.items];
        while (items.length < currentTotal) {
            params.set('page', String(Math.floor(items.length / pageSize) + 1));
            const nextResult = await dashboardFetch(`/enquiries?${params}`);
            if (!nextResult.items.length) break;
            items.push(...nextResult.items);
        }
        renderEnquiries(items);
        setText('stat-total', result.stats.total);
        setText('stat-new', result.stats.new);
        setText('stat-quotes', result.stats.quotes);
        setText('stat-3d', result.stats.interested_in_3d);

        pageStatus.textContent = `Showing ${items.length} ${items.length === 1 ? 'enquiry' : 'enquiries'}`;
        dataStatus.textContent = result.items.length ? '' : 'No enquiries match these filters.';
    } catch (error) {
        dataStatus.textContent = error.message;
    }
}

function openCreateDialog() {
    enquiryForm.reset();
    enquiryForm.elements.id.value = '';
    enquiryForm.elements.type.value = 'contact';
    enquiryForm.elements.status.value = 'new';
    enquiryDialogTitle.textContent = 'New enquiry';
    enquiryFormStatus.textContent = '';
    document.querySelector('#enquiry-save-button').textContent = 'Create enquiry';
    enquiryDialog.showModal();
}

async function openEditDialog(enquiry) {
    try {
        // The list response contains only table columns; fetch private details when needed for editing.
        const details = await dashboardFetch(`/enquiries/${encodeURIComponent(enquiry.id)}`);
        enquiryForm.reset();
        enquiryForm.elements.id.value = details.id;
        for (const field of enquiryForm.elements) {
            if (field.name && Object.hasOwn(details, field.name)) {
                field.value = details[field.name] ?? '';
            }
        }
        enquiryDialogTitle.textContent = 'View / edit enquiry';
        enquiryFormStatus.textContent = '';
        document.querySelector('#enquiry-save-button').textContent = 'Save changes';
        enquiryDialog.showModal();
    } catch (error) {
        dataStatus.textContent = error.message;
    }
}

async function saveEnquiry(event) {
    event.preventDefault();
    if (!enquiryForm.reportValidity()) return;

    const submitButton = document.querySelector('#enquiry-save-button');
    const formData = new FormData(enquiryForm);
    const id = formData.get('id');
    const payload = Object.fromEntries(formData.entries());
    delete payload.id;
    for (const key of ['phone', 'preferred_contact', 'project_type', 'message', 'street_address', 'city', 'budget', 'visualise_3d', 'other_project_details', 'internal_notes']) {
        if (payload[key] === '') payload[key] = null;
    }

    submitButton.disabled = true;
    enquiryFormStatus.textContent = 'Saving enquiry…';
    try {
        await dashboardFetch(id ? `/enquiries/${encodeURIComponent(id)}` : '/enquiries', {
            method: id ? 'PATCH' : 'POST',
            body: JSON.stringify(payload)
        });
        enquiryDialog.close();
        await loadEnquiries();
    } catch (error) {
        enquiryFormStatus.textContent = error.message;
    } finally {
        submitButton.disabled = false;
    }
}

async function deleteEnquiry(enquiry) {
    if (!window.confirm(`Delete the enquiry from ${enquiry.customer_name}? This cannot be undone.`)) return;
    dataStatus.textContent = 'Deleting enquiry…';
    try {
        await dashboardFetch(`/enquiries/${encodeURIComponent(enquiry.id)}`, { method: 'DELETE' });
        await loadEnquiries();
    } catch (error) {
        dataStatus.textContent = error.message;
    }
}

window.addEventListener('dashboard-signed-out', () => {
    enquiryBody.replaceChildren();
    dataStatus.textContent = 'Sign in to load enquiries.';
    pageStatus.textContent = 'All enquiries';
    for (const id of ['stat-total', 'stat-new', 'stat-quotes', 'stat-3d']) setText(id, '—');
});

document.querySelector('#dashboard-add-button').addEventListener('click', openCreateDialog);
document.querySelector('#dashboard-refresh-button').addEventListener('click', loadEnquiries);
searchInput.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(loadEnquiries, 250);
});
statusFilter.addEventListener('change', loadEnquiries);
typeFilter.addEventListener('change', loadEnquiries);
enquiryForm.addEventListener('submit', saveEnquiry);
document.querySelector('#enquiry-cancel-button').addEventListener('click', () => enquiryDialog.close());
document.querySelector('#enquiry-dialog-close').addEventListener('click', () => enquiryDialog.close());

window.addEventListener('dashboard-session-ready', loadEnquiries);
