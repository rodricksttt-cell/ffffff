const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'feka.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error('Error abriendo BD:', err);
  else {
    console.log('Base de datos conectada');
    // Aumentar el límite de tamaño para almacenar imágenes grandes
    db.run('PRAGMA max_length = 100000000', (err) => {
      if (err) console.error('Error configurando PRAGMA max_length:', err);
      else console.log('✓ Límite de tamaño de BD aumentado para imágenes');
    });
  }
});

// Crear tablas
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      steamID TEXT PRIMARY KEY,
      username TEXT,
      mmr INTEGER DEFAULT 1000,
      wins INTEGER DEFAULT 0,
      losses INTEGER DEFAULT 0,
      rank TEXT DEFAULT 'Bronce',
      roles TEXT DEFAULT 'carry,mid,offlane,soft4,hard5',
      saldo REAL DEFAULT 0,
      banned_until DATETIME,
      banned_permanent INTEGER DEFAULT 0,
      wsp_numero TEXT,
      qr_banca_movil TEXT,
      avatar TEXT,
      es_admin INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`ALTER TABLE usuarios ADD COLUMN roles TEXT DEFAULT 'carry,mid,offlane,soft4,hard5'`, (err) => {
    if (err && !err.message.includes('duplicate column')) {
      console.error('Error agregando columna roles:', err.message);
    }
  });

db.run(`ALTER TABLE usuarios ADD COLUMN avatar TEXT`, (err) => {
    if (err && !err.message.includes('duplicate column')) {
      console.error('Error agregando columna avatar:', err.message);
    }
  });

  db.run(`ALTER TABLE recargas ADD COLUMN moneda TEXT DEFAULT 'PEN'`, (err) => {
    if (err && !err.message.includes('duplicate column')) {
      console.error('Error agregando columna moneda:', err.message);
    }
  });

  db.run(`
     CREATE TABLE IF NOT EXISTS recargas (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       steamID TEXT,
       monto REAL NOT NULL,
       moneda TEXT DEFAULT 'PEN',
       estado TEXT DEFAULT 'pendiente',
       comprobante_url TEXT,
       admin_id TEXT,
       created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
       updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
       FOREIGN KEY(steamID) REFERENCES usuarios(steamID),
       FOREIGN KEY(admin_id) REFERENCES usuarios(steamID)
     )
   `);

  db.run(`
    CREATE TABLE IF NOT EXISTS apuestas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steamID TEXT NOT NULL,
      sala_id INTEGER,
      equipo INTEGER,
      monto REAL NOT NULL,
      cuota REAL NOT NULL,
      ganancia_potencial REAL,
      estado TEXT DEFAULT 'pendiente',
      resultado TEXT,
      ganancia_final REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS partidas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      winner_steamID TEXT,
      loser_steamID TEXT,
      mmr_change INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(winner_steamID) REFERENCES usuarios(steamID),
      FOREIGN KEY(loser_steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS resultados (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sala_id INTEGER,
      steamID TEXT,
      equipo TEXT,
      file_name TEXT,
      file_data TEXT,
      estado TEXT DEFAULT 'pendiente',
      aprobado_por TEXT,
      equipo_ganador TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS slider_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_name TEXT,
      file_data TEXT,
      orden INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS reportes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reportado_steamID TEXT NOT NULL,
      reportante_steamID TEXT NOT NULL,
      tipo TEXT NOT NULL,
      descripcion TEXT,
      estado TEXT DEFAULT 'pendiente',
      creado_por_admin TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(reportado_steamID) REFERENCES usuarios(steamID),
      FOREIGN KEY(reportante_steamID) REFERENCES usuarios(steamID)
    )
  `);

});

// Lista de SteamIDs de administradores
const ADMIN_STEAM_IDS = [
  '76561198129594897',  // Añade aquí los SteamIDs de los admins
  '76561198168575738'
];

