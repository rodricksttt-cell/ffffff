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

  db.run(`
    CREATE TABLE IF NOT EXISTS retiros (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steamID TEXT NOT NULL,
      username TEXT,
      monto REAL NOT NULL,
      moneda TEXT DEFAULT 'PEN',
      monto_soles REAL NOT NULL,
      metodo TEXT,
      cuenta TEXT,
      observacion TEXT,
      estado TEXT DEFAULT 'pendiente',
      admin_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID),
      FOREIGN KEY(admin_id) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS saldo_movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_steamID TEXT NOT NULL,
      admin_steamID TEXT,
      tipo TEXT NOT NULL,
      monto REAL NOT NULL,
      moneda TEXT DEFAULT 'PEN',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(usuario_steamID) REFERENCES usuarios(steamID),
      FOREIGN KEY(admin_steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS donaciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steamID TEXT NOT NULL,
      username TEXT,
      monto REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
    )
  `);

  ['moneda', 'cuenta', 'observacion', 'updated_at'].forEach(column => {
    db.run(`ALTER TABLE retiros ADD COLUMN ${column} TEXT`, (err) => {
      if (err && !err.message.includes('duplicate column')) {
        console.error('Error agregando columna retiros.' + column + ':', err.message);
      }
    });
  });

  db.run(`ALTER TABLE retiros ADD COLUMN monto_soles REAL`, (err) => {
    if (err && !err.message.includes('duplicate column')) {
      console.error('Error agregando columna retiros.monto_soles:', err.message);
    }
  });

  db.run(`
    CREATE TABLE IF NOT EXISTS buzon_mensajes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steamID TEXT NOT NULL,
      tipo TEXT DEFAULT 'aviso',
      titulo TEXT NOT NULL,
      mensaje TEXT NOT NULL,
      leido INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS chat_mensajes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steamID TEXT NOT NULL,
      username TEXT NOT NULL,
      mensaje TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS dnmc_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      steamID TEXT NOT NULL,
      username TEXT,
      pregunta TEXT NOT NULL,
      respuesta TEXT NOT NULL,
      ganadores INTEGER NOT NULL DEFAULT 1,
      premio REAL NOT NULL DEFAULT 0,
      estado TEXT DEFAULT 'activo',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      ended_at DATETIME
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS dnmc_winners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question_id INTEGER NOT NULL,
      steamID TEXT NOT NULL,
      username TEXT,
      premio REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(question_id) REFERENCES dnmc_questions(id),
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS dnmc_answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question_id INTEGER NOT NULL,
      steamID TEXT NOT NULL,
      username TEXT,
      mensaje TEXT,
      correcto INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(question_id) REFERENCES dnmc_questions(id),
      FOREIGN KEY(steamID) REFERENCES usuarios(steamID)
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
    WHERE COALESCE(es_admin, 0) = 0 AND COALESCE(username, '') <> 'developer'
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

        db.run('INSERT INTO saldo_movimientos (usuario_steamID, admin_steamID, tipo, monto, moneda) VALUES (?, ?, "agregado", ?, ?)', [steamID, adminId, monto, moneda || 'PEN'], (err) => {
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
        db.run('INSERT INTO saldo_movimientos (usuario_steamID, admin_steamID, tipo, monto, moneda) VALUES (?, ?, "quitado", ?, "PEN")', [steamID, adminId, amount], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
       });
     });
   });
}

function obtenerSaldoMovimientos(callback) {
  db.all(`
    SELECT
      m.*,
      u.username AS usuario_nombre,
      a.username AS admin_nombre
    FROM saldo_movimientos m
    LEFT JOIN usuarios u ON m.usuario_steamID = u.steamID
    LEFT JOIN usuarios a ON m.admin_steamID = a.steamID
    ORDER BY m.created_at DESC, m.id DESC
    LIMIT 100
  `, callback);
}

function registrarDonacion(steamID, username, monto, callback) {
  const amount = Number(monto || 0);
  if (!steamID || !amount || amount <= 0) return callback(new Error('Donación inválida'));
  db.run(
    'INSERT INTO donaciones (steamID, username, monto) VALUES (?, ?, ?)',
    [steamID, username || steamID, amount],
    callback
  );
}

function obtenerTotalDonado(callback) {
  db.get('SELECT COALESCE(SUM(monto), 0) AS total FROM donaciones', callback);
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

function crearRetiro(steamID, username, monto, moneda, metodo, cuenta, observacion, callback) {
  const montoNumero = Number(monto);
  const monedaFinal = moneda || 'PEN';
  const tasas = { PEN: 1, ARS: 0.00237, USD: 3.40 };
  const tasa = tasas[monedaFinal] || 1;
  const montoSoles = montoNumero / tasa;

  if (!steamID) return callback(new Error('SteamID requerido'));
  if (!montoNumero || montoNumero <= 0) return callback(new Error('Monto inválido'));
  if (!metodo) return callback(new Error('Método de pago requerido'));
  if (!cuenta || !cuenta.trim()) return callback(new Error('Número o cuenta requerida'));
  if (montoSoles <= 0) return callback(new Error('Monto inválido'));

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);

    db.get('SELECT steamID, saldo FROM usuarios WHERE steamID = ?', [steamID], (err, user) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!user) return db.run('ROLLBACK', () => callback(new Error('Usuario no encontrado')));
      if ((user.saldo || 0) < montoSoles) return db.run('ROLLBACK', () => callback(new Error('Saldo insuficiente')));

      db.run('UPDATE usuarios SET saldo = saldo - ? WHERE steamID = ?', [montoSoles, steamID], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));

        db.run(
          'INSERT INTO retiros (steamID, username, monto, moneda, monto_soles, metodo, cuenta, observacion, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, "pendiente")',
          [steamID, username || '', montoNumero, monedaFinal, montoSoles, metodo, cuenta.trim(), observacion || ''],
          (err) => {
            if (err) return db.run('ROLLBACK', () => callback(err));
            db.run('COMMIT', callback);
          }
        );
      });
    });
  });
}

function obtenerRetirosPendientes(callback) {
  db.all(`SELECT r.*, u.username as nombre_usuario, u.wsp_numero FROM retiros r LEFT JOIN usuarios u ON r.steamID = u.steamID WHERE r.estado = 'pendiente' ORDER BY r.created_at DESC`, callback);
}

function aprobarRetiro(retiroId, adminId, callback) {
  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);

    db.get('SELECT * FROM retiros WHERE id = ?', [retiroId], (err, retiro) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!retiro) return db.run('ROLLBACK', () => callback(new Error('Retiro no encontrado')));
      if (retiro.estado === 'aprobado') return db.run('COMMIT', callback);

      const simbolo = { PEN: 'S/', ARS: '$', USD: 'US$' }[retiro.moneda] || 'S/';
      const titulo = 'Retiro aprobado';
      const mensaje = `Tu retiro de ${simbolo} ${Number(retiro.monto || 0).toFixed(2)} fue aprobado. Método: ${retiro.metodo || 'N/A'} - Cuenta/Número: ${retiro.cuenta || 'N/A'}. Fecha de aprobación: ${new Date().toLocaleString()}.`;

      db.run('UPDATE retiros SET estado = "aprobado", admin_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [adminId, retiroId], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));

        db.run(
          'INSERT INTO buzon_mensajes (steamID, tipo, titulo, mensaje) VALUES (?, "retiro_aprobado", ?, ?)',
          [retiro.steamID, titulo, mensaje],
          (err) => {
            if (err) return db.run('ROLLBACK', () => callback(err));
            db.run('COMMIT', callback);
          }
        );
      });
    });
  });
}

function obtenerBuzonUsuario(steamID, callback) {
  db.all('SELECT * FROM buzon_mensajes WHERE steamID = ? ORDER BY created_at DESC, id DESC', [steamID], callback);
}

function obtenerBuzonNoLeidoCount(steamID, callback) {
  db.get('SELECT COUNT(*) as count FROM buzon_mensajes WHERE steamID = ? AND leido = 0', [steamID], callback);
}

function marcarBuzonLeido(steamID, callback) {
  db.run('UPDATE buzon_mensajes SET leido = 1 WHERE steamID = ? AND leido = 0', [steamID], callback);
}

function crearChatMensaje(steamID, username, mensaje, callback) {
  if (!steamID) return callback(new Error('SteamID requerido'));
  if (!mensaje || !mensaje.trim()) return callback(new Error('Mensaje vacío'));
  const texto = mensaje.trim().slice(0, 280);
  db.run(
    'INSERT INTO chat_mensajes (steamID, username, mensaje) VALUES (?, ?, ?)',
    [steamID, username || steamID, texto],
    callback
  );
}

function obtenerChatMensajes(callback) {
  db.all(
    `SELECT c.id, c.steamID, c.username, u.avatar AS avatar, c.mensaje, c.created_at
     FROM chat_mensajes c
     LEFT JOIN usuarios u ON c.steamID = u.steamID
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT 80`,
    callback
  );
}

function crearDnmcPregunta(steamID, username, pregunta, respuesta, ganadores, premio, callback) {
  const winners = Math.max(1, Math.min(10, Number(ganadores || 1)));
  const prize = Math.max(0, Number(premio || 0));
  if (!pregunta || !pregunta.trim()) return callback(new Error('Pregunta requerida'));
  if (!respuesta || !respuesta.trim()) return callback(new Error('Respuesta requerida'));
  if (prize <= 0) return callback(new Error('Premio inválido'));

  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);
    db.run('UPDATE dnmc_questions SET estado = "finalizada", ended_at = CURRENT_TIMESTAMP WHERE estado = "activo"', (err) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      db.run(
        'INSERT INTO dnmc_questions (steamID, username, pregunta, respuesta, ganadores, premio, estado) VALUES (?, ?, ?, ?, ?, ?, "activo")',
        [steamID, username || steamID, pregunta.trim(), respuesta.trim(), winners, prize],
        function(err) {
          if (err) return db.run('ROLLBACK', () => callback(err));
          const questionId = this.lastID;
          db.run('COMMIT', (err) => callback(err, { id: questionId, ganadores: winners, premio: prize }));
        }
      );
    });
  });
}

function obtenerPreguntaDnmcActiva(callback) {
  db.get(
    `SELECT id, steamID, username, pregunta, ganadores, premio, created_at
     FROM dnmc_questions
     WHERE estado = 'activo'
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    callback
  );
}

