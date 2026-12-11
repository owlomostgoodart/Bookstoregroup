const $ = id => document.getElementById(id);
const form = $('profile');
let editing = null;
async function request(path = '', method = 'GET', data) {
  const headers = { Authorization: `Bearer ${$('token').value.trim()}` };
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api/manufacturers${path}`, { method, headers, body: data === undefined ? undefined : JSON.stringify(data) });
  const result = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${result.error}`);
  return { status: res.status, result };
}
function message(text) { $('status').textContent = text; }
function reset() { editing = null; form.reset(); $('form-title').textContent = 'Add manufacturer'; }
async function load(announce = true) {
  const { result } = await request(`?includeInactive=${$('inactive').checked}`);
  $('rows').replaceChildren();
  for (const item of result) {
    const row = document.createElement('tr');
    for (const value of [item.name, item.contact_name, item.email, item.payment_terms, item.active ? 'Active' : 'Inactive']) {
      const cell = row.insertCell(); cell.textContent = value || '—';
    }
    const actions = row.insertCell();
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit'; edit.className = 'secondary';
    edit.onclick = event => {
      event.preventDefault();
      editing = item.id;
      for (const input of form.querySelectorAll('input')) input.value = item[input.name] ?? '';
      $('form-title').textContent = `Edit manufacturer #${item.id}`;
      message(`Editing ${item.name}. Select Save profile to apply changes.`);
      form.scrollIntoView({ block: 'center' });
    };
    const toggle = document.createElement('button'); toggle.type = 'button'; toggle.textContent = item.active ? 'Deactivate' : 'Reactivate'; toggle.className = 'secondary';
    toggle.onclick = async () => {
      try { await request(`/${item.id}`, item.active ? 'DELETE' : 'PATCH', item.active ? undefined : { active: true }); await load(false); message(`HTTP 200: Profile ${item.active ? 'deactivated' : 'reactivated'}.`); }
      catch (error) { message(error.message); }
    };
    actions.append(edit, toggle); $('rows').append(row);
  }
  if (announce) message(`HTTP 200: ${result.length} manufacturer profile(s) loaded.`);
}
async function safeLoad() { try { await load(); } catch (error) { $('rows').replaceChildren(); reset(); message(error.message); } }
$('connect').onclick = safeLoad;
$('inactive').onchange = safeLoad;
$('clear-form').onclick = reset;
// Loading profiles is explicit; token input must not reset an edit.
form.onsubmit = async event => {
  event.preventDefault();
  try {
    const data = Object.fromEntries(new FormData(form));
    const { status } = await request(editing ? `/${editing}` : '', editing ? 'PATCH' : 'POST', data);
    reset(); await load(false); message(`HTTP ${status}: Manufacturer profile saved.`);
  } catch (error) { message(error.message); }
};