// Insertar admins por defecto
db.get("SELECT COUNT(*) as count FROM usuarios WHERE es_admin = 1", (err, row) => {
  if (!err && row && row.count === 0) {
    const admins = [
      { steamID: '76561198129594897', username: 'teffy' },
      { steamID: '76561198168575738', username: 'admin2' }
    ];
    admins.forEach(a => {
      db.run(
        'INSERT OR IGNORE INTO usuarios (steamID, username, es_admin, mmr, saldo) VALUES (?, ?, 1, 5000, 999999)',
        [a.steamID, a.username],
        (err) => { if (!err) console.log(`✓ Admin creado: ${a.username}`); }
      );
    });
  }
});

// Actualizar todos los admins de la lista
ADMIN_STEAM_IDS.forEach(steamID => {
  db.run(
    'UPDATE usuarios SET es_admin = 1 WHERE steamID = ?',
    [steamID],
    (err) => { 
      if (!err) console.log('✓ Admin actualizado: ' + steamID); 
    }
  );
});

// Funciones exportadas
function crearOActualizarUsuario(steamID, username, avatar, callback) {
  const avatarData = avatar || null;
  db.get('SELECT * FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
    if (err) return callback(err);
    const isAdmin = ADMIN_STEAM_IDS.includes(steamID) ? 1 : 0;
    if (!row) {
      db.run(
        'INSERT INTO usuarios (steamID, username, saldo, es_admin, avatar) VALUES (?, ?, 0, ?, ?)',
        [steamID, username, isAdmin, avatarData],
        (err) => {
          if (err) return callback(err);
          db.get('SELECT * FROM usuarios WHERE steamID = ?', [steamID], callback);
        }
      );
    } else {
      if (isAdmin) {
        db.run('UPDATE usuarios SET es_admin = 1 WHERE steamID = ?', [steamID], (err) => {
          if (err) return callback(err);
          db.get('SELECT * FROM usuarios WHERE steamID = ?', [steamID], callback);
        });
      } else {
        callback(null, row);
      }
    }
  });
}

function obtenerUsuario(steamID, callback) {
  db.get('SELECT * FROM usuarios WHERE steamID = ?', [steamID], callback);
}

function obtenerRanking(callback) {
  db.all(`SELECT steamID, username, mmr, wins, losses, rank, avatar,
    COALESCE((SELECT SUM(mm.mmr_change) FROM partidas mm WHERE mm.winner_steamID = usuarios.steamID AND strftime('%Y-%m', mm.created_at) = strftime('%Y-%m', 'now')), 0) as mmr_mes
    FROM usuarios
    ORDER BY mmr DESC LIMIT 100`, callback);
}

