const { ApiError } = require('./manufacturer-service');
const readRoles = new Set(['Admin', 'Manager', 'Staff']);
const writeRoles = new Set(['Admin', 'Manager']);

// role must come from authenticated server-side session data, never the request body.
function handleManufacturerRequest(service, { method, pathname, query, role, body }) {
  const match = /^\/api\/manufacturers(?:\/([1-9]\d*))?\/?$/.exec(pathname);
  if (!match) return { status: 404, body: { error: 'Endpoint not found.' } };
  if (!role) return { status: 401, body: { error: 'Authentication required.' } };
  const id = match[1] ? Number(match[1]) : null;
  if (id !== null && !Number.isSafeInteger(id)) {
    return { status: 400, body: { error: 'Invalid manufacturer ID.' } };
  }
  const allowed = id === null ? ['GET', 'POST'] : ['GET', 'PATCH', 'DELETE'];
  if (!allowed.includes(method)) return { status: 405, headers: { Allow: allowed.join(', ') }, body: { error: 'Method not allowed.' } };
  const roles = method === 'GET' ? readRoles : writeRoles;
  if (!roles.has(role)) return { status: 403, body: { error: 'Permission denied.' } };
  try {
    if (method === 'GET' && id === null) {
      const flag = query?.get('includeInactive');
      if (flag != null && !['true', 'false'].includes(flag)) throw new ApiError(400, 'includeInactive must be true or false.');
      return { status: 200, body: service.list(flag === 'true') };
    }
    if (method === 'GET') return { status: 200, body: service.get(id) };
    if (method === 'POST') {
      const created = service.create(body);
      return { status: 201, headers: { Location: `/api/manufacturers/${created.id}` }, body: created };
    }
    if (method === 'PATCH') return { status: 200, body: service.update(id, body) };
    return { status: 200, body: service.deactivate(id) };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.status, body: { error: error.message } };
    console.error(error);
    return { status: 500, body: { error: 'Unable to process manufacturer request.' } };
  }
}

// Express adapter: mount on the existing app after its authentication/session and JSON middleware.
// getRole is supplied by the team and must read the verified Task 1 session.
function createManufacturerMiddleware(service, getRole) {
  if (typeof getRole !== 'function') throw new TypeError('A trusted session role resolver is required.');
  return (req, res, next) => {
    const url = new URL(req.originalUrl || req.url, 'http://localhost');
    if (!/^\/api\/manufacturers(?:\/|$)/.test(url.pathname)) return next();
    const result = handleManufacturerRequest(service, {
      method: req.method, pathname: url.pathname, query: url.searchParams,
      role: getRole(req), body: req.body
    });
    for (const [key, value] of Object.entries(result.headers || {})) res.set(key, value);
    res.status(result.status).json(result.body);
  };
}

module.exports = { handleManufacturerRequest, createManufacturerMiddleware };
