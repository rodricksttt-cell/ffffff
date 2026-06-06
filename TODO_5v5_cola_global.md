# TODO — Cola global 5v5 competitiva (Socket.io)

## Objetivo
Reemplazar el sistema actual de “salas” por una **cola global 5v5** en la **página principal** (sección Salas) con **Socket.io**.

## Checklist
- [ ] 1) Backend (`server.js`): crear estructuras en memoria
  - [ ] `colaGlobal` con {steamID, username, mmr, avatar, joinedAt, entradaCobro}
  - [ ] `activeMatches` con {matchId, codigoSala, contraseñaSala, teamA, teamB}
- [ ] 2) Backend: endpoints
  - [ ] `POST /api/queue/enter` (entra a cola; guarda MMR; descuenta saldo)
  - [ ] `POST /api/queue/leave` (sale de cola; reembolsa si aplica)
- [ ] 3) Backend: matchmaking automático
  - [ ] cada pocos segundos (setInterval/tick) evaluar si hay suficientes jugadores
  - [ ] seleccionar 10 con MMR similar
  - [ ] formar 2 equipos 5v5 equilibrando MMR total
  - [ ] generar `codigoSala` + `contraseñaSala` únicos
  - [ ] remover de colaGlobal
- [ ] 4) Backend: Socket.io
  - [ ] inicializar `io`
  - [ ] trackear conectados
  - [ ] emitir `queue:update` (cola, tiempo estimado, juegos activos, conectados)
  - [ ] emitir `queue:matchCreated` para jugadores del match
- [ ] 5) Frontend (`index.html`): UI nueva “cola 5v5” en la sección Salas
  - [ ] Panel izquierdo: botón “Entrar en cola” + métricas
  - [ ] Panel derecho: lista de cola con avatar/nombre/MMR/tiempo esperando
- [ ] 6) Frontend: integrar Socket.io
  - [ ] renderizar usando `queue:update`
  - [ ] al recibir `queue:matchCreated`, redirigir/mostrar credenciales de sala
- [ ] 7) Eliminación/limpieza
  - [ ] quitar/ignorar la lógica vieja de cards de salas en la sección “Salas Activas”
- [ ] 8) Pruebas locales
  - [ ] 10 usuarios entran: se arma match y desaparecen de la lista
  - [ ] panel se actualiza en tiempo real