function actualizarMMR(winnerID, loserID, mmrGanancia, callback) {
  const mmrPerdida = -mmrGanancia;
  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.run(`UPDATE usuarios SET mmr = mmr + ?, wins = wins + 1, updated_at = CURRENT_TIMESTAMP WHERE steamID = ?`, [mmrGanancia, winnerID], (err) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      db.run(`UPDATE usuarios SET mmr = mmr + ?, losses = losses + 1, updated_at = CURRENT_TIMESTAMP WHERE steamID = ?`, [mmrPerdida, loserID], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run(`INSERT INTO partidas (winner_steamID, loser_steamID, mmr_change) VALUES (?, ?, ?)`, [winnerID, loserID, mmrGanancia], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
}

function calcularRango(mmr) {
  if (mmr >= 2000) return 'Diamante';
  if (mmr >= 1500) return 'Platino';
  if (mmr >= 1200) return 'Oro';
  if (mmr >= 900) return 'Plata';
  if (mmr >= 600) return 'Bronce';
  return 'Madera';
}

// Recargas
function crearRecarga(steamID, monto, moneda, callback) {
  const symbols = { PEN: 1, ARS: 0.0041, USD: 3.75 };
  const minSoles = 5;
  const minEnMoneda = minSoles / (symbols[moneda] || 1);
  if (monto < minEnMoneda) return callback(new Error(`Mínimo ${minEnMoneda.toFixed(2)}`));
  const currency = moneda || 'PEN';
  db.run('INSERT INTO recargas (steamID, monto, moneda, estado) VALUES (?, ?, ?, "pendiente")', [steamID, monto, currency], callback);
}

function obtenerRecargasPendientes(callback) {
  db.all(`SELECT r.*, u.username, u.wsp_numero, u.qr_banca_movil FROM recargas r JOIN usuarios u ON r.steamID = u.steamID WHERE r.estado = 'pendiente' ORDER BY r.created_at DESC`, callback);
}

function aprobarRecarga(recargaId, adminId, callback) {
  db.get('SELECT * FROM recargas WHERE id = ?', [recargaId], (err, recarga) => {
    if (err) return callback(err);
    if (!recarga) return callback(new Error('Recarga no encontrada'));
    db.run('BEGIN TRANSACTION', (err) => {
      if (err) return callback(err);
      db.run('UPDATE recargas SET estado = "aprobada", admin_id = ? WHERE id = ?', [adminId, recargaId], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [recarga.monto, recarga.steamID], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
}

function rechazarRecarga(recargaId, callback) {
  db.run('UPDATE recargas SET estado = "rechazada" WHERE id = ?', [recargaId], callback);
}

// Apuestas
function crearApuesta(steamID, salaId, equipo, monto, cuota, callback) {
  if (monto < 3) return callback(new Error('Mínimo S/ 3'));
  const ganancia = monto * cuota;
  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.get('SELECT saldo FROM usuarios WHERE steamID = ?', [steamID], (err, user) => {
      if (err || !user || user.saldo < monto) return db.run('ROLLBACK', () => callback(new Error('Saldo insuficiente')));
      db.run(`INSERT INTO apuestas (steamID, sala_id, equipo, monto, cuota, ganancia_potencial, estado) VALUES (?, ?, ?, ?, ?, ?, 'pendiente')`, [steamID, salaId, equipo, monto, cuota, ganancia], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run('UPDATE usuarios SET saldo = saldo - ? WHERE steamID = ?', [monto, steamID], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
}

function obtenerApuestasUsuario(steamID, callback) {
  db.all('SELECT * FROM apuestas WHERE steamID = ? ORDER BY created_at DESC', [steamID], callback);
}

function actualizarApuesta(apuestaId, resultado, ganancia, callback) {
  db.get('SELECT steamID FROM apuestas WHERE id = ?', [apuestaId], (err, apuesta) => {
    if (err || !apuesta) return callback(err || new Error('Apuesta no encontrada'));
    db.run('BEGIN TRANSACTION', (err) => {
      if (err) return callback(err);
      db.run('UPDATE apuestas SET estado = "finalizada", resultado = ?, ganancia_final = ? WHERE id = ?', [resultado, ganancia, apuestaId], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        if (ganancia > 0) {
          db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [ganancia, apuesta.steamID], (err) => {
            if (err) return db.run('ROLLBACK', () => callback(err));
            db.run('COMMIT', callback);
          });
        } else {
          db.run('COMMIT', callback);
        }
      });
    });
  });
}

// Admin agregar saldo
function agregarSaldoAdmin(steamID, monto, adminId, moneda, callback) {
  if (typeof moneda === 'function') { callback = moneda; moneda = 'PEN'; }
  if (!steamID) return callback(new Error('SteamID requerido'));
  if (monto <= 0) return callback(new Error('Monto inválido'));

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);

    db.get('SELECT steamID FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!row) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));

      db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [monto, steamID], function(err) {
        if (err) return db.run('ROLLBACK', () => callback(err));
        if (this.changes === 0) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));

        db.run('INSERT INTO recargas (steamID, monto, moneda, estado, admin_id) VALUES (?, ?, ?, "aprobada", ?)', [steamID, monto, moneda || 'PEN', adminId], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
}

// Ban user (permanent or temporary)
function banUser(steamID, type, durationMinutes, adminId, callback) {
  if (!steamID) return callback(new Error('SteamID requerido'));
  const now = new Date();
  let banned_until = null;
  let banned_permanent = 0;
  if (type === 'permanent') banned_permanent = 1;
  else if (type === 'temporary') {
    const ms = (Number(durationMinutes) || 0) * 60000;
    banned_until = new Date(now.getTime() + ms).toISOString();
  }

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.get('SELECT steamID FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!row) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));

      db.run('UPDATE usuarios SET banned_until = ?, banned_permanent = ? WHERE steamID = ?', [banned_until, banned_permanent, steamID], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run('COMMIT', callback);
      });
    });
  });
}

function unbanUser(steamID, adminId, callback) {
  if (!steamID) return callback(new Error('SteamID requerido'));
  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.get('SELECT steamID FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!row) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));
      db.run('UPDATE usuarios SET banned_until = NULL, banned_permanent = 0 WHERE steamID = ?', [steamID], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run('COMMIT', callback);
      });
    });
  });
}

// Quitar saldo por admin
function quitarSaldoAdmin(steamID, monto, adminId, callback) {
  const amount = Number(monto);
  if (!steamID) return callback(new Error('SteamID requerido'));
  if (!amount || amount <= 0) return callback(new Error('Monto inválido'));

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.get('SELECT saldo FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!row) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));
      if ((row.saldo || 0) < amount) return db.run('ROLLBACK', () => callback(new Error('Saldo insuficiente')));

      db.run('UPDATE usuarios SET saldo = saldo - ? WHERE steamID = ?', [amount, steamID], function(err) {
        if (err) return db.run('ROLLBACK', () => callback(err));
        // Log action in partidas table as admin action with mmr_change 0
        db.run('INSERT INTO partidas (winner_steamID, loser_steamID, mmr_change) VALUES (?, ?, 0)', [adminId, steamID], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
db.run('COMMIT', callback);
         });
       });
     });
   });
}

