require('dotenv').config();
const express = require("express");
const path = require("path");
const session = require("express-session");
const passport = require("passport");
const SteamStrategy = require('passport-steam').Strategy;
const cookieParser = require("cookie-parser");
const bodyParser = require("body-parser");
const { 
  crearOActualizarUsuario, 
  obtenerUsuario, 
  obtenerRanking, 
  actualizarMMR, 
  crearRecarga,
  obtenerRecargasPendientes,
  aprobarRecarga,
  rechazarRecarga,
  crearApuesta,
  obtenerApuestasUsuario,
  actualizarApuesta,
  agregarSaldoAdmin,
  obtenerSaldoMovimientos,
  registrarDonacion,
  obtenerTotalDonado,
  agregarMMRAdmin,
  quitarMMRAdmin,
  banUser,
  unbanUser,
  quitarSaldoAdmin,
  guardarResultado,
  obtenerResultadosPendientes,
  aprobarResultado,
  rechazarResultado,
  guardarSliderImage,
  obtenerSliderImages,
  eliminarSliderImage,
  actualizarSliderImageName,
  setAdminSteamID,
  crearReporte,
  obtenerReportesPendientes,
  aprobarReporte,
  rechazarReporte,
  obtenerRolesUsuario,
  actualizarRolesUsuario,
  crearRetiro,
  obtenerRetirosPendientes,
  aprobarRetiro,
  rechazarRetiro,
  obtenerBuzonUsuario,
  obtenerBuzonNoLeidoCount,
  marcarBuzonLeido,
  crearChatMensaje,
  obtenerChatMensajes,
  crearDnmcPregunta,
  obtenerPreguntaDnmcActiva,
  obtenerGanadoresDnmc,
  obtenerTotalDineroDnmc,
  responderDnmcPregunta
} = require("./db");

const app = express();
app.set('trust proxy', 1);
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

app.use(cookieParser());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "matchdota-secret-2024-seguro",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: false,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    }
  })
);

// Inicializar Passport
app.use(passport.initialize());
app.use(passport.session());

const API_BASE = 'https://ffffff.onrender.com';
const cors = require('cors');
app.use(cors({ origin: ['http://matchdota.com', 'https://matchdota.com', 'http://www.matchdota.com', 'https://www.matchdota.com', 'https://ffffff.onrender.com'], credentials: true }));

// Estrategia de autenticación con passport-steam
const steamApiKey = process.env.STEAM_API_KEY;
if (!steamApiKey) {
  console.error('❌ ERROR: STEAM_API_KEY no está configurada en el archivo .env');
  console.error('Por favor, agrega tu API key de Steam en el archivo .env');
  process.exit(1);
}

console.log('✓ Steam API Key configurada correctamente');

app.use('/assets', express.static(path.join(__dirname, 'assets')));

passport.use(new SteamStrategy({
  returnURL: process.env.STEAM_RETURN_URL || 'https://www.matchdota.com/auth/steam/return',
  realm: process.env.STEAM_REALM || 'https://www.matchdota.com/',
  apiKey: steamApiKey
}, function(identifier, profile, done) {
  // profile contiene id (SteamID) y displayName
  console.log('âœ“ Autenticación Steam exitosa para:', profile.displayName);
  process.nextTick(function () {
    return done(null, profile);
  });
}));

// Serializar usuario
passport.serializeUser((user, done) => {
  console.log('[SERIALIZE] user keys:', Object.keys(user || {}), 'id:', user?.id);
  done(null, String(user?.id || ''));
});

passport.deserializeUser((id, done) => {
  console.log('[DESERIALIZE] id:', id);
  if (!id) {
    console.error('[DESERIALIZE] sin id, retorno null');
    return done(null, null);
  }
  obtenerUsuario(id, (err, user) => {
    console.log('[DESERIALIZE] obtenerUsuario result:', err, user && Object.keys(user), id);
    if (err) console.error('[DESERIALIZE] error obtenerUsuario:', err);
    if (err) return done(err);
    if (!user) {
      console.warn('[DESERIALIZE] usuario no encontrado en BD, retorno null');
      return done(null, null);
    }
    user.id = String(user.id || user.steamID || id);
    console.log('[DESERIALIZE] retornando usuario:', user.id);
    done(null, user);
  });
});

// --- Salas en memoria (lobbies) ---
const DEFAULT_TEAM_SIZE = 5;
const ADMIN_FEE = 1;

function calcularPremioPorGanador(entrada, teamSize = DEFAULT_TEAM_SIZE) {
  return Math.max(0, (entrada - ADMIN_FEE) * (teamSize * 2) / teamSize);
}

const salas = [
  {
    id: 1,
    nombre: 'Mixta Liga',
    entrada: 11,
    premio: 20,

    estado: 'disponible',
    limite: 20,
    cola: [],
    match: null
  },
  {
    id: 2,
    nombre: 'Ranked 5v5',
    entrada: 3,
    premio: calcularPremioPorGanador(3),
    estado: 'disponible',
    limite: 10,
    cola: [],
    match: null
  },
  {
    id: 3,
    nombre: 'Pro Cup',
    entrada: 50,
    premio: calcularPremioPorGanador(50),
    estado: 'en-juego',
    limite: 10,
    cola: [],
    match: null
  }
];

// ===== Matchmaking (sin WebSockets; polling desde el cliente) =====
const MATCH_TEAM_SIZE = 5;
const READY_TARGET = 10; // cuando hay 10 jugadores en cola (sin botón LISTO)
const READY_CONFIRM_SECONDS = 15; // se usa solo para admin/visión (no hay botón LISTO)
const MATCH_WAIT_SECONDS = 120; // 2 minutos
const PRICE_ENTRY_SMALL = 3;
const PRICE_ENTRY_BIG = 3;
const PRICE_ENTRY_BIG_USED_FOR_LEAVE = 3;

function puedeUsarDnmc(user) {
  if (!user) return false;
  if (Number(user.es_admin || 0) === 1) return true;
  const developerIds = (process.env.DEVELOPER_STEAM_IDS || '')
    .split(',')
    .map(id => id.trim())
    .filter(Boolean);
  return developerIds.includes(String(user.id || user.steamID || ''));
}