function obtenerGanadoresDnmc(questionId, callback) {
  db.all('SELECT * FROM dnmc_winners WHERE question_id = ? ORDER BY created_at ASC, id ASC', [questionId], callback);
}

function obtenerTotalDineroDnmc(callback) {
  db.get(`
    SELECT
      COALESCE(SUM(premio * ganadores), 0) AS total_premios,
      COALESCE((SELECT SUM(premio) FROM dnmc_winners), 0) AS total_pagado
    FROM dnmc_questions
  `, callback);
}

function responderDnmcPregunta(questionId, steamID, username, mensaje, callback) {
  if (!questionId || !steamID || !mensaje || !mensaje.trim()) return callback(new Error('Datos inválidos'));
  const respuestaUsuario = normalizarTexto(mensaje);

  db.get('SELECT * FROM dnmc_questions WHERE id = ? AND estado = "activo"', [questionId], (err, question) => {
    if (err) return callback(err);
    if (!question) return callback(null, { ganador: false, motivo: 'No hay pregunta activa' });

    db.get('SELECT * FROM dnmc_winners WHERE question_id = ? AND steamID = ?', [questionId, steamID], (err, winner) => {
      if (err) return callback(err);
      if (winner) return callback(null, { ganador: false, motivo: 'Ya ganaste este dnmc' });

      db.get('SELECT COUNT(*) as count FROM dnmc_winners WHERE question_id = ?', [questionId], (err, row) => {
        if (err) return callback(err);
        const ganadoresActuales = row?.count || 0;
        if (ganadoresActuales >= question.ganadores) {
          db.run('UPDATE dnmc_questions SET estado = "finalizada", ended_at = CURRENT_TIMESTAMP WHERE id = ?', [questionId], () => {});
          return callback(null, { ganador: false, motivo: 'Se completaron los ganadores' });
        }

        db.run('INSERT INTO dnmc_answers (question_id, steamID, username, mensaje, correcto) VALUES (?, ?, ?, ?, ?)', [questionId, steamID, username || steamID, mensaje.trim().slice(0, 280), respuestaUsuario === normalizarTexto(question.respuesta) ? 1 : 0], (err) => {
          if (err) return callback(err);
          if (respuestaUsuario !== normalizarTexto(question.respuesta)) {
            return callback(null, { ganador: false, motivo: 'Respuesta incorrecta' });
          }

          db.run('BEGIN TRANSACTION', (err) => {
            if (err) return callback(err);
            db.run('INSERT INTO dnmc_winners (question_id, steamID, username, premio) VALUES (?, ?, ?, ?)', [questionId, steamID, username || steamID, question.premio], (err) => {
              if (err) return db.run('ROLLBACK', () => callback(err));
              db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [question.premio, steamID], (err) => {
                if (err) return db.run('ROLLBACK', () => callback(err));
                db.get('SELECT COUNT(*) as count FROM dnmc_winners WHERE question_id = ?', [questionId], (err, remainingRow) => {
                  if (err) return db.run('ROLLBACK', () => callback(err));
                  const restantes = Math.max(0, question.ganadores - (remainingRow?.count || 0));
                  const finalizarPregunta = () => {
                    if (restantes <= 0) {
                      db.run('UPDATE dnmc_questions SET estado = "finalizada", ended_at = CURRENT_TIMESTAMP WHERE id = ?', [questionId], (err) => {
                        if (err) return db.run('ROLLBACK', () => callback(err));
                        db.run('COMMIT', (err) => {
                          if (err) return callback(err);
                          callback(null, { ganador: true, premio: question.premio, restantes, mensaje: 'Ganaste S/ ' + Number(question.premio).toFixed(2) });
                        });
                      });
                    } else {
                      db.run('COMMIT', (err) => {
                        if (err) return callback(err);
                        db.run('INSERT INTO chat_mensajes (steamID, username, mensaje) VALUES (?, ?, ?)', [question.steamID, 'DNMC', 'DNMC: ' + (username || steamID) + ' ganó S/ ' + Number(question.premio).toFixed(2) + ' respondiendo la pregunta'], () => {});
                        callback(null, { ganador: true, premio: question.premio, restantes, mensaje: 'Ganaste S/ ' + Number(question.premio).toFixed(2) });
                      });
                    }
                  };
                  finalizarPregunta();
                });
              });
            });
          });
        });
      });
    });
  });
}

function normalizarTexto(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function rechazarRetiro(retiroId, adminId, callback) {
  db.run('BEGIN TRANSACTION', (err) => {
    if (err) return callback(err);

    db.get('SELECT * FROM retiros WHERE id = ?', [retiroId], (err, retiro) => {
      if (err) return db.run('ROLLBACK', () => callback(err));
      if (!retiro) return db.run('ROLLBACK', () => callback(new Error('Retiro no encontrado')));

      db.run('UPDATE retiros SET estado = "rechazado", admin_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [adminId, retiroId], (err) => {
        if (err) return db.run('ROLLBACK', () => callback(err));

        db.run('UPDATE usuarios SET saldo = saldo + ? WHERE steamID = ?', [retiro.monto_soles, retiro.steamID], (err) => {
          if (err) return db.run('ROLLBACK', () => callback(err));
          db.run('COMMIT', callback);
        });
      });
    });
  });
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
  obtenerSaldoMovimientos,
  registrarDonacion,
  obtenerTotalDonado,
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
  quitarMMRAdmin,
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
};
