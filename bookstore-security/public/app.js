'use strict';

const byId = id => document.getElementById(id);

async function request(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error}`);
  return data;
}

// Use textContent rather than innerHTML so input is displayed as text.
request('/api/security').then(data => {
  byId('connection').textContent = `${data.protocol} | ${data.encrypted ? 'Encrypted connection' : 'Not encrypted'}`;
}).catch(error => { byId('connection').textContent = error.message; });

byId('search-form').addEventListener('submit', async event => {
  event.preventDefault();
  const result = byId('search-result');
  try {
    const query = new URLSearchParams({ q: byId('search').value });
    const data = await request(`/api/books/search?${query}`);
    result.textContent = data.books.length ? data.books.map(book => `${book.title} — ${book.author}`).join('\n') : 'No matching books.';
  } catch (error) { result.textContent = error.message; }
});

byId('message-form').addEventListener('submit', async event => {
  event.preventDefault();
  const result = byId('message-result');
  try {
    const data = await request('/api/validate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: byId('message').value })
    });
    result.textContent = `Accepted: ${data.message}`;
  } catch (error) { result.textContent = error.message; }
});