// Consulta estado de match por polling (cliente/admin)
function getMatchForClient(sala) {
  if (!sala || !sala.match) return null;
  const m = sala.match;

  // estados frontend:
  // - activo
  // - esperando_confirmar
  // - equipos_armados
  if (m.estado === 'activo') {
    return {
      estado: 'activo',
      colaCount: sala.cola?.length || 0,
      listosCount: sala.cola?.filter(p => p.ready).length || 0,
      readySecondsRemaining: null,
      readyTargetSteamIDs: m.readyTargetSteamIDs || []
    };
  }

  if (m.estado === 'esperando_confirmar') {
    const remainingMs = Math.max(0, (m.confirmEndsAt || 0) - nowMs());
    return {
      estado: 'confirmando_15s',
      readySecondsRemaining: Math.ceil(remainingMs / 1000),
      readyTargetSteamIDs: m.readyTargetSteamIDs || []
    };
  }

  if (m.estado === 'equipos_armados') {
    return {
      estado: 'equipos_armados',
      codigoSala: m.codigoSala,
      contraseñaSala: m.contraseñaSala,
      teamA: m.teamA,
      teamB: m.teamB,
      mmrAvgA: m.mmrAvgA,
      mmrAvgB: m.mmrAvgB
    };
  }

  return null;
}

function nowMs() {
  return Date.now();
}

function safeClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function generarCodigo(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function dispersarEquiposPorMMR(players) {
  const sorted = [...players].sort((a, b) => (b.mmr || 0) - (a.mmr || 0));
  const teamA = [];
  const teamB = [];
  let toggle = true;
  for (const p of sorted) {
    if (toggle) teamA.push(p);
    else teamB.push(p);
    toggle = !toggle;
  }
  // asegurar tamaño 5/5 (si llegara a fallar por datos)
  while (teamA.length < MATCH_TEAM_SIZE && teamB.length > MATCH_TEAM_SIZE) teamA.push(teamB.pop());
  while (teamB.length < MATCH_TEAM_SIZE && teamA.length > MATCH_TEAM_SIZE) teamB.push(teamA.pop());

  const mmrAvgA = teamA.reduce((s, x) => s + (x.mmr || 0), 0) / teamA.length;
  const mmrAvgB = teamB.reduce((s, x) => s + (x.mmr || 0), 0) / teamB.length;

  return { teamA, teamB, mmrAvgA, mmrAvgB };
}

function buildMatchState(match) {
  if (!match) return null;
  return {
    id: match.id,
    estado: match.estado,
    createdAt: match.createdAt,
    confirmEndsAt: match.confirmEndsAt,
    readyTargetSteamIDs: match.readyTargetSteamIDs,
    teamA: match.teamA ? match.teamA.map(p => ({ ...p })) : null,
    teamB: match.teamB ? match.teamB.map(p => ({ ...p })) : null,
    mmrAvgA: match.mmrAvgA ?? null,
    mmrAvgB: match.mmrAvgB ?? null,
    codigoSala: match.codigoSala,
    contraseñaSala: match.contraseñaSala,
    participantesIds: match.participantesIds
  };
}

function getOrCreateMatch(sala) {
  if (sala.match && ['esperando_confirmar', 'equipos_armados'].includes(sala.match.estado)) return sala.match;
  if (sala.match && sala.match.estado === 'activo') return sala.match;

  const matchId = `m_${sala.id}_${Math.floor(Math.random() * 1e9)}`;
  const codigoSala = generarCodigo(6);
  const contraseñaSala = generarCodigo(6);

  sala.match = {
    id: matchId,
    estado: 'activo', // activo: armando lista/listos
    createdAt: nowMs(),
    confirmEndsAt: null,
    readyTargetSteamIDs: [],
    confirmTimer: null,
    readyConfirm: {},
    codigoSala,
    contraseñaSala,
    participantesIds: [],
    refundedSteamIDs: new Set(),
    teamA: null,
    teamB: null,
    mmrAvgA: null,
    mmrAvgB: null
  };

  return sala.match;
}

function cancelMatchAndReturnToQueue(sala, reason = 'cancelado') {
  const match = sala.match;
  if (!match) return;

  // reembolsar saldo a jugadores (solo si no armó equipos)
  const reembolsables = match.participantesIds || [];
  const db = require('./db').db;
  for (const sid of reembolsables) {
      const p = (sala.cola || []).find(x => x.steamID === sid);
      const monto = p?.entradaCobro || (sala.entrada === 11 ? PRICE_ENTRY_BIG : PRICE_ENTRY_SMALL);
      // evitar doble reembolso si alguien ya salió

    if (match.refundedSteamIDs && match.refundedSteamIDs.has(sid)) continue;
    match.refundedSteamIDs?.add(sid);
    db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [monto, sid], () => {});
  }

  if (match.confirmTimer) {
    clearTimeout(match.confirmTimer);
  }

  sala.match = null;
  sala.estado = 'disponible';
}


function maybeStart15sConfirmFor10Ready(sala) {
  const match = sala.match;
  if (!match || match.estado !== 'activo') return;

  // Regla nueva: cuando haya 10 jugadores en cola, armamos equipos 5v5
  if ((sala.cola?.length || 0) < READY_TARGET) return;

  const players10 = sala.cola.slice(0, READY_TARGET);
  const readyTarget = players10.map(p => p.steamID);

  match.estado = 'esperando_confirmar';
  match.readyTargetSteamIDs = readyTarget;
  match.participantesIds = [...readyTarget];
  match.confirmEndsAt = nowMs() + READY_CONFIRM_SECONDS * 1000;
  match.readyConfirm = {};

  if (match.confirmTimer) clearTimeout(match.confirmTimer);
  match.confirmTimer = setTimeout(() => {
    const { teamA, teamB, mmrAvgA, mmrAvgB } = dispersarEquiposPorMMR(players10);

    match.estado = 'equipos_armados';
    match.teamA = teamA;
    match.teamB = teamB;
    match.mmrAvgA = mmrAvgA;
    match.mmrAvgB = mmrAvgB;
    sala.estado = 'en-juego';
  }, READY_CONFIRM_SECONDS * 1000);
}

