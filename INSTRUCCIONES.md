## 🚀 INSTRUCCIONES DE INSTALACIÓN Y USO

### ✅ PASO 1: Instalar Dependencias

Abre PowerShell y ejecuta:

```powershell
cd "c:\Users\USUARIO\Desktop\pagina teffy"
npm install
```

**Esperado:**
- Descarga de paquetes (express, passport, sqlite3, etc.)
- Sin errores rojos

---

### ✅ PASO 2: Iniciar Servidor

```powershell
npm start
```

**Esperado:**
```
✓ Servidor iniciado en http://localhost:3000
✓ Login Steam: http://localhost:3000/auth/steam
✓ Panel Admin: http://localhost:3000/pages/admin.html
✓ Recargas: http://localhost:3000/pages/recargas.html
```

---

### ✅ PASO 3: Pruebas Iniciales

#### **Test 1: Login Steam**
1. Abre `http://localhost:3000`
2. Click en "Iniciar sesión con Steam"
3. Inicia sesión con tu cuenta de Steam
4. Deberías ser redirigido a `/pages/salas.html`

#### **Test 2: Ver Ranking**
- URL: `http://localhost:3000/pages/ranking.html`
- Deberías ver usuarios con MMR, victorias, etc.

#### **Test 3: Panel Admin (TEST SÓLO)**
- Usuario: `Admin_Teffy` (debe loguearse primero con Steam)
- URL: `http://localhost:3000/pages/admin.html`
- Deberías ver:
  - 📋 Tab Recargas (vacío si no hay recargas pendientes)
  - 💳 Tab Agregar Saldo
  - 📊 Tab Estadísticas
  - 👥 Tab Usuarios

#### **Test 4: Sistema de Recargas**
1. Abre: `http://localhost:3000/pages/recargas.html`
2. Ingresa monto S/ 5 o más
3. Ingresa número WSP: `+51987654321`
4. Sube una imagen como QR (cualquier imagen)
5. Click en "Iniciar Recarga"

**Esperado:**
```json
{
  "success": true,
  "message": "Recarga creada. Aguarda confirmación del admin."
}
```

#### **Test 5: Aprobar Recarga (Como Admin)**
1. Accede a panel admin
2. Ve a tab "Recargas"
3. Deberías ver la recarga pendiente
4. Click en "✓" para aprobar
5. El saldo del usuario debe aumentar

#### **Test 6: Agregar Saldo Directo (Como Admin)**
1. Ve a tab "💳 Agregar Saldo"
2. SteamID del usuario: puedes usar uno falso para pruebas
3. Monto: 100
4. Click en "💰 Agregar Saldo"

---

### 📱 TEST CON MÚLTIPLES NAVEGADORES (Simular 2 usuarios)

```powershell
# Terminal 1 (Admin)
# Abre: http://localhost:3000
# Login con Steam Account 1

# Terminal 2 (Usuario Normal)
# Abre otra pestaña incógnito: http://localhost:3000
# Login con Steam Account 2
```

---

### 🛠️ VERIFICAR BASE DE DATOS

Abre PowerShell:

```powershell
cd "c:\Users\USUARIO\Desktop\pagina teffy"

# Ver tamaño de BD
ls feka.db

# Ver contenido (necesitas sqlite3)
sqlite3 feka.db "SELECT * FROM usuarios LIMIT 5;"
```

**Esperado:**
- Archivo `feka.db` debe existir (~50KB)
- Mínimo 3 usuarios admin en tabla

---

### ❌ ERRORES COMUNES Y SOLUCIONES

#### Error 1: "npm: No se reconoce el término"
```
SOLUCIÓN: Instala Node.js desde https://nodejs.org
```

#### Error 2: "Error: EADDRINUSE :::3000"
```powershell
# El puerto 3000 está en uso
netstat -ano | findstr :3000
taskkill /PID <número> /F
npm start
```

#### Error 3: "Cannot find module 'sqlite3'"
```powershell
npm install sqlite3 --save
npm start
```

#### Error 4: "Error en autenticación Steam"
```
SOLUCIÓN: 
- Asegúrate de tener conexión a internet
- Verifica que Steam sea accesible
- Prueba en modo incógnito
```

#### Error 5: "Acceso denegado en panel admin"
```
SOLUCIÓN:
- Verifica que estés logueado
- Tu cuenta debe ser admin (SteamID 76561198000000001, 000000002 o 000000003)
- Abre: http://localhost:3000/api/user para ver datos
```

---

### 📊 VERIFICAR API

Abre navegador y prueba estas URLs:

```
GET http://localhost:3000/api/ranking
GET http://localhost:3000/api/user
GET http://localhost:3000/pages/recargas.html
```

---

### 🎮 FLOW COMPLETO DE USUARIO

1. **Login** → `http://localhost:3000/auth/steam`
2. **Ver Salas** → `http://localhost:3000/pages/salas.html`
3. **Recargar Saldo** → `http://localhost:3000/pages/recargas.html`
4. **Apostar en Sala** → Selecciona equipo + monto
5. **Ver Historial** → `http://localhost:3000/pages/perfil.html`
6. **Ver Ranking** → `http://localhost:3000/pages/ranking.html`

---

### 🎮 FLOW COMPLETO DE ADMIN

1. **Login** → `http://localhost:3000/auth/steam`
2. **Ir a Panel** → `http://localhost:3000/pages/admin.html`
3. **Revisar Recargas** → Tab "Recargas"
4. **Aprobar/Rechazar** → Click botones
5. **Agregar Saldo Manual** → Tab "Agregar Saldo"
6. **Ver Estadísticas** → Tab "Estadísticas"

---

### 💡 TIPS DE DESARROLLO

**Para ver logs en consola:**
```powershell
# Terminal donde corre el servidor mostrará:
✓ Usuario creado: Steam_XXXXXX
✓ Recarga aprobada
✓ Apuesta realizada
```

**Para ver errores en cliente:**
1. Abre navegador
2. F12 (Dev Tools)
3. Console (pestaña)
4. Verás errores/warnings

**Para resetear BD:**
```powershell
rm feka.db
npm start
```

---

### 📞 SOPORTE

Si hay errores:
1. Copia el error exacto
2. Abre Dev Tools (F12)
3. Consola → Copia error
4. Reporta al equipo

---

**LISTA DE CHEQUEO FINAL:**

- ✅ npm install sin errores
- ✅ npm start sin errores
- ✅ http://localhost:3000 carga
- ✅ Login Steam funciona
- ✅ Base de datos creada (feka.db)
- ✅ Pueden ver ranking
- ✅ Sistema de recargas funciona
- ✅ Panel admin accesible (solo admin)
- ✅ Pueden crear apuestas

¡LISTO PARA PRODUCCIÓN! 🚀
