# Tiznal

Editor Markdown local-first para navegador. Node 22. Desde esta carpeta ejecuta `npm ci` y `npm start`. Abre http://127.0.0.1:4173/ siempre con la misma dirección. No hay cuentas ni servicios externos.

## Probar la cadena

1. Escribe una nota y pulsa **Sincronización → Crear cadena**. Espera a ver «Sincronizado» y copia el código.
2. Abre la misma dirección en otro navegador o perfil del mismo ordenador. Una segunda pestaña del mismo perfil queda bloqueada para evitar escrituras simultáneas.
3. En **Sincronización**, pega el código y pulsa **Unirme y combinar notas**. Todas las notas locales del segundo perfil se compartirán con el primero.
4. Edita en cualquiera de los dos. Con la página activa se consulta el servidor cada dos segundos. Para probar sin red, detén el servidor después de la primera carga. Edita en ambos perfiles y vuelve a arrancar el servidor. Si aparecen dos versiones, combina manualmente sus textos y elimina la sobrante.

## Diseño y límites

- Una cadena por perfil. Datos locales y secreto permanente en localStorage sin cifrado. Borrar los datos del sitio elimina la copia local. Exporta cada nota a .md como respaldo. El título se usa como nombre de archivo.
- El servidor solo escucha en loopback. Para acceder desde otro equipo puedes usar un túnel SSH a ese mismo puerto local. No exponer directamente a Internet. No hay autenticación de usuarios, cuotas, protección contra abuso ni revocación individual.
- El navegador genera una clave aleatoria de 32 bytes. Su SHA-256 identifica la cadena. El servidor conserva en data/ una instantánea AES-GCM con nonce aleatorio de 12 bytes. Quien tenga el código puede leer y modificar todo. El servidor conoce tamaños y tiempos y debe ser de confianza porque sirve el JavaScript. Sin auditoría ni protección contra restauración maliciosa de versiones antiguas.
- Cada sesión tiene un identificador y contador. Un vector de versiones distingue revisiones sustituidas de ediciones concurrentes. Se conservan las ramas concurrentes. Si una copia borra y otra edita, se conserva la edición. El servidor rechaza escrituras sobre una revisión obsoleta y el cliente reintenta. No hay historial recuperable.
- Solo texto. Se transfiere la colección completa. Mantén el total por debajo de 4 MB y vigila la cuota del navegador. La caché sin conexión requiere una primera carga correcta. Cambiar cacheName en public/sw.js al modificar la interfaz.
- Inspiración en las [garantías de SpiderNotes](https://github.com/MastMind/SpiderNotes/blob/main/SYNC_GUARANTEES.md). Implementación independiente sin P2P.

## Contribuir

Ejecuta `npm test` con Brave en macOS o define BROWSER_PATH con la ruta a un ejecutable Chromium compatible. Las pruebas usan el puerto 14173 y almacenamiento temporal. Incluye una prueba de regresión para cambios de sincronización. No adjuntes códigos de cadena ni notas reales a los informes.

## Interfaz de la versión 0.2

Pulsa el icono del panel para ocultar la lista mientras escribes. En ventanas estrechas, toca una nota para abrir el editor y usa el mismo icono para volver. La luna cambia el tema y guarda la preferencia en este navegador. El botón de orden alterna entre fecha de modificación y título. Usa ⌘ K para buscar, ⌘ B para negrita y ⌘ I para cursiva. También funciona Ctrl.

| Acción | Atajo | Foco necesario |
| --- | --- | --- |
| Buscar notas | `Ctrl+K` / `Cmd+K` | En cualquier parte (sin diálogos abiertos) |
| Negrita | `Ctrl+B` / `Cmd+B` | Editor de la nota |
| Cursiva | `Ctrl+I` / `Cmd+I` | Editor de la nota |
| Pasar del título al editor | `Enter` | Campo de título (fuera de vista previa) |

## Estructura

- `public/app.js` controla la interfaz, el bloqueo entre pestañas y el ciclo de sincronización.
- `src/model.ts` guarda la colección y combina revisiones. Se conservan las claves locales y el bloqueo originales por compatibilidad.
- `public/sync.js` cifra, descifra y comunica con el servidor. Mantén compatible el formato de los paquetes.
- `public/icons.js`, `index.html` y `style.css` definen la presentación. Los colores de ambos temas se configuran con variables CSS.
- `server.js` sirve una lista explícita de archivos y guarda instantáneas mediante escrituras condicionales. Al añadir módulos actualiza también la lista de `public/sw.js`.
- `npm run build && node --test tests/model.test.js` ejecuta las pruebas del modelo sin navegador. El flujo de GitHub Actions ejecuta también las pruebas de navegador al subir cambios o abrir una solicitud de incorporación.