function tickMatchmaker(sala) {
  // llamado al hacer polling o acciones
  const match = sala.match;
  if (!match) {
    // si hay suficientes jugadores, preparamos match
    if (sala.cola.length >= READY_TARGET && sala.estado !== 'en-juego') {
      getOrCreateMatch(sala);
    }
    return;
  }

  if (match.estado === 'activo') {
    // timeout 2 minutos desde que se creó
    if (nowMs() - match.createdAt >= MATCH_WAIT_SECONDS * 1000) {
      cancelMatchAndReturnToQueue(sala, 'wait_timeout');
      return;
    }

    // si hay 10 listos => arranca 15s confirmación
    maybeStart15sConfirmFor10Ready(sala);
  }
}


function findSalaByMatchCode(codigoSala, contraseñaSala) {
  for (const sala of salas) {
    if (!sala.match || !sala.match.codigoSala) continue;
    if (sala.match.codigoSala === codigoSala && sala.match.contraseñaSala === contraseñaSala) {
      return sala;
    }
  }
  return null;
}

// API Matchmaking/Admin
app.get('/api/admin/match/searching', (req, res) => {
  // Mostrar matches en fase confirmando_15s (según tu regla)
  const matches = [];
  for (const sala of salas) {
    if (!sala.match) continue;
    if (sala.match.estado === 'esperando_confirmar') {
      matches.push({
        salaId: sala.id,
        salaNombre: sala.nombre,
        codigoSala: sala.match.codigoSala,
        contraseñaSala: sala.match.contraseñaSala,
        readyTargetSteamIDs: sala.match.readyTargetSteamIDs || [],
        confirmEndsAt: sala.match.confirmEndsAt
      });
    }
  }
  res.json({ matches });
});

app.post('/api/admin/match/enter', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }

    const { codigoSala, contraseñaSala } = req.body || {};
    if (!codigoSala || !contraseñaSala) return res.status(400).json({ error: 'codigoSala y contraseñaSala requeridos' });

    const sala = findSalaByMatchCode(codigoSala, contraseñaSala);
    if (!sala || !sala.match) return res.status(404).json({ error: 'Match no encontrado' });

    if (sala.match.estado !== 'esperando_confirmar') {
      return res.status(400).json({ error: 'Match no está en la confirmación de 15s' });
    }

    const match = sala.match;
    const players = (match.readyTargetSteamIDs || [])
      .map(st => sala.cola.find(p => p.steamID === st))
      .filter(Boolean);

    res.json({
      salaId: sala.id,
      salaNombre: sala.nombre,
      codigoSala: match.codigoSala,
      contraseñaSala: match.contraseñaSala,
      estado: 'confirmando_15s',
      readySecondsRemaining: Math.max(0, Math.ceil(((match.confirmEndsAt || 0) - nowMs()) / 1000)),
      jugadores: players.map(p => ({
        steamID: p.steamID,
        username: p.username,
        mmr: p.mmr,
        avatar: p.avatar,
        ready: p.ready
      }))
    });
  });
});

// API Salas
app.get('/api/salas', (req, res) => {
  res.json(salas.map(s => ({
    id: s.id,
    nombre: s.nombre,
    entrada: s.entrada,
    premio: s.premio,
    estado: s.estado,
    participantes: (s.cola ? s.cola.length : 0),
    limite: s.limite
  })));
});

app.get('/api/salas/:id', (req, res) => {
  const id = Number(req.params.id);
  const sala = salas.find(s => s.id === id);
  if (!sala) return res.status(404).json({ error: 'Sala no encontrada' });
  res.json(sala);
});

app.post('/api/salas/create', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  const { nombre, entrada, limite, ganancia } = req.body;
  const parsedEntrada = Number(entrada) || 0;
  const parsedLimite = Number(limite) || 10;
  // ganancia/premio (tu UI usa `premio`)
  const parsedPremio = ganancia == null ? calcularPremioPorGanador(parsedEntrada) : Number(ganancia);
  const premioFinal = Number.isFinite(parsedPremio) ? parsedPremio : calcularPremioPorGanador(parsedEntrada);

  const id = salas.length ? Math.max(...salas.map(s => s.id)) + 1 : 1;
  const sala = {
    id,
    nombre,
    entrada: parsedEntrada,
    premio: premioFinal,
    estado: 'disponible',
    equipoA: [],
    equipoB: [],
    limite: parsedLimite,
    cola: [],
    match: null
  };
  salas.push(sala);

  res.json(sala);
});

// (el botón LISTO ya no se usa en Mixta Liga; lo mantenemos para compatibilidad)
app.post('/api/salas/:id/ready', (req, res) => {
  res.json({ success: true, note: 'En esta versión ya no se requiere LISTO para armar equipos' });
});


// Obtener estado de matchmaking
app.get('/api/salas/:id/state', (req, res) => {
  const id = Number(req.params.id);
  const sala = salas.find(s => s.id === id);
  if (!sala) return res.status(404).json({ error: 'Sala no encontrada' });

  if (!sala.cola) sala.cola = [];

  const matchState = getMatchForClient(sala);

  // Devolvemos la cola para que el front muestre avatar/nombre/mmr mientras está activo.
  // Limitamos a los primeros 10 porque la match solo toma 10.
  const colaParaUI = (sala.cola || []).slice(0, READY_TARGET).map(p => ({
    steamID: p.steamID,
    username: p.username,
    mmr: p.mmr,
    avatar: p.avatar,
    ready: p.ready
  }));

  res.json({
    sala: { id: sala.id, nombre: sala.nombre, estado: sala.estado, limite: sala.limite, cola: sala.cola.length },
    colaCount: sala.cola.length,
    listosCount: sala.cola.filter(p => p.ready).length,
    cola: colaParaUI,
    match: matchState
  });
});