function agregarMMRAdmin(steamID, mmr, adminId, callback) {
  if (!steamID) return callback(new Error('SteamID requerido'));
  if (!mmr || mmr <= 0) return callback(new Error('MMR inválido'));

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.get('SELECT steamID FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!row) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));
      db.run('UPDATE usuarios SET mmr = mmr + ?, updated_at = CURRENT_TIMESTAMP WHERE steamID = ?', [mmr, steamID], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run('INSERT INTO partidas (winner_steamID, loser_steamID, mmr_change) VALUES (?, ?, ?)', [adminId, steamID, mmr], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
}

function quitarMMRAdmin(steamID, mmr, adminId, callback) {
  if (!steamID) return callback(new Error('SteamID requerido'));
  if (!mmr || mmr <= 0) return callback(new Error('MMR inválido'));

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.get('SELECT steamID, mmr FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!row) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));
      if ((row.mmr || 0) < mmr) return db.run('ROLLBACK', () => callback(new Error('MMR insuficiente')));
      db.run('UPDATE usuarios SET mmr = mmr - ?, updated_at = CURRENT_TIMESTAMP WHERE steamID = ?', [mmr, steamID], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));
        db.run('INSERT INTO partidas (winner_steamID, loser_steamID, mmr_change) VALUES (?, ?, ?)', [adminId, steamID, -mmr], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
}

function guardarResultado(salaId, steamID, equipo, fileName, fileData, callback) {
  db.run(
    'INSERT INTO resultados (sala_id, steamID, equipo, file_name, file_data) VALUES (?, ?, ?, ?, ?)',
    [salaId, steamID, equipo, fileName, fileData],
    callback
  );
}

function obtenerResultadosPendientes(callback) {
  db.all(
    `SELECT r.*, u.username FROM resultados r JOIN usuarios u ON r.steamID = u.steamID WHERE r.estado = 'pendiente' ORDER BY r.created_at DESC`,
    callback
  );
}

function aprobarResultado(resultId, winningTeam, adminId, callback) {
  db.run(
    'UPDATE resultados SET estado = "aprobada", aprobado_por = ?, equipo_ganador = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [adminId, winningTeam, resultId],
    callback
  );
}

function rechazarResultado(resultId, adminId, callback) {
  db.run(
    'UPDATE resultados SET estado = "rechazada", aprobado_por = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [adminId, resultId],
    callback
  );
}

function guardarSliderImage(fileName, fileData, callback) {
  db.run(
    'INSERT INTO slider_images (file_name, file_data, orden) VALUES (?, ?, (SELECT IFNULL(MAX(orden), 0) + 1 FROM slider_images))',
    [fileName, fileData],
    callback
  );
}

function obtenerSliderImages(callback) {
  db.all('SELECT id, file_name, file_data FROM slider_images ORDER BY orden ASC', callback);
}

function eliminarSliderImage(imageId, callback) {
  db.run('DELETE FROM slider_images WHERE id = ?', [imageId], callback);
}

function actualizarSliderImageName(imageId, newName, callback) {
  db.run('UPDATE slider_images SET file_name = ? WHERE id = ?', [newName, imageId], callback);
}

function setAdminSteamID(steamID, callback) {
  db.run('INSERT OR IGNORE INTO usuarios (steamID, username, saldo, es_admin) VALUES (?, ?, 0, 1)', [steamID, steamID], (err) => {
    if (err) return callback(err);
    db.run('UPDATE usuarios SET es_admin = 1 WHERE steamID = ?', [steamID], function(err) {
      if (err) return callback(err);
      callback(null);
    });
  });
}

// Reportes
function crearReporte(reportadoSteamID, reportanteSteamID, tipo, descripcion, callback) {
  db.run(
    'INSERT INTO reportes (reportado_steamID, reportante_steamID, tipo, descripcion, estado) VALUES (?, ?, ?, ?, "pendiente")',
    [reportadoSteamID, reportanteSteamID, tipo, descripcion || null],
    callback
  );
}

function obtenerReportesPendientes(callback) {
  db.all(`
    SELECT r.*, 
           u1.username as reportado_nombre,
           u2.username as reportante_nombre
    FROM reportes r 
    JOIN usuarios u1 ON r.reportado_steamID = u1.steamID 
    JOIN usuarios u2 ON r.reportante_steamID = u2.steamID 
    WHERE r.estado = 'pendiente' 
    ORDER BY r.created_at DESC
  `, callback);
}

function aprobarReporte(reporteId, adminId, callback) {
  db.run(
    'UPDATE reportes SET estado = "aprobada", creado_por_admin = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [adminId, reporteId],
    callback
  );
}

function rechazarReporte(reporteId, adminId, callback) {
  db.run(
    'UPDATE reportes SET estado = "rechazada", creado_por_admin = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [adminId, reporteId],
    callback
  );
}

function obtenerRolesUsuario(steamID, callback) {
  db.get('SELECT roles FROM usuarios WHERE steamID = ?', [steamID], (err, row) => {
    if (err) return callback(err);
    const roles = row && row.roles ? row.roles.split(',').slice(0, 5) : ['carry', 'mid', 'offlane', 'soft4', 'hard5'];
    callback(null, roles);
  });
}

function actualizarRolesUsuario(steamID, rolesArray, callback) {
  const rolesStr = Array.isArray(rolesArray) ? rolesArray.slice(0, 5).join(',') : String(rolesArray || '');
  db.run('UPDATE usuarios SET roles = ? WHERE steamID = ?', [rolesStr, steamID], callback);
}

module.exports = {
  db,
  crearOActualizarUsuario,
  obtenerUsuario,
  obtenerRanking,
  actualizarMMR,
  calcularRango,
  crearRecarga,
  obtenerRecargasPendientes,
  aprobarRecarga,
  rechazarRecarga,
  crearApuesta,
  obtenerApuestasUsuario,
  actualizarApuesta,
  agregarSaldoAdmin,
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
  agregarMMRAdmin,
  quitarMMRAdmin
};
