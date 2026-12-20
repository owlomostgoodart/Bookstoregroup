'use strict';

// The query text stays fixed. User input is passed separately to PostgreSQL.
const SEARCH_SQL = 'SELECT id, title, author FROM books WHERE position(lower($1) in lower(title)) > 0 ORDER BY id LIMIT 50';
const FIND_SQL = 'SELECT id, title, author FROM books WHERE id = $1';

function createBookRepository(db) {
  return {
    async search(term) {
      const result = await db.query(SEARCH_SQL, [term]);
      return result.rows;
    },
    async find(id) {
      const result = await db.query(FIND_SQL, [id]);
      return result.rows[0] || null;
    }
  };
}

// Local sample data so the security task can run without another team component.
// This is not a PostgreSQL emulator and does not execute SQL.
function createDemoDatabase() {
  const books = [
    { id: 1, title: 'The Hobbit', author: 'J.R.R. Tolkien' },
    { id: 2, title: "A Reader's Guide", author: 'Sample Author' },
    { id: 3, title: 'Learning JavaScript', author: 'Sample Author' }
  ];
  return {
    async query(sql, values) {
      if (sql === SEARCH_SQL) {
        return { rows: books.filter(book => book.title.toLowerCase().includes(values[0].toLowerCase())).slice(0, 50) };
      }
      if (sql === FIND_SQL) return { rows: books.filter(book => book.id === values[0]) };
      throw new Error('Unknown demo query.');
    }
  };
}

module.exports = { createBookRepository, createDemoDatabase, SEARCH_SQL, FIND_SQL };
