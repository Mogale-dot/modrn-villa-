const API_ROOT = 'http://127.0.0.1:8000/api';
const DASHBOARD_TOKEN_KEY = 'modernVillaDashboardAccessToken';
const pageSize = 20;
let currentPage = 1;
let currentTotal = 0;
let searchTimer;

const enquiryBody = document.querySelector('#dashboard-enquiries-body');
const dataStatus = document.querySelector('#dashboard-data-status');
const searchInput = document.querySelector('#enquiry-search');
const statusFilter = document.querySelector('#enquiry-status-filter');
const typeFilter = document.querySelector('#enquiry-type-filter');
const pageStatus = document.querySelector('#dashboard-page-status');
const previousPageButton = document.querySelector('#dashboard-prev-page');
const nextPageButton = document.querySelector('#dashboard-next-page');
const enquiryDialog = document.querySelector('#enquiry-dialog');
const enquiryForm = document.querySelector('#enquiry-form');
const enquiryFormStatus = document.querySelector('#enquiry-form-status');
const enquiryDialogTitle = document.querySelector('#enquiry-dialog-title');

async function dashboardFetch(path, options = {}) {
    const token = sessionStorage.getItem(DASHBOARD_TOKEN_KEY);
    if (!token) throw new Error('Your session has ended. Sign in again.');

    const response = await fetch(`${API_ROOT}${path}`, {
        ...options,
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            Authorization: `Bearer ${token}`,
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
    const params = new URLSearchParams({ page: String(currentPage), page_size: String(pageSize) });
    const q = searchInput.value.trim();
    if (q) params.set('q', q);
    if (statusFilter.value) params.set('status', statusFilter.value);
    if (typeFilter.value) params.set('type', typeFilter.value);

    try {
        const result = await dashboardFetch(`/enquiries?${params}`);
        currentTotal = result.total;
        renderEnquiries(result.items);
        setText('stat-total', result.stats.total);
        setText('stat-new', result.stats.new);
        setText('stat-quotes', result.stats.quotes);
        setText('stat-3d', result.stats.interested_in_3d);

        const first = currentTotal ? (currentPage - 1) * pageSize + 1 : 0;
        const last = Math.min(currentPage * pageSize, currentTotal);
        pageStatus.textContent = `Showing ${first}–${last} of ${currentTotal}`;
        previousPageButton.disabled = currentPage <= 1;
        nextPageButton.disabled = last >= currentTotal;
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

function openEditDialog(enquiry) {
    enquiryForm.reset();
    enquiryForm.elements.id.value = enquiry.id;
    for (const field of enquiryForm.elements) {
        if (field.name && Object.hasOwn(enquiry, field.name)) {
            field.value = enquiry[field.name] ?? '';
        }
    }
    enquiryDialogTitle.textContent = 'View / edit enquiry';
    enquiryFormStatus.textContent = '';
    document.querySelector('#enquiry-save-button').textContent = 'Save changes';
    enquiryDialog.showModal();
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
        if (currentPage > 1 && (currentPage - 1) * pageSize >= currentTotal - 1) currentPage -= 1;
        await loadEnquiries();
    } catch (error) {
        dataStatus.textContent = error.message;
    }
}

window.addEventListener('dashboard-authenticated', () => {
    currentPage = 1;
    loadEnquiries();
});

window.addEventListener('dashboard-signed-out', () => {
    enquiryBody.replaceChildren();
    dataStatus.textContent = 'Sign in to load enquiries.';
    pageStatus.textContent = 'Page 1';
    previousPageButton.disabled = true;
    nextPageButton.disabled = true;
    for (const id of ['stat-total', 'stat-new', 'stat-quotes', 'stat-3d']) setText(id, '—');
});

document.querySelector('#dashboard-add-button').addEventListener('click', openCreateDialog);
document.querySelector('#dashboard-refresh-button').addEventListener('click', loadEnquiries);
document.querySelector('#dashboard-prev-page').addEventListener('click', () => {
    if (currentPage > 1) { currentPage -= 1; loadEnquiries(); }
});
document.querySelector('#dashboard-next-page').addEventListener('click', () => {
    if (currentPage * pageSize < currentTotal) { currentPage += 1; loadEnquiries(); }
});
searchInput.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => { currentPage = 1; loadEnquiries(); }, 250);
});
statusFilter.addEventListener('change', () => { currentPage = 1; loadEnquiries(); });
typeFilter.addEventListener('change', () => { currentPage = 1; loadEnquiries(); });
enquiryForm.addEventListener('submit', saveEnquiry);
document.querySelector('#enquiry-cancel-button').addEventListener('click', () => enquiryDialog.close());
document.querySelector('#enquiry-dialog-close').addEventListener('click', () => enquiryDialog.close());