app.post('/api/salas/:id/leave', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  const id = Number(req.params.id);
  const sala = salas.find(s => s.id === id);
  if (!sala) return res.status(404).json({ error: 'Sala no encontrada' });

  if (!sala.cola) sala.cola = [];

  const match = sala.match;
  // Permitir salir también durante la confirmación (15s) para que no te bloquee a mitad.
  // Mantiene seguridad: aún no se han armado equipos finales.
  if (!match || !['activo','esperando_confirmar'].includes(match.estado)) {
    return res.status(400).json({ error: 'Ya no puedes salir en este momento' });
  }

  const idx = sala.cola.findIndex(p => p.steamID === req.user.id);
  if (idx === -1) return res.status(400).json({ error: 'No estás en la cola' });

  const participante = sala.cola[idx];
const monto = Number(participante.entradaCobro || PRICE_ENTRY_SMALL);

  // evitar doble reembolso
  if (match.refundedSteamIDs && match.refundedSteamIDs.has(req.user.id)) {
    // solo lo sacamos de cola para mantener UI consistente
    sala.cola.splice(idx, 1);
    return res.json({ success: true, refunded: 0, sala: { id: sala.id, cola: sala.cola.length } });
  }
  match.refundedSteamIDs?.add(req.user.id);

  const db = require('./db').db;
  db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [monto, req.user.id], (err2) => {
    if (err2) return res.status(500).json({ error: err2.message });

    // sacar de cola
    sala.cola.splice(idx, 1);

    // si todavía no se armó el match a equipos, mantenemos en activo (para que el contador baje)
    // si se armó, no debería estar permitido por el check de match.estado

    res.json({ success: true, refunded: monto, sala: { id: sala.id, cola: sala.cola.length } });
  });
});

app.post('/api/salas/:id/join', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  const id = Number(req.params.id);
  const sala = salas.find(s => s.id === id);
  if (!sala) return res.status(404).json({ error: 'Sala no encontrada' });

  if (!sala.cola) sala.cola = [];

  if (sala.cola.find(p => p.steamID === req.user.id)) return res.status(400).json({ error: 'Ya estás en la sala' });
  if (sala.cola.length >= sala.limite) return res.status(400).json({ error: 'Sala llena' });

  // Cobro al entrar (restar saldo). Se asume que saldo es suficiente.
  const entradaCobro = (sala.entrada === 11) ? PRICE_ENTRY_BIG : PRICE_ENTRY_SMALL;

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user) return res.status(500).json({ error: 'No se pudo obtener usuario' });

    const saldoActual = Number(user.saldo || 0);
    if (saldoActual < entradaCobro) return res.status(400).json({ error: `Saldo insuficiente. Requiere S/ ${entradaCobro}` });

    // descontar desde BD
    const db = require('./db').db;
    db.run('UPDATE usuarios SET saldo = saldo - ? WHERE steamID = ?', [entradaCobro, req.user.id], (err2) => {
      if (err2) return res.status(500).json({ error: err2.message });

      const avatarUrl = req.user._json && (req.user._json.avatarfull || req.user._json.avatar) || null;
      const participante = {
        steamID: user.steamID || req.user.id,
        username: user.username || req.user.displayName || ('Steam_' + (req.user.id || '').slice(-6)),
        mmr: user.mmr || 1000,
        avatar: avatarUrl,
        entradaCobro
      };

      sala.cola.push(participante);
      tickMatchmaker(sala);
      res.json({ success: true, sala: { id: sala.id, nombre: sala.nombre, cola: sala.cola.length, estado: sala.estado, entradaCobro } });
    });
  });
});


// Ruta debug para inspeccionar sesión
app.get('/debug/session', (req, res) => {
  res.json({ user: req.user || null, session: req.session || null });
});

// Devuelve información de autenticación combinada (perfil passport + usuario DB)
app.get('/api/auth/info', (req, res) => {
  if (!req.isAuthenticated() || !req.user) return res.json({ profile: null, dbUser: null });
  const profile = req.user;
  obtenerUsuario(req.user.id, (err, dbUser) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ profile, dbUser });
  });
});

// Unlink / logout (simplemente cierra sesión)
app.post('/api/auth/unlink', (req, res) => {
  req.logout((err) => {
    if (err) return res.status(500).json({ error: 'No se pudo cerrar sesión' });
    res.json({ success: true });
  });
});

// Ruta principal
app.get("/", (req, res) => {
  console.log('[ROOT] isAuthenticated:', req.isAuthenticated(), 'user:', req.user?.id);
  res.sendFile(path.join(__dirname, "index.html"));
});

// Ruta de login con Steam
app.get('/auth/steam', passport.authenticate('steam'));

// Callback de autenticación Steam
app.get('/auth/steam/return',
  passport.authenticate('steam', { failureRedirect: '/?error=steam' }),
  (req, res) => {
    console.log('[STEAM CALLBACK] Usuario autenticado:', req.user?.displayName, req.user?.id);
    console.log('[STEAM CALLBACK] isAuthenticated:', req.isAuthenticated());
    const steamID = req.user.id || (req.user._json && req.user._json.steamid);
    const username = req.user.displayName || `Steam_${(steamID||'').slice(-6)}`;
    const avatar = (req.user._json && (req.user._json.avatarfull || req.user._json.avatar)) || null;
    crearOActualizarUsuario(steamID, username, avatar, (err) => {
      if (err) {
        console.error('[STEAM CALLBACK] Error creando usuario:', err);
        return res.status(500).send('Error creando usuario');
      }
      console.log('[STEAM CALLBACK] Usuario creado/actualizado, sesión guardada. Redirigiendo a /');
      res.redirect('/');
    });
  }
);

// Ruta de logout
app.get("/logout", (req, res) => {
  req.logout((err) => {
    if (err) return res.send(err);
    res.redirect("/");
  });
});

// Ruta para obtener datos del usuario autenticado
app.get("/api/user", (req, res) => {
  if (req.isAuthenticated()) {
    obtenerUsuario(req.user.id, (err, user) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(user);
    });
  } else {
    res.json(null);
  }
});

