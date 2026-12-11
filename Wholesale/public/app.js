'use strict';
const $ = id => document.getElementById(id);
const addForm = $('profile');
const editForm = $('edit-profile');
const dialog = $('edit-dialog');
let activeToken = '';
let editId = null;
let savingEdit = false;
let loadVersion = 0;

async function request(path = '', method = 'GET', data, token = activeToken) {
  if (!token) throw new Error('Paste a test token and click Load manufacturers first.');
  const headers = { Authorization: `Bearer ${token}` };
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api/manufacturers${path}`, {
    method, headers, cache: 'no-store',
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  const result = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${result.error}`);
  return { status: res.status, result };
}
function message(text) { $('status').textContent = text; }
function clearAdd() { HTMLFormElement.prototype.reset.call(addForm); }
function startEdit(item) {
  if (dialog.open) return;
  editId = item.id;
  for (const field of editForm.querySelectorAll('input')) {
    field.value = item[field.name] ?? '';
  }
  $('edit-title').textContent = `Edit manufacturer #${item.id}`;
  $('edit-status').textContent = '';
  dialog.showModal();
}
function closeEdit() {
  if (savingEdit) return;
  dialog.close();
  editId = null;
}
async function load(announce = true) {
  const version = ++loadVersion;
  const { result } = await request(`?includeInactive=${$('inactive').checked}`);
  if (version !== loadVersion) return;
  const rows = $('rows');
  rows.replaceChildren();
  for (const item of result) {
    const row = rows.insertRow();
    for (const value of [item.name, item.contact_name, item.email, item.payment_terms, item.active ? 'Active' : 'Inactive']) {
      row.insertCell().textContent = value || '—';
    }
    const actions = row.insertCell();
    const edit = document.createElement('button');
    edit.type = 'button'; edit.textContent = 'Edit'; edit.className = 'secondary';
    edit.addEventListener('click', () => startEdit(item));
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.textContent = item.active ? 'Deactivate' : 'Reactivate'; toggle.className = 'secondary';
    toggle.addEventListener('click', async () => {
      toggle.disabled = true;
      try {
        const { status } = await request(`/${item.id}`, item.active ? 'DELETE' : 'PATCH', item.active ? undefined : { active: true });
        await refreshAfterWrite(`HTTP ${status}: Profile ${item.active ? 'deactivated' : 'reactivated'}.`);
      } catch (error) { message(error.message); }
      finally { toggle.disabled = false; }
    });
    actions.append(edit, toggle);
  }
  if (announce) message(`HTTP 200: ${result.length} manufacturer profile(s) loaded.`);
}
async function refreshAfterWrite(success) {
  try { await load(false); message(success); }
  catch (error) { message(`${success} List refresh failed: ${error.message}`); }
}
async function safeLoad() {
  try { await load(); }
  catch (error) { $('rows').replaceChildren(); message(error.message); }
}
$('connect').addEventListener('click', async () => {
  activeToken = $('token').value.trim();
  $('rows').replaceChildren();
  await safeLoad();
});
$('inactive').addEventListener('change', safeLoad);
$('clear-form').addEventListener('click', clearAdd);
$('cancel-edit').addEventListener('click', closeEdit);
dialog.addEventListener('cancel', event => { event.preventDefault(); closeEdit(); });
addForm.addEventListener('submit', async event => {
  event.preventDefault();
  const button = addForm.querySelector('button[type="submit"]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const { status } = await request('', 'POST', Object.fromEntries(new FormData(addForm)));
    clearAdd();
    await refreshAfterWrite(`HTTP ${status}: Manufacturer profile saved.`);
  } catch (error) { message(error.message); }
  finally { button.disabled = false; }
});
editForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (savingEdit || editId === null) return;
  savingEdit = true;
  $('save-edit').disabled = true;
  $('cancel-edit').disabled = true;
  $('edit-status').textContent = 'Saving changes…';
  try {
    const { status } = await request(`/${editId}`, 'PATCH', Object.fromEntries(new FormData(editForm)));
    savingEdit = false;
    closeEdit();
    await refreshAfterWrite(`HTTP ${status}: Manufacturer profile updated.`);
  } catch (error) { $('edit-status').textContent = error.message; }
  finally {
    savingEdit = false;
    $('save-edit').disabled = false;
    $('cancel-edit').disabled = false;
  }
});
