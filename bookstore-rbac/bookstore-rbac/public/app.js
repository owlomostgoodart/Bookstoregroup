const $ = id => document.getElementById(id);
const roles = ['Admin', 'Manager', 'Staff', 'Customer'];
let currentUser = null;

function status(message, error = false) {
    $('status').textContent = message;
    $('status').classList.toggle('error', error);
}
async function api(url, method = 'GET', body) {
    const options = { method, credentials: 'same-origin' };
    if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
    }
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) {
        const error = new Error(data.error || 'Request failed.');
        error.status = response.status;
        throw error;
    }
    return data;
}
function showGuest() {
    currentUser = null;
    $('guest').hidden = false;
    $('dashboard').hidden = true;
    $('users').replaceChildren();
    $('audit').replaceChildren();
    $('permissions').replaceChildren();
}
async function showDashboard() {
    currentUser = await api('/api/me');
    $('guest').hidden = true;
    $('dashboard').hidden = false;
    $('welcome').textContent = `Welcome, ${currentUser.name}`;
    $('role').textContent = `Role: ${currentUser.role_name}`;
    const permissions = currentUser.permissions;
    $('permissions').replaceChildren();
    $('audit').replaceChildren();
    for (const permission of permissions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = permission.replaceAll('_', ' ');
        button.addEventListener('click', async () => {
            try { status((await api(`/api/access/${permission}`)).message); }
            catch (error) { if (error.status === 401) showGuest(); status(error.message, true); }
        });
        $('permissions').append(button);
    }
    $('admin-panel').hidden = !permissions.includes('manage_users');
    $('audit-panel').hidden = !permissions.includes('review_audit_logs');
    if (!$('admin-panel').hidden) await loadUsers();
}
function cell(row, value) {
    const td = row.insertCell();
    td.textContent = value ?? '—';
    return td;
}
async function loadUsers() {
    const users = await api('/api/admin/users');
    $('users').replaceChildren();
    for (const user of users) {
        const row = $('users').insertRow();
        cell(row, user.name); cell(row, user.email);
        const select = document.createElement('select');
        select.setAttribute('aria-label', `Role for ${user.name}`);
        for (const role of roles) {
            const option = document.createElement('option');
            option.value = role; option.textContent = role;
            select.append(option);
        }
        select.value = user.role_name;
        row.insertCell().append(select);
        const button = document.createElement('button');
        button.type = 'button'; button.textContent = 'Save role';
        button.disabled = select.disabled = user.user_id === currentUser.user_id;
        button.addEventListener('click', async () => {
            try {
                status((await api(`/api/admin/users/${user.user_id}/role`, 'PATCH', { role: select.value })).message);
                await loadUsers();
            } catch (error) { status(error.message, true); }
        });
        row.insertCell().append(button);
    }
}
$('register-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
        const data = Object.fromEntries(new FormData(form));
        status((await api('/api/register', 'POST', data)).message);
        form.reset();
        $('login-email').value = data.email;
    } catch (error) { status(error.message, true); }
    finally { button.disabled = false; }
});
$('login-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
        const data = Object.fromEntries(new FormData(form));
        await api('/api/login', 'POST', data);
        form.reset();
        await showDashboard();
        status('Login successful.');
    } catch (error) { status(error.message, true); }
    finally { button.disabled = false; }
});
$('logout').addEventListener('click', async () => {
    try { await api('/api/logout', 'POST'); showGuest(); status('Logged out.'); }
    catch (error) { if (error.status === 401) showGuest(); status(error.message, true); }
});
$('load-audit').addEventListener('click', async () => {
    try {
        const entries = await api('/api/admin/audit');
        $('audit').replaceChildren();
        for (const entry of entries) {
            const row = $('audit').insertRow();
            cell(row, entry.created_at); cell(row, entry.event);
            cell(row, entry.actor_id); cell(row, entry.target_id);
        }
    } catch (error) { status(error.message, true); }
});
showDashboard().catch(error => { showGuest(); if (error.status !== 401) status(error.message, true); });