// Ruta para obtener ranking global
app.get("/api/ranking", (req, res) => {
  obtenerRanking((err, usuarios) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(usuarios);
  });
});

// Ruta para actualizar MMR (POST)
app.post("/api/mmr/actualizar", (req, res) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ error: "No autenticado" });
  }

  const { ganador_id, perdedor_id, mmr_cambio } = req.body;

  if (!ganador_id || !perdedor_id || !mmr_cambio) {
    return res.status(400).json({ error: "Parámetros incompletos" });
  }

  actualizarMMR(ganador_id, perdedor_id, mmr_cambio, (err) => {
    if (err) {
      console.error("Error actualizando MMR:", err);
      return res.status(500).json({ error: err.message });
    }
    res.json({ success: true, message: "MMR actualizado" });
  });
});

// Ruta para obtener perfil de usuario
app.get("/api/perfil/:steamID/roles", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerRolesUsuario(req.params.steamID, (err, roles) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ roles });
  });
});

app.post("/api/perfil/:steamID/roles", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  if (req.user.id !== req.params.steamID) return res.status(403).json({ error: 'No autorizado' });
  const roles = Array.isArray(req.body.roles) ? req.body.roles.slice(0, 5) : [];
  actualizarRolesUsuario(req.params.steamID, roles, (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, roles });
  });
});

app.get("/api/perfil/:steamID", (req, res) => {
  obtenerUsuario(req.params.steamID, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
    res.json(user);
  });
});

// ===== SISTEMA DE RECARGAS =====
app.post("/api/recargas/crear", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  const { monto, wsp_numero, qr_banca_movil, moneda } = req.body;
  const amount = Number(monto);
  
  const minSoles = 5;
  const symbols = { PEN: 1, ARS: 0.0041, USD: 3.75 };
  const minEnMoneda = minSoles / (symbols[moneda] || 1);
  
  if (amount < minEnMoneda) return res.status(400).json({ error: `Mínimo ${minEnMoneda.toFixed(2)}` });

  // Actualizar datos de usuario
  const db = require("./db").db;
  db.run(
    "UPDATE usuarios SET wsp_numero = ?, qr_banca_movil = ? WHERE steamID = ?",
    [wsp_numero, qr_banca_movil, req.user.id],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });

      crearRecarga(req.user.id, amount, moneda || 'PEN', (err) => {
        if (err) return res.status(400).json({ error: err.message });
        res.json({ success: true, message: "Recarga creada. Aguarda confirmación del admin." });
      });
    }
  );
});

// Obtener recargas pendientes (solo admin)
app.get("/api/admin/recargas", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    obtenerRecargasPendientes((err, recargas) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(recargas);
    });
  });
});

// Aprobar recarga (solo admin)
app.post("/api/admin/recargas/aprobar", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    aprobarRecarga(req.body.recargaId, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

// Rechazar recarga (solo admin)
app.post("/api/admin/recargas/rechazar", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    rechazarRecarga(req.body.recargaId, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

app.post("/api/retiros", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  const { monto, moneda, metodo, cuenta, observacion } = req.body || {};
  crearRetiro(req.user.id, req.user.displayName, monto, moneda, metodo, cuenta, observacion, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ success: true, message: "Solicitud de retiro enviada" });
  });
});

app.get("/api/admin/retiros", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    obtenerRetirosPendientes((err, retiros) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(retiros);
    });
  });
});

app.post("/api/admin/retiros/aprobar", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    aprobarRetiro(req.body.retiroId, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

app.post("/api/admin/retiros/rechazar", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    rechazarRetiro(req.body.retiroId, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

app.get("/api/buzon", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerBuzonUsuario(req.user.id, (err, mensajes) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(mensajes || []);
  });
});

app.get("/api/buzon/no-leido", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerBuzonNoLeidoCount(req.user.id, (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ count: row && row.count ? row.count : 0 });
  });
});

app.post("/api/buzon/leer", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  marcarBuzonLeido(req.user.id, (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true });
  });
});

app.get('/api/chat/mensajes', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerChatMensajes((err, mensajes) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(mensajes || []);
  });
});

app.post('/api/chat/mensajes', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    const username = (user && user.username) || req.user.displayName || 'Usuario Steam';
    crearChatMensaje(req.user.id, username, req.body.mensaje || '', (err) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

app.get('/api/dnmc/can-use', (req, res) => {
  if (!req.isAuthenticated()) return res.json({ canUse: false });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ canUse: puedeUsarDnmc(user) });
  });
});

app.get('/api/dnmc/active', (req, res) => {
  obtenerPreguntaDnmcActiva((err, question) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!question) return res.json({ question: null });
    obtenerGanadoresDnmc(question.id, (err, winners) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({
        question: {
          ...question,
          ganadoresActuales: winners.length,
          ganadoresNombres: winners.map(w => w.username || w.steamID)
        }
      });
    });
  });
});

app.get('/api/dnmc/dynamics-total', (req, res) => {
  obtenerTotalDineroDnmc((err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({
      total_premios: Number(row?.total_premios || 0),
      total_pagado: Number(row?.total_pagado || 0)
    });
  });
});

app.post('/api/dnmc/answer', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    const username = (user && user.username) || req.user.displayName || 'Usuario Steam';
    responderDnmcPregunta(req.body.questionId, req.user.id, username, req.body.mensaje || '', (err, result) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json(result || { ganador: false });
    });
  });
});

app.post('/api/admin/dnmc/create', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!puedeUsarDnmc(user)) return res.status(403).json({ error: 'Acceso denegado' });
    const { pregunta, respuesta, ganadores, premio } = req.body || {};
    crearDnmcPregunta(req.user.id, user.username || req.user.displayName || 'Admin', pregunta, respuesta, ganadores, premio, (err, question) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ success: true, question });
    });
  });
});

