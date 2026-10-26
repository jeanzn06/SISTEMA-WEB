const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const db = require('../db');

const sessions = new Map();
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const sessionsFile = path.join(__dirname, '..', '.sessions.json');
const tokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');

const persistSessions = () => {
  const data = Object.fromEntries(
    [...sessions.entries()].map(([hash, session]) => [hash, session]),
  );
  fs.writeFileSync(sessionsFile, JSON.stringify(data), 'utf8');
};

try {
  const stored = JSON.parse(fs.readFileSync(sessionsFile, 'utf8'));
  const now = Date.now();
  Object.entries(stored).forEach(([hash, session]) => {
    if (session.expiresAt > now) sessions.set(hash, session);
  });
  persistSessions();
} catch (error) {
  if (error.code !== 'ENOENT') console.error('No fue posible cargar las sesiones:', error.message);
}

const createSession = (user) => {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(tokenHash(token), {
    id_usuario: user.id_usuario,
    id_rol: user.id_rol,
    documento: user.cedula || null,
    correo: String(user.correo || '').toLowerCase() || null,
    programa: user.programa || null,
    id_empresa: user.id_empresa || null,
    id_lider: user.id_lider || null,
    primer_ingreso: Boolean(user.primer_ingreso),
    version_asesor: Number(user.id_rol) === 4 ? user.version_sesion : undefined,
    expiresAt: now + SESSION_DURATION_MS,
  });
  persistSessions();
  return token;
};

const requireAuthentication = (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+([A-Za-z0-9-]+)$/i);
  const session = match ? sessions.get(tokenHash(match[1])) : null;

  if (!session || session.expiresAt <= Date.now()) {
    if (match) {
      sessions.delete(tokenHash(match[1]));
      persistSessions();
    }
    return res.status(401).json({ error: 'La sesión no es válida o expiró. Inicia sesión nuevamente.' });
  }

  const continuar = () => {
    req.auth = { ...session, token: match[1] };
    return next();
  };
  if (Number(session.id_rol) === 4) {
    db.query(
      'SELECT u.activo, p.puede_editar, p.version_sesion FROM usuarios u LEFT JOIN permisos_asesor p ON p.id_usuario = u.id_usuario WHERE u.id_usuario = ? AND u.id_rol = 4',
      [session.id_usuario],
      (error, rows) => {
        if (error) {
          console.error('No fue posible verificar la cuenta del asesor:', error.message);
          return res.status(503).json({ error: 'No fue posible verificar tu cuenta. Inténtalo nuevamente.' });
        }
        if (!rows.length || !rows[0].activo || rows[0].puede_editar == null || rows[0].version_sesion == null
            || session.version_asesor == null || Number(rows[0].version_sesion) !== Number(session.version_asesor)
            || !sessions.has(tokenHash(match[1]))) {
          return res.status(401).json({ error: 'La sesión no es válida o expiró. Inicia sesión nuevamente.' });
        }
        const esCambioPropio = req.method === 'PUT' && session.primer_ingreso
          && req.baseUrl === '/api/usuarios' && req.path === `/${session.id_usuario}/contrasena`;
        const esCierre = req.method === 'DELETE' && req.baseUrl === '/api/usuarios' && req.path === '/sesion';
        if (req.method === 'PUT' && req.baseUrl === '/api/usuarios' && req.path === `/${session.id_usuario}/contrasena` && !session.primer_ingreso) {
          return res.status(403).json({ error: 'Solicita al coordinador el restablecimiento de tu contraseña.' });
        }
        if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !rows[0].puede_editar && !esCambioPropio && !esCierre) {
          return res.status(403).json({ error: 'Tu cuenta solo tiene acceso de consulta.' });
        }
        session.puede_editar = Boolean(rows[0].puede_editar);
        return continuar();
      },
    );
    return;
  }
  if (Number(session.id_rol) !== 3) return continuar();
  db.query('SELECT activo FROM usuarios WHERE id_usuario = ? AND id_rol = 3', [session.id_usuario], (error, rows) => {
    if (error) {
      console.error('No fue posible verificar la cuenta del estudiante:', error.message);
      return res.status(503).json({ error: 'No fue posible verificar tu cuenta. Inténtalo nuevamente.' });
    }
    if (!rows.length || !rows[0].activo || !sessions.has(tokenHash(match[1]))) {
      return res.status(401).json({ error: 'La sesión no es válida o expiró. Inicia sesión nuevamente.' });
    }
    return continuar();
  });
};

const requireCompletedFirstLogin = (req, res, next) => {
  if (req.auth.primer_ingreso) {
    return res.status(403).json({ error: 'Debes cambiar tu contraseña antes de continuar.' });
  }
  return next();
};

const requireCoordinator = (req, res, next) => {
  if (req.auth.id_rol !== 1) {
    return res.status(403).json({ error: 'Esta acción solo está disponible para el coordinador de prácticas.' });
  }
  return next();
};

const requireCoordinatorAccess = (req, res, next) => {
  return requireAuthentication(req, res, () => (
    requireCompletedFirstLogin(req, res, () => requireCoordinator(req, res, next))
  ));
};

const requireStaff = (req, res, next) => {
  if (![1, 4].includes(req.auth.id_rol)) {
    return res.status(403).json({ error: 'Esta acción solo está disponible para coordinación y asesoría.' });
  }
  return next();
};

const requireStaffAccess = (req, res, next) => {
  return requireAuthentication(req, res, () => (
    requireCompletedFirstLogin(req, res, () => requireStaff(req, res, next))
  ));
};

const requireCompany = (req, res, next) => {
  if (req.auth.id_rol !== 2 || !req.auth.id_empresa) {
    return res.status(403).json({ error: 'Esta acción solo está disponible para empresas autorizadas.' });
  }
  return next();
};

const completeFirstLogin = (token) => {
  const session = sessions.get(tokenHash(token));
  if (session) {
    session.primer_ingreso = false;
    persistSessions();
  }
};

const destroySession = (token) => {
  sessions.delete(tokenHash(token));
  persistSessions();
};

const destroyUsersSessions = (idsUsuarios) => {
  const ids = new Set(idsUsuarios.map(Number));
  for (const [hash, session] of sessions) {
    if (ids.has(Number(session.id_usuario))) sessions.delete(hash);
  }
  persistSessions();
};

const destroyUserSessions = (idUsuario) => destroyUsersSessions([idUsuario]);

module.exports = {
  createSession,
  requireAuthentication,
  requireCompletedFirstLogin,
  requireCoordinator,
  requireCoordinatorAccess,
  requireStaff,
  requireStaffAccess,
  requireCompany,
  completeFirstLogin,
  destroySession,
  destroyUserSessions,
  destroyUsersSessions,
};
