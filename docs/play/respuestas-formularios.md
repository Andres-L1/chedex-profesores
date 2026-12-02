# Respuestas para Play Console · Chedex Profesores 1.0.6 (versionCode 7)

Basadas en el código actual (diciembre de 2026). Si cambia lo que la app envía a internet, revisa este archivo.

## Qué sale del móvil (base de todas las respuestas)

| Destino | Qué se envía | Cuándo | Código |
|---|---|---|---|
| `lichess.org` (API pública) | El usuario de Lichess de un alumno, escrito por el profesor | Al actualizar en Seguimiento | `src/tools/seguimiento/lichess.js` |
| `github.com` (releases de `chedex-puzzles`) | Nada del usuario; solo la petición de descarga | Si el profesor descarga la base de problemas (opcional) | `src/tools/ejercicios/adapter.js` |

- Todo lo demás (alumnos, clases, cobros, notas, torneos, fichas) se guarda solo en el almacenamiento privado de la app. No hay servidor de Chedex, ni cuentas, ni analítica, ni anuncios, ni SDK de terceros que recojan datos.
- Las conexiones van por HTTPS.
- Los PDF y las copias de seguridad salen del móvil solo si el profesor los comparte con el menú de Android (acción suya).

## Seguridad de los datos

1. **¿Tu app recoge o comparte alguno de los tipos de datos de usuario obligatorios?** → **Sí** (respuesta prudente, ver nota).
2. **¿Todos los datos de usuario se cifran en tránsito?** → **Sí** (HTTPS).
3. **¿Ofreces una forma de solicitar la eliminación de los datos?** → **No** hay datos en ningún servidor de Chedex: no hay nada que borrar a petición. Los datos locales se borran desinstalando la app o desde cada herramienta. Si Play exige una respuesta afirmativa o una URL, indica la política de privacidad, que lo explica.
4. Tipo de dato declarado:
   - **Información personal → Otra información**: usuario de Lichess de un alumno.
     - Recogido: **Sí**. Compartido: **No** (va a Lichess a petición del profesor para consultar datos públicos; Chedex no lo recibe).
     - ¿Se procesa de forma efímera? **Sí** (la app no lo envía a ningún servidor propio).
     - ¿Obligatorio u opcional? **Opcional** (Seguimiento funciona solo si el profesor indica usuarios).
     - Finalidad: **Funciones de la aplicación**.
5. Resto de tipos (ubicación, contactos, fotos, mensajes, salud, finanzas, identificadores del dispositivo, actividad, diagnósticos): **No**.
6. No se vende ningún dato. No se comparte con terceros con fines publicitarios ni de análisis.

Nota: la alternativa es declarar «No recoge datos», con el argumento de que el usuario de Lichess es un dato público que el profesor envía a Lichess, no a Chedex. Google cuenta como «recogido» todo dato que la app transmite fuera del dispositivo, así que la declaración de arriba es la segura. Decisión del responsable.

## Política de privacidad

Obligatoria (la app trata datos de alumnos, posiblemente menores, y pide permisos sensibles). Debe estar en una URL pública, accesible sin login y no en PDF. Contenido mínimo: responsable y contacto; datos solo en el móvil; qué se envía a Lichess y a GitHub y por qué; sin cuentas, anuncios ni analítica; cómo borrar los datos (desinstalar o borrar desde la app); el profesor es responsable de los datos de sus alumnos. **Pendiente: no existe todavía.**

## Público objetivo y contenido

- Grupos de edad objetivo: **18 años o más** (profesores). No está dirigida a niños; no participar en el programa «Diseñada para familias».
- ¿Podría atraer a niños sin querer? **No** (herramienta de gestión para profesores, sin juegos ni contenido infantil).

## Anuncios

- ¿Tu app contiene anuncios? → **No**.

## Acceso a la aplicación

- **Todas las funciones están disponibles sin restricciones de acceso** (no hay login ni cuentas). No hacen falta credenciales de prueba.

## Clasificación de contenido (cuestionario IARC)

