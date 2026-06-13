# TODO — MATCH-SALAS (Matchmaking Mixta Liga)

- [ ] 1) Revisar/ajustar la estructura actual de `salas` en `server.js` para soportar cola, state del match, ready flags, equipos y timers.
- [ ] 2) Implementar lógica: límite 20, ventana de 2 min, y fase de 15s cuando haya 10 LISTO.
- [ ] 3) Crear endpoints backend: join, set-ready, get-state, reset/cancel match, y endpoints para admin con código+contraseña.
- [ ] 4) Implementar cálculo MMR promedio y dispersión equilibrada en 2 equipos de 5.
- [ ] 5) Actualizar `pages/salas.html` + JS para mostrar pantallas (LISTO, temporizadores, equipos) y para mostrar “foto clickable” que abre perfil.
- [ ] 6) Actualizar `pages/admin.html`: sección de “buscando vs” + formulario de entrar por código/contraseña + vista de equipos/jugadores.
- [ ] 7) Conectar click sobre foto en ambos lados (jugador y admin) para mostrar perfil.
- [ ] 8) Probar en local: 10 listos -> 15s -> cancel o armar equipos -> admin entra y ve fotos clicables.

