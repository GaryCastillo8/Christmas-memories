# FIRE SPACE — RECUERDOS DE NAVIDAD

Una experiencia navideña privada para el equipo de **Fire Space**: integrantes, un árbol colectivo, cartas especiales y un cierre lleno de cariño.

El proyecto es **HTML, CSS y JavaScript puro** (sin build, sin framework pesado) con **Supabase** como base de datos, almacenamiento y capa segura de validación. Se publica como un sitio estático normal.

---

## 0. Cómo verlo en tu computadora (importante)

**No abras `index.html` con doble clic.** Chrome bloquea los módulos JavaScript cuando una página se abre como archivo local (`file://`); por eso el sitio se veía vacío o sin contenido interactivo.

Tienes dos opciones:

1. **Vista previa local (recomendada ahora):** haz doble clic en **`OPEN-PREVIEW.cmd`** dentro de la carpeta del proyecto. Se abrirá una ventana con el servidor local y el navegador irá automáticamente a:
   - `http://127.0.0.1:8123/index.html?preview=1`
   - Estudio: `http://127.0.0.1:8123/admin.html?preview=1`
   - Código de demostración: `FIRE-DEMO-2026`
   - Deja la ventana negra abierta mientras navegas; ciérrala o pulsa `Ctrl+C` para detener el servidor.
2. **Enlace publicado:** cuando publiques la carpeta en Netlify, Vercel, Cloudflare Pages o GitHub Pages, el sitio funciona con normalidad porque se sirve por `https://`.

Si abres `index.html` directamente como archivo, ahora la portada y los textos sí se ven (nunca queda en blanco) y aparece un aviso explicándote que uses `OPEN-PREVIEW.cmd`. Las funciones interactivas necesitan el servidor local o el enlace publicado.

---

## 1. Lo que ya está construido

### Experiencia pública (`index.html`)
- Portada editorial con título, frase, mensaje de bienvenida, espacio para imagen principal y palabras de la administración. Todo editable.
- Navegación fija con Inicio, Nuestros Integrantes, Árbol de Navidad, Cartas Especiales y Cierre. Menú compacto en móvil.
- **Nuestros Integrantes**: galería con búsqueda, carga progresiva, tarjetas con foto o monograma elegante y modal de perfil. Cerrar con X, clic fuera o Escape; el grid y la posición de lectura se conservan.
- **Árbol de Navidad**: árbol ilustrado en SVG, estrella de la propietaria, adornos ilustrados (10 tipos, 6 colores), mensaje por adorno, distribución calculada en el servidor para 168 adornos, zoom y desplazamiento en pantallas pequeñas, actualización automática cada 25 segundos.
- **Cartas Especiales**: sobres del mismo diseño, apertura animada, mensaje y firma. Los integrantes pueden escribir su carta; la administración decide cuándo se publica.
- **Cierre**: mensaje de agradecimiento, firma y botón de Canva configurable. Si el enlace aún no existe, aparece un aviso elegante en lugar de un botón muerto.
- Login individual por código de acceso, sesión persistente, perfil de integrante con «¡Feliz Navidad!», estado de su adorno y su carta.
- Aviso del equipo (campana) configurable, estados vacíos, estados de carga, errores comprensibles y toasts.

### Estudio de administración (`admin.html`)
- Protegido y separado del sitio público. No aparece en la navegación pública.
- Dos niveles: **OWNER** (propietaria, permisos máximos y edición exclusiva de la estrella) y **ADMIN** (gestión del contenido y la comunidad).
- Panel de resumen con integrantes, cuentas activas, perfiles con foto, adornos, participación y cartas.
- Gestión de integrantes: crear, editar, activar/desactivar, foto, momento especial, descripción, eliminar.
- Códigos de acceso: generar, regenerar, pausar, reactivar, generar todos los que faltan y descargar los códigos recién creados en CSV. Los códigos se muestran **una sola vez**.
- Importación CSV por lotes con vista previa, generación opcional de códigos y descarga de resultados.
- Gestión de adornos y mensajes; eliminación de contenido inapropiado.
- Gestión de cartas: crear, asignar, editar, publicar, despublicar, eliminar, publicar todas las pendientes.
- Editor de contenido: portada, nota del equipo, textos de sección, aviso, estrella y cierre (incluido el enlace de Canva).
- Roles: la propietaria puede promover o retirar administradores.
- Enlaces directos a cada vista: `admin.html?view=members`, `?view=tree`, `?view=letters`, `?view=content`, `?view=access`, `?view=settings`.