- Categoría: **Utilidad, productividad, comunicación u otra** (no es un juego).
- Violencia, sexo, lenguaje malsonante, sustancias, juegos de azar: **No**.
- ¿Los usuarios interactúan o intercambian contenido entre ellos? **No**.
- ¿Comparte la ubicación del usuario? **No**.
- ¿Permite comprar productos digitales? **No** (la app se paga en Play; no hay compras dentro).
- Resultado esperado: PEGI 3 / Para todos.

## Otras declaraciones

- Aplicación de noticias: **No**.
- Funciones financieras: **No** (los cobros del CRM son un registro manual del profesor; no mueve dinero ni se conecta a bancos).
- Aplicación de salud: **No**.
- Aplicación gubernamental: **No**.
- ID de publicidad: **No** se usa (la app no tiene SDK de publicidad ni analítica).
- Tipo de precio: **De pago** (requiere perfil de pagos de Google vinculado a la cuenta de desarrollador antes de fijar el precio). Una vez publicada como de pago no se puede pasar a gratuita y volver a de pago.

## Permisos

| Permiso | Uso |
|---|---|
| `INTERNET` | Lichess (Seguimiento) y descarga opcional de la base de problemas |
| `POST_NOTIFICATIONS` | Mostrar los avisos de clase (se pide al programar el primero) |
| `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` | Avisar a la hora exacta antes de cada clase |
| `RECEIVE_BOOT_COMPLETED` | Volver a programar los avisos tras reiniciar el móvil |

### Declaración de alarmas exactas (Play Console → Contenido de la aplicación → Permisos de alarmas exactas)

- Función principal que lo requiere: **Calendario / agenda**.
- Justificación (texto para pegar):

```
Chedex Profesores es la agenda de clases de un profesor de ajedrez. Su función central es el CRM: el profesor programa sus clases (sueltas o semanales) y la app le avisa N minutos antes de cada una (10 por defecto, configurable en Ajustes). Los avisos deben sonar a la hora exacta: un aviso retrasado por el sistema llega cuando la clase ya ha empezado. Solo se programan avisos para clases que el propio profesor ha creado, y se cancelan o reprograman cuando las cambia. No se usan alarmas exactas para nada más.
```

- `RECEIVE_BOOT_COMPLETED`: Android borra las alarmas programadas al reiniciar; el plugin de notificaciones locales las vuelve a programar al arrancar. Sin él, las clases quedarían sin aviso tras un reinicio. No inicia ninguna otra tarea.

### Plan B si Play rechaza `USE_EXACT_ALARM`

La app ya funciona sin alarmas exactas: `src/tools/crm/reminders.js` comprueba el permiso y, si no está concedido, programa avisos no exactos (`isExactNotification: false`) y Ajustes lo indica.

1. En `android/app/src/main/AndroidManifest.xml`, quitar `USE_EXACT_ALARM` y dejar solo `SCHEDULE_EXACT_ALARM`. En Android 14+ viene denegado por defecto y el profesor puede activarlo en Ajustes del sistema → Alarmas y recordatorios. Play acepta `SCHEDULE_EXACT_ALARM` sin la declaración restringida.
2. Si aun así lo rechazan, quitar también `SCHEDULE_EXACT_ALARM`: los avisos llegan con el margen que decida Android (puede retrasarlos varios minutos en reposo). Conviene subir el aviso por defecto (p. ej. 15–20 min) y explicarlo en Ajustes.
3. Subir `versionCode`, `npm test`, `npm run android:aab` y volver a enviar. Comprobar en el emulador que los avisos llegan sin el permiso.

## Nota añadida tras revisar el código
- Ejercicios consulta `manifest-v1.json` en GitHub al abrir la herramienta (sin enviar datos del usuario) para ver si hay una base de problemas nueva. La descarga completa es solo bajo petición. Declarar la conexión a github.com y no enviar datos personales.
- Permiso WAKE_LOCK: lo añade un plugin de Capacitor (notificaciones); no requiere declaración especial.
- Copias JSON y datos de Seguimiento no van cifrados (la política de privacidad y la app lo avisan).