app.get('/api/admin/dnmc', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!puedeUsarDnmc(user)) return res.status(403).json({ error: 'Acceso denegado' });
    const db = require('./db').db;
    db.all(`
      SELECT q.*,
        (SELECT COUNT(*) FROM dnmc_winners w WHERE w.question_id = q.id) as ganadores_actuales
      FROM dnmc_questions q
      ORDER BY q.created_at DESC, q.id DESC
      LIMIT 20
    `, (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows || []);
    });
  });
});

// Admin agregar saldo a usuario
app.post("/api/admin/agregar-saldo", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    const { steamID, monto, moneda } = req.body;
    const amount = Number(monto);
    if (!steamID) return res.status(400).json({ error: "SteamID requerido" });
    if (!amount || amount <= 0) return res.status(400).json({ error: "Monto inválido" });

    const symbols = { PEN: 'S/.', ARS: '$', USD: 'US$' };
    const symbol = symbols[moneda] || 'S/.';

    agregarSaldoAdmin(steamID, amount, req.user.id, moneda, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: `Saldo de ${symbol} ${amount.toFixed(2)} agregado a ${steamID}` });
    });
  });
});

// Admin agregar MMR a usuario
app.post("/api/admin/agregar-mmr", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(403).json({ error: "Usuario no encontrado" });
    if (!user.es_admin) return res.status(403).json({ error: "Acceso denegado" });

    const { steamID, mmr } = req.body;
    const mmrToAdd = Number(mmr);
    if (!steamID) return res.status(400).json({ error: "SteamID requerido" });
    if (!mmrToAdd || mmrToAdd <= 0) return res.status(400).json({ error: "MMR inválido" });

    agregarMMRAdmin(steamID, mmrToAdd, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: `${mmrToAdd} MMR agregado a ${steamID}` });
    });
  });
});

// Admin quitar MMR a usuario
app.post("/api/admin/quitar-mmr", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(403).json({ error: "Usuario no encontrado" });
    if (!user.es_admin) return res.status(403).json({ error: "Acceso denegado" });

    const { steamID, mmr } = req.body;
    const mmrToQuit = Number(mmr);
    if (!steamID) return res.status(400).json({ error: "SteamID requerido" });
    if (!mmrToQuit || mmrToQuit <= 0) return res.status(400).json({ error: "MMR inválido" });

    quitarMMRAdmin(steamID, mmrToQuit, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: `${mmrToQuit} MMR quitado a ${steamID}` });
    });
  });
});

// Admin: banear usuario (permanente o temporal)
app.post('/api/admin/ban', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) return res.status(403).json({ error: 'Acceso denegado' });
    const { steamID, type, durationMinutes } = req.body;
    banUser(steamID, type, durationMinutes, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: `Usuario ${steamID} sancionado (${type})` });
    });
  });
});

// Admin: quitar ban (desban)
app.post('/api/admin/unban', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) return res.status(403).json({ error: 'Acceso denegado' });
    const { steamID } = req.body;
    unbanUser(steamID, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: `Usuario ${steamID} desbaneado` });
    });
  });
});

// Admin: quitar saldo a usuario
app.post('/api/admin/quitar-saldo', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) return res.status(403).json({ error: 'Acceso denegado' });
    const { steamID, monto, moneda } = req.body;
    const amount = Number(monto);
    if (!steamID) return res.status(400).json({ error: 'SteamID requerido' });
    if (!amount || amount <= 0) return res.status(400).json({ error: 'Monto inválido' });
    
    const symbols = { PEN: 'S/.', ARS: '$', USD: 'US$' };
    const symbol = symbols[moneda] || 'S/.';

    quitarSaldoAdmin(steamID, amount, req.user.id, (err) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ success: true, message: `Se ha quitado ${symbol} ${amount.toFixed(2)} a ${steamID}` });
    });
  });
});

app.get('/api/admin/saldo-movimientos', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) return res.status(403).json({ error: 'Acceso denegado' });
    obtenerSaldoMovimientos((err, movimientos) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(movimientos || []);
    });
  });
});

// ===== SISTEMA DE APUESTAS =====
app.post("/api/apuestas/crear", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  const { salaId, equipo, monto, cuota } = req.body;

  if (monto < 3) return res.status(400).json({ error: "Mínimo S/ 3" });

  crearApuesta(req.user.id, salaId, equipo, monto, cuota, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    res.json({ 
      success: true, 
      message: "Apuesta realizada",
      ganancia_potencial: monto * cuota
    });
  });
});

// Obtener apuestas del usuario
app.get("/api/apuestas", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerApuestasUsuario(req.user.id, (err, apuestas) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(apuestas);
  });
});

// Finalizar apuesta (solo admin - cuando termina la partida)
app.post("/api/admin/apuestas/finalizar", (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "No autenticado" });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: "Acceso denegado" });
    }

    const { apuestaId, resultado, ganancia } = req.body;
    actualizarApuesta(apuestaId, resultado, ganancia, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true });
    });
  });
});

// ===== SISTEMA DE REPORTES =====
app.post('/api/reportes/crear', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  const { reportadoSteamID, tipo, descripcion } = req.body;
  
  if (!reportadoSteamID || !tipo) {
    return res.status(400).json({ error: 'Datos incompletos' });
  }
  
  // Verificar que no se reporte a sí mismo
  if (reportadoSteamID === req.user.id) {
    return res.status(400).json({ error: 'No puedes reportarte a ti mismo' });
  }
  
  crearReporte(reportadoSteamID, req.user.id, tipo, descripcion, (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ success: true, message: 'Reporte enviado correctamente' });
  });
});

// Obtener reportes pendientes (solo admin)
app.get('/api/admin/reportes', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    
    obtenerReportesPendientes((err, reportes) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(reportes);
    });
  });
});

// Aprobar reporte (solo admin)
app.post('/api/admin/reportes/aprobar', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    
    const { reporteId } = req.body;
    aprobarReporte(reporteId, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Reporte aprobado' });
    });
  });
});

// Rechazar reporte (solo admin)
app.post('/api/admin/reportes/rechazar', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    
    const { reporteId } = req.body;
    rechazarReporte(reporteId, req.user.id, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Reporte rechazado' });
    });
  });
});