### Modo de diseño (`?preview=1`)
- Carga contenido de muestra **temporal y local** para revisar el diseño sin Supabase.
- Código de demostración: `FIRE-DEMO-2026`.
- El aviso "Design preview" recuerda que los datos no se guardan.
- Nunca se usa para los datos reales del evento. Puedes desactivarlo en `assets/js/config.js` (`PREVIEW: false`).

---

## 2. Arquitectura

```
assets/
  css/
    base.css        tokens, tipografía, botones, formularios, modales, toasts
    home.css        portada, miembros, árbol, cartas, cierre, responsive
    admin.css       estudio de administración y responsive
  img/
    hero-default.svg   ilustración editorial de portada
    logo-mark.svg
    favicon.svg
  js/
    config.js          URL y anon key de Supabase
    core/
      api.js           capa de datos (RPC + Storage)
      auth.js          sesión local
      content.js       textos por defecto y merge del contenido
      csv.js           lector/escritor CSV sin dependencias
      ornaments.js     adornos SVG dibujados a mano
      preview.js       contenido temporal de ?preview=1
      tree-art.js      árbol SVG y geometría de colocación
      ui.js            iconos, modales, toasts, scroll, utilidades
    pages/
      home.js          experiencia pública
      admin.js         estudio
index.html
admin.html
OPEN-PREVIEW.cmd       inicia el servidor local y abre la vista previa
open_preview.py        pequeño servidor local (sin dependencias)
supabase/
  01_schema.sql        tablas, RLS, funciones, storage, permisos
  02_bootstrap_owner.sql
README.md
```

**¿Por qué estática + Supabase?**
- No hay build ni dependencias que instalar. Se publica arrastrando la carpeta.
- Supabase aporta PostgreSQL real, almacenamiento y funciones seguras.
- No se usa localStorage para datos compartidos. Solo se guarda el token de sesión (credencial) y preferencias visuales temporales del aviso.
- El navegador solo recibe la **anon key** pública. La `service_role` nunca se expone.

**Modelo de seguridad**
- Todas las tablas tienen RLS activado y **sin políticas** para `anon` / `authenticated`.
- La API pública no lee tablas directamente: todo pasa por funciones `SECURITY DEFINER` que validan un token de sesión y, cuando corresponde, el rol admin/owner.
- Los códigos se guardan con **bcrypt**; los tokens de sesión son aleatorios de 256 bits y se guardan como hash SHA-256.
- Un integrante solo puede tener **un adorno** (restricción única) y una carta.
- La estrella es un contenido de sitio editable solo por OWNER y no se puede eliminar.
- Las fotos se suben con un **ticket temporal** emitido por una función de administración; la política del bucket comprueba el ticket.
- Límite de intentos de login por IP: 12 fallos en 15 minutos. Sesiones de 30 días.
- Códigos de 10 caracteres sobre un alfabeto de 32 (sin caracteres ambiguos), formato `FIRE-XXXXX-XXXXX`.

**Tiempo real**
El árbol se sincroniza con un sondeo ligero cada 25 segundos cuando la sección está visible y la pestaña activa. Es una decisión deliberada: al cerrar las tablas a la API pública, no se exponen suscripciones directas de Realtime. Si más adelante se quiere Realtime, se puede añadir una política de lectura pública solo para adornos o una vista/publicación específica.

---

## 3. Configuración de Supabase (paso a paso)

