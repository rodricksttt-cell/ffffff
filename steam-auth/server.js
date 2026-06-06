const express = require('express');
const session = require('express-session');
const passport = require('passport');
const SteamStrategy = require('passport-steam').Strategy;
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Configuración mínima
const PORT = 3000;
const STEAM_API_KEY = process.env.STEAM_API_KEY || '';

if (!STEAM_API_KEY) {
  console.warn('Advertencia: No se encontró STEAM_API_KEY en variables de entorno. Algunas características pueden no funcionar correctamente.');
}

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((obj, done) => done(null, obj));

const steamOptions = {
  returnURL: 'http://matchdota.com/auth/steam/return',
  realm: 'http://matchdota.com/'
};
if (STEAM_API_KEY) {
  steamOptions.apiKey = AOD6219F43DD8717EB634CBE8E91F5D4;
}


passport.use(new SteamStrategy(steamOptions, function(identifier, profile, done) {
  // profile contiene displayName y id (SteamID)
  process.nextTick(function () {
    profile.identifier = identifier;
    return done(null, profile);
  });
}));

const app = express();

app.use(session({
  secret: 'cambia-esta-clave-en-produccion',
  resave: false,
  saveUninitialized: true
}));
app.use(passport.initialize());
app.use(passport.session());

// servir archivos estáticos (index.html)
app.use(express.static(path.join(__dirname, 'public')));

// Rutas de autenticación
app.get('/auth/steam', passport.authenticate('steam'));

app.get('/auth/steam/return',
  passport.authenticate('steam', { failureRedirect: '/' }),
  (req, res) => {
    // Successful authentication, redirect home.
    res.redirect('/');
  }
);

// Ruta simple para obtener usuario autenticado
app.get('/api/user', (req, res) => {
  if (!req.isAuthenticated() || !req.user) return res.json(null);
  // passport-steam profile: { id, displayName, _json, ... }
  const user = {
    displayName: req.user.displayName || null,
    steamID: req.user.id || (req.user._json && req.user._json.steamid) || null
  };
  res.json(user);
});

// Logout
app.get('/logout', (req, res) => {
  req.logout(() => {
    res.redirect('/');
  });
});

app.listen(PORT, () => {
  console.log(`Servidor iniciado en http://localhost:${PORT}`);
  console.log(`Iniciar login Steam: http://localhost:${PORT}/auth/steam`);
});