// ===== CONFIG / SITIO (ADMIN) =====
app.put('/api/admin/site/home-title', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });

  const { homeTitle } = req.body || {};
  if (!homeTitle || typeof homeTitle !== 'string' || !homeTitle.trim()) {
    return res.status(400).json({ error: 'homeTitle requerido' });
  }

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) return res.status(403).json({ error: 'Acceso denegado' });

    // Guardar en slider_images como fallback (si no hay tabla config)
    // (Si quieres una tabla real de config, lo cambiamos luego.)
    const db = require('./db').db;
    db.run(
      'CREATE TABLE IF NOT EXISTS site_config (key TEXT PRIMARY KEY, value TEXT)',
      (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        db.run(
          'INSERT INTO site_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          ['home_title', homeTitle.trim()],
          (err3) => {
            if (err3) return res.status(500).json({ error: err3.message });
            res.json({ success: true, message: 'Título del inicio actualizado' });
          }
        );
      }
    );
  });
});

app.get('/api/site/home-title', (req, res) => {
  const db = require('./db').db;
  db.all(
    'CREATE TABLE IF NOT EXISTS site_config (key TEXT PRIMARY KEY, value TEXT)',
    [],
    (err) => {
      if (err) return res.json({ value: null });
      db.all(
        'SELECT value FROM site_config WHERE key = ? LIMIT 1',
        ['home_title'],
        (err2, rows) => {
          if (err2) return res.json({ value: null });
          const value = rows && rows[0] ? rows[0].value : null;
          res.json({ value });
        }
      );
    }
  );
});

// Obtener total donado de toda la historia
app.get('/api/donaciones/total', (req, res) => {
  obtenerTotalDonado((err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ total: Number(row?.total || 0) });
  });
});

// Donar saldo (cliente -> developer/VPS)
app.post('/api/donar', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });

  const { monto } = req.body || {};
  const amount = Number(monto);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Monto inválido' });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user) return res.status(500).json({ error: 'No se pudo obtener usuario' });

    const saldoActual = Number(user.saldo || 0);
    if (saldoActual < amount) return res.status(400).json({ error: 'Saldo insuficiente' });

    const db = require('./db').db;
    db.run('BEGIN TRANSACTION', (err2) => {
      if (err2) return res.status(500).json({ error: err2.message });

      db.run('UPDATE usuarios SET saldo = saldo - ? WHERE steamID = ?', [amount, req.user.id], function(err3) {
        if (err3) return db.run('ROLLBACK', () => res.status(500).json({ error: err3.message }));
        if (this.changes === 0) return db.run('ROLLBACK', () => res.status(404).json({ error: 'Usuario no encontrado' }));

        registrarDonacion(req.user.id, user.username || req.user.displayName || 'Usuario Steam', amount, (err4) => {
          if (err4) return db.run('ROLLBACK', () => res.status(400).json({ error: err4.message }));

          db.run('COMMIT', (err5) => {
            if (err5) return res.status(500).json({ error: err5.message });
            res.json({ success: true, message: `Donación de S/ ${amount.toFixed(2)} realizada. ¡Gracias!`, nuevoSaldo: saldoActual - amount });
          });
        });
      });
    });
  });
});

// ===== SISTEMA DE SLIDER DE IMÁGENES =====
// Obtener imágenes del slider (público)
app.get('/api/slider-images', (req, res) => {
  obtenerSliderImages((err, images) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(images);
  });
});

// Subir imagen al slider (solo admin)
app.post('/api/admin/slider/upload', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    
    const { fileName, fileData } = req.body;
    if (!fileName || !fileData) {
      return res.status(400).json({ error: 'Datos incompletos' });
    }
    
    guardarSliderImage(fileName, fileData, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Imagen subida correctamente' });
    });
  });
});

// Eliminar imagen del slider (solo admin)
app.delete('/api/admin/slider/:id', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    
    const imageId = parseInt(req.params.id);
    if (isNaN(imageId)) {
      return res.status(400).json({ error: 'ID de imagen inválido' });
    }
    
    eliminarSliderImage(imageId, (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Imagen eliminada correctamente' });
    });
  });
});

// Actualizar nombre de imagen (solo admin)
app.put('/api/admin/slider/:id/rename', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }
    
    const imageId = parseInt(req.params.id);
    const { fileName } = req.body;
    
    if (isNaN(imageId)) {
      return res.status(400).json({ error: 'ID de imagen inválido' });
    }
    
    if (!fileName || fileName.trim() === '') {
      return res.status(400).json({ error: 'Nombre requerido' });
    }
    
    actualizarSliderImageName(imageId, fileName.trim(), (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, message: 'Nombre actualizado correctamente' });
    });
  });
});

// Bloquear acceso directo a la página admin si no eres admin
app.use((req, res, next) => {
  if (req.path === '/pages/admin.html') {
    if (!req.isAuthenticated() || !req.user) return res.status(403).send('Acceso denegado');
    obtenerUsuario(req.user.id, (err, user) => {
      if (err || !user || !user.es_admin) return res.status(403).send('Acceso denegado');
      next();
    });
  } else next();
});

// Middleware para servir archivos estáticos (después de las rutas API)
app.use(express.static(__dirname));

const http = require('http');
const server = http.createServer(app);

const { Server } = require('socket.io');
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

io.on('connection', (socket) => {
  console.log('Socket conectado:', socket.id);
  socket.on('disconnect', () => {
    console.log('Socket desconectado:', socket.id);
  });
});

app.get('/api/online-users', (req, res) => {
  const onlineCount = io.engine.clientsCount || 0;
  res.json({ count: onlineCount });
});

// ===== COLA GLOBAL 5v5 GRATIS =====
const colaGratis5v5 = [];
const salasCreadas = [];
let salaCounter = 1;

function ahoraISO() {
  return new Date().toISOString();
}