### 3.1 Crear el proyecto
1. Entra en [supabase.com](https://supabase.com) y crea un proyecto.
2. Guarda la contraseña de la base de datos en un lugar seguro.

### 3.2 Ejecutar el esquema
1. En el proyecto, abre **SQL Editor**.
2. Copia todo el contenido de `supabase/01_schema.sql` y ejecútalo.
3. Debe terminar sin errores. Esto crea:
   - tablas `members`, `access_codes`, `member_sessions`, `ornaments`, `letters`, `site_content`, `admin_roles`, `upload_tickets`, `login_attempts`;
   - funciones públicas y administrativas;
   - bucket público `fire-space-media` (5 MB, JPG/PNG/WebP);
   - políticas de Storage;
   - permisos de ejecución solo para las funciones necesarias.

### 3.3 Crear la propietaria (OWNER)
1. Abre `supabase/02_bootstrap_owner.sql`.
2. Cambia:
   - `'Tu Nombre'` por tu nombre;
   - `'your_username'` por un usuario en minúsculas;
   - `'FIRE-XXXXX-XXXXX'` por un código real de al menos 10 letras/números.
3. Ejecuta el `SELECT` en el SQL Editor.
4. Verás el UUID del nuevo miembro. Ya puedes iniciar sesión.

> El código se guarda hasheado. Si lo pierdes, tendrás que generar uno nuevo desde el estudio (o ejecutar de nuevo el bootstrap con otro código). No hay recuperación en texto plano.

**Si la propietaria pierde el código y no puede entrar:** en el SQL Editor de Supabase puedes emitir uno nuevo para su miembro y verlo una vez:

```sql
select public._issue_code(id)
from public.members
where lower(username) = 'tu_usuario_real';  -- sustituye por el usuario real
```

Guarda el `code` que devuelve y entra con él. No compartas ese resultado.

### 3.4 Conectar el frontend
1. En Supabase, abre **Project Settings → API**.
2. Copia:
   - **Project URL**;
   - **anon public key** (la clave pública, no la `service_role`).
3. Edita `assets/js/config.js`:

```js
export const CONFIG = {
  SUPABASE_URL: "https://tuproyecto.supabase.co",
  SUPABASE_ANON_KEY: "eyJ...tu-anon-key...",
  MEDIA_BUCKET: "fire-space-media",
  ...
  PREVIEW: false
};
```

4. Abre `index.html` y entra con tu código desde el icono de perfil.
5. Abre `admin.html` con la misma sesión y revisa el panel de resumen.

> **Nunca** pegues la `service_role` key en `config.js` ni en ningún archivo del frontend. Esa clave salta RLS y debe quedarse en el servidor / SQL Editor.

### 3.5 Comprobar Storage
En **Storage** debe aparecer el bucket `fire-space-media` como público. La política de subida exige un ticket de administración; no permite subidas anónimas sueltas. Si un archivo no sube, revisa que el bucket exista y que el proyecto tenga la extensión `pgcrypto`.

---

## 4. Publicar el sitio

No hay build. La carpeta completa es el sitio.

### Opción A — Netlify Drop (la más rápida)
1. Entra en [app.netlify.com/drop](https://app.netlify.com/drop).
2. Arrastra la carpeta `fire-space-christmas`.
3. Obtendrás un enlace normal (`https://algo.netlify.app`).
4. Comprueba `index.html`, `admin.html` y el login.

### Opción B — Vercel / Cloudflare Pages / GitHub Pages
- **Framework preset:** None / Static.
- **Build command:** vacío.
- **Output / publish directory:** la raíz de la carpeta.
- No necesitas variables de entorno: la configuración está en `config.js`.

### Dominio y privacidad
- `robots.txt` bloquea la indexación. El sitio es privado por enlace + código.
- `admin.html` tiene `noindex` y no aparece en la navegación pública.
- Si quieres más privacidad para las fotos, el bucket público permite acceder a una foto si se conoce su URL. Para un evento privado es suficiente; si se necesita privacidad estricta, habría que migrar a URLs firmadas con una función de servidor.

---

## 5. Uso diario del estudio

### Integrantes
- **Añadir integrante**: nombre, usuario, momento especial, descripción, foto y estado.
- **Foto**: súbela desde el editor (se comprime a WebP ~1200 px) o pega una URL.
- **Acceso**: en la fila de cada integrante, el icono de candado abre el gestor de códigos.
  - Generar un código nuevo (se muestra una vez).
  - Regenerar (invalida el anterior y cierra sesiones).
  - Pausar / reactivar.
  - El código completo solo se muestra al generarlo; después se conserva una pista de los últimos 4 caracteres.
- **Importar CSV**: botón **Importar CSV**. Columnas admitidas:

```csv
full_name,username,moment,description,photo_url,active
Camila Ríos,camila,"La noche de la primera nieve","Una descripción breve…",https://…,true
```

  - `full_name` es obligatorio. `active` acepta `true/false`, `1/0`, `yes/no`, `active/inactive`.
  - Se aceptan comas, punto y coma o tabuladores; campos entre comillas.
  - Puedes generar códigos automáticamente para cada nuevo integrante. Descarga el CSV de resultados antes de cerrar: es la única vez que verás esos códigos.
  - Se importa en lotes de 25 para no saturar la red.
- **Generar códigos faltantes** (Accesos y roles): crea códigos para todos los que no tengan uno activo y muestra una tabla descargable.

### Árbol
- Puedes consultar todos los adornos, sus mensajes y quién los colocó.
- **Eliminar** un adorno libera al integrante para colocar otro.
- La **estrella** solo la edita la propietaria. Ni los administradores ni los integrantes pueden modificarla o eliminarla.
- Capacidad: 168 adornos. La posición se calcula en el servidor; las coordenadas quedan guardadas en `ornaments`.

### Cartas
- Los integrantes escriben su carta desde el sitio; queda **pendiente** hasta que la administración la publica.
- La administración puede crear una carta para un integrante, editar el mensaje, publicar/despublicar, eliminar o publicar todas las pendientes.
- Todas las cartas comparten el mismo sobre y diseño. No hay estilos por carta.

### Contenido de la página
- **Contenido de la página** divide el contenido en pestañas: portada, nota del equipo, textos de sección, aviso, estrella y cierre.
- El botón **Save changes** guarda en la base de datos. La página pública lo refleja al recargar.
- El enlace de Canva se pega en **Cierre → Enlace de Canva**. Mientras esté vacío, el sitio muestra «la presentación se está envolviendo».
- La imagen de portada se puede sustituir por una foto/ilustración; el SVG editorial es solo el valor por defecto.

### Roles
- La propietaria (OWNER) puede **Añadir administrador** desde **Accesos y roles**.
- Un administrador puede gestionar integrantes, árbol, cartas y contenido, pero no puede editar la estrella ni cambiar roles.
- No se puede eliminar a la propietaria ni quedarse sin ningún owner.

---

## 6. Pruebas realizadas

Se probó la experiencia en Chromium moderno (incluido el modo móvil) y el flujo completo con datos de demostración:

- Portada, navegación, menú móvil, aviso y scroll a secciones.
- Búsqueda de integrantes, carga progresiva, apertura/cierre de perfiles con X, Escape y clic fuera; el grid y la búsqueda se conservan.
- Login con código de demostración, sesión persistente, cierre de sesión y perfil «¡Feliz Navidad!».
- Colocación de un adorno, actualización del árbol, edición y eliminación.
- Apertura de cartas con animación, escritura de una carta, estado pendiente y edición.
- Estudio: panel de resumen, alta de integrante, generación de código, importación CSV de dos filas (con comillas y comas), códigos generados y descarga de resultados, edición de contenido y guardado, vista de árbol/estrella, cartas, accesos y ajustes.
- Layout móvil de portada, miembros, árbol, cartas, cierre y menú.
- **Esquema SQL validado**: se ejecutó `01_schema.sql` en PostgreSQL 17 (con stubs locales de los esquemas/roles de Supabase) y se probaron: creación del owner, login, sesión, colocación/edición/eliminación de adornos, cartas pendientes y publicación, roles admin/owner, protección de la estrella, importación CSV, generación de códigos faltantes, panel de resumen, tickets de subida, RLS (acceso directo a tablas denegado) y llamadas públicas como `anon`.

**Pendiente de validación en tu proyecto real:** ejecutar `01_schema.sql` en tu Supabase, crear tu owner, subir una foto real y probar la importación de tu CSV. Esas partes necesitan tus credenciales y tu proyecto; el código y la capa de datos ya están preparados.

---

## 7. Qué necesito de ti para dejarlo en vivo

1. Tu **Project URL** y **anon key** de Supabase → `assets/js/config.js`.
2. El nombre, usuario y **código de acceso** de la propietaria → `02_bootstrap_owner.sql`.
3. El **CSV real** de integrantes (o los datos para cargarlos) y sus fotos.
4. El enlace de **Canva** cuando esté listo → Cierre → Enlace de Canva.
5. Revisar los textos de la portada y la nota de administración → Contenido de la página.

No necesitas tocar código para actualizar integrantes, códigos, cartas, adornos, fotos, textos ni el enlace de Canva.

---

## 8. Solución de problemas

| Síntoma | Qué revisar |
| --- | --- |
| La página se ve vacía al abrir `index.html` con doble clic | Es una restricción de Chrome con `file://`. Ejecuta `OPEN-PREVIEW.cmd` o publica el sitio. Si lo abres como archivo, verás la portada y un aviso, pero no las funciones interactivas. |
| "This part is not connected yet" | `config.js` tiene URL/anon key vacías o de ejemplo. |
| No puedo entrar con mi código | Código exacto, cuenta activa, código no pausado; si se regeneró, usa el nuevo. |
| "Too many attempts" | Espera 15 minutos o cambia de red; el límite es por IP. |
| La foto no sube | Bucket `fire-space-media`, extensión `pgcrypto`, tamaño < 5 MB, tipo JPG/PNG/WebP. |
| El árbol no se actualiza | La página consulta cada 25 s; recarga. Revisa que la sección esté visible. |
| Un integrante ya participó | La base impide más de un adorno. Elimínalo desde el estudio si debe reemplazarlo. |
| No veo la estrella con mensaje | La propietaria debe guardar la estrella en Árbol de Navidad o en Contenido de la página; mientras tanto se usan los textos por defecto. |
| Cambié el contenido y no se ve | Recarga la página pública; el contenido se guarda en Supabase, no en el HTML. |
| Error de RLS o "permission denied" | Vuelve a ejecutar `01_schema.sql` completo; verifica que las funciones tengan los `GRANT` finales. |
| El login real falla pero el preview funciona | Revisa `SUPABASE_URL` / `SUPABASE_ANON_KEY` y que el SQL se haya ejecutado en el proyecto correcto. Si tu proyecto solo muestra una *publishable key* nueva, usa la **anon key heredada (JWT)** de Settings → API → Legacy API Keys. |
| "Invalid API key" | Comprueba que copiaste la anon key completa, sin espacios. No uses la service_role. |
| El enlace de Canva no aparece | Debe empezar por `http://` o `https://`. Si está vacío, el sitio muestra el aviso de "wrapped up". |

---

## 9. Notas de compatibilidad

- Sin dependencias de build ni frameworks.
- JavaScript moderno compatible con Chrome 116: módulos ES, `fetch`, `Intl`, `IntersectionObserver`, `aspect-ratio`, `clamp()`, `backdrop-filter`.
- Se evitan funciones innecesariamente recientes. Las animaciones respetan `prefers-reduced-motion`.
- Google Fonts se carga con fallbacks locales (Georgia / Segoe Script / Arial). Si el equipo bloquea Google Fonts, el diseño sigue siendo legible.
- El enlace de Supabase usa la librería oficial v2 desde CDN con versión fijada (`2.45.4`).
- Probado en móvil emulado de 390 px y escritorio de 1440 px.

---

## 10. Créditos y decisiones de diseño

- Paleta obligatoria: Ruby Wind `#580000`, Deep Cherry `#740107`, Deep Cherry Red `#870011`, Light Apricot `#F3D9B4`, Sand `#EDC484`.
- Se añadieron verdes naturales para el árbol, dorados para las estrellas y neutros cálidos para el papel.
- Tipografía: Cormorant Garamond (serif editorial), Parisienne (manuscrita) y Manrope (sans limpia).
- La composición toma de la referencia la idea de tarjetas superpuestas, esquinas redondeadas, marcos suaves y una galería tipo red social personalizada, adaptada a una estética navideña adulta y editorial.
- Los adornos son SVG dibujados a mano, no emojis. El árbol es una ilustración SVG con textura, luces cálidas y base decorada.
- La estrella es intencionalmente fija y protegida: es el detalle de la creadora del proyecto.

---

**FIRE SPACE — Recuerdos de Navidad**
Hecho con cariño para el equipo. Feliz Navidad.