function generarCodigoSala(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function buscarJugadorEnCola(steamID) {
  return colaGratis5v5.find(p => p.steamID === steamID);
}

// ===== ENDPOINTS COLA GLOBAL 5v5 GRATIS =====

// Entrar a cola gratis 5v5
app.post('/api/cola-gratis/entrar', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });

  const stId = req.user.id;
  if (buscarJugadorEnCola(stId)) {
    return res.status(400).json({ error: 'Ya estás en la cola' });
  }

  obtenerUsuario(stId, (err, user) => {
    if (err || !user) return res.status(500).json({ error: 'No se pudo obtener usuario' });

    const avatarUrl = req.user._json && (req.user._json.avatarfull || req.user._json.avatar) || user.avatar || null;

    const jugador = {
      steamID: user.steamID || stId,
      username: user.username || req.user.displayName || ('Steam_' + (stId || '').slice(-6)),
      mmr: user.mmr || 1000,
      avatar: avatarUrl,
      joinedAt: ahoraISO()
    };

    colaGratis5v5.push(jugador);

    io.emit('cola-gratis:update', { cola: safeClone(colaGratis5v5), salas: safeClone(salasCreadas) });

    res.json({ success: true, jugador });
  });
});

// Salir de cola gratis 5v5
app.post('/api/cola-gratis/salir', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });

  const stId = req.user.id;
  const idx = colaGratis5v5.findIndex(p => p.steamID === stId);
  if (idx === -1) return res.status(400).json({ error: 'No estás en la cola' });

  colaGratis5v5.splice(idx, 1);

  io.emit('cola-gratis:update', { cola: safeClone(colaGratis5v5), salas: safeClone(salasCreadas) });

  res.json({ success: true });
});

// Obtener estado de cola gratis (público + autenticado)
app.get('/api/cola-gratis/estado', (req, res) => {
  res.json({
    cola: safeClone(colaGratis5v5),
    salas: safeClone(salasCreadas),
    totalEnCola: colaGratis5v5.length
  });
});

// Admin: Crear sala VS desde la cola (selecciona jugadores por equipo, límite 5 por equipo)
app.post('/api/cola-gratis/admin/crear-sala', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });

  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) {
      return res.status(403).json({ error: 'Acceso denegado' });
    }

    const { teamA, teamB, nombreSala, contraseñaSala } = req.body || {};

    const MAX_POR_EQUIPO = 5;

    if (!Array.isArray(teamA) || !Array.isArray(teamB)) {
      return res.status(400).json({ error: 'Debes enviar teamA y teamB' });
    }
    if (teamA.length === 0 || teamB.length === 0) {
      return res.status(400).json({ error: 'Cada equipo debe tener al menos 1 jugador' });
    }
    if (teamA.length > MAX_POR_EQUIPO || teamB.length > MAX_POR_EQUIPO) {
      return res.status(400).json({ error: `Máximo ${MAX_POR_EQUIPO} jugadores por equipo` });
    }

    const todos = [...teamA, ...teamB];
    const jugadoresEnColaReales = [];

    for (const sid of todos) {
      const idx = colaGratis5v5.findIndex(p => p.steamID === sid);
      if (idx >= 0) {
        jugadoresEnColaReales.push(sid);
        colaGratis5v5.splice(idx, 1);
      }
    }

    const buscarJugador = (sid) => {
      const enCola = colaGratis5v5.find(x => x.steamID === sid);
      if (enCola) return enCola;
      const enOriginal = jugadoresEnColaReales.includes(sid)
        ? jugadoresEnColaReales
        : todos;
      const p = enOriginal.find(x => x === sid || (typeof x === 'object' && x.steamID === sid));
      if (!p) return { steamID: sid, username: sid, mmr: 1000, avatar: null };
      return typeof p === 'object' ? p : { steamID: sid, username: sid, mmr: 1000, avatar: null };
    };

    const jugadoresA = teamA.map(sid => {
      const candidato = buscarJugador(sid);
      if (typeof candidato === 'object' && candidato.steamID) return candidato;
      return { steamID: sid, username: sid, mmr: 1000, avatar: null };
    });
    const jugadoresB = teamB.map(sid => {
      const candidato = buscarJugador(sid);
      if (typeof candidato === 'object' && candidato.steamID) return candidato;
      return { steamID: sid, username: sid, mmr: 1000, avatar: null };
    });

    const codigoSala = generarCodigoSala(6);
    const contraseña = contraseñaSala || generarCodigoSala(6);
    const salaId = salaCounter++;
    const nombre = nombreSala || 'Sala VS';

    const sala = {
      salaId,
      codigoSala,
      contraseñaSala: contraseña,
      nombre,
      teamA: jugadoresA,
      teamB: jugadoresB,
      mmrAvgA: jugadoresA.reduce((s, p) => s + (p.mmr || 0), 0) / jugadoresA.length,
      mmrAvgB: jugadoresB.reduce((s, p) => s + (p.mmr || 0), 0) / jugadoresB.length,
      createdAt: ahoraISO(),
      creadoPorAdmin: user.steamID || user.username
    };

    salasCreadas.push(sala);

    io.emit('cola-gratis:update', { cola: safeClone(colaGratis5v5), salas: safeClone(salasCreadas) });
    io.emit('cola-gratis:sala-creada', { sala });

    res.json({ success: true, sala });
  });
});

// Admin: Limpiar salas antiguas (opcional)
app.post('/api/cola-gratis/admin/limpiar-salas', (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: 'No autenticado' });
  obtenerUsuario(req.user.id, (err, user) => {
    if (err || !user || !user.es_admin) return res.status(403).json({ error: 'Acceso denegado' });
    const antes = salasCreadas.length;
    salasCreadas.splice(0, salasCreadas.length);
    io.emit('cola-gratis:update', { cola: safeClone(colaGratis5v5), salas: safeClone(salasCreadas) });
    res.json({ success: true, eliminadas: antes });
  });
});


const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`✓ Servidor iniciado en http://localhost:${PORT}`);
  console.log(`✓ Login Steam: http://localhost:${PORT}/auth/steam`);
  console.log(`✓ Panel Admin: http://localhost:${PORT}/pages/admin.html`);
  console.log(`✓ Recargas: http://localhost:${PORT}/pages/recargas.html`);
});
