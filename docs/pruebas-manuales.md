# Pruebas manuales antes de publicar

Hazlas con el **APK de release** (`Chedex-Profesores-Android.apk`) instalado en un móvil real, mejor dos: uno reciente y uno con Android 12 o anterior. Usa datos de prueba, nunca datos reales de alumnos. Anota la fecha, el móvil y la versión de Android en cada pasada.

## 0. Instalación

- [ ] Instalación limpia: el APK se instala, el icono «Chedex Profesores» aparece en el cajón y la app abre el shell con las 4 herramientas.
- [ ] Actualización: con datos creados en la versión anterior, instala el APK nuevo encima sin desinstalar. Los datos de las 4 herramientas siguen ahí. Recuerda que `versionCode` debe subir y la firma debe ser la misma clave.
- [ ] Un APK firmado con otra clave (p. ej. uno de depuración) **no** debe instalarse encima. Android lo rechaza; es lo esperado.

## 1. CRM

- [ ] Alumnos: crear, editar, buscar, dar de baja y reactivar. Abrir la ficha y moverse por sus pestañas (Ficha, Plan).
- [ ] Agenda: clase suelta y serie recurrente; cambiar estado (hecha, cancelada); vista de mes y de día.
- [ ] Cobros: registrar un bono, ver el saldo de clases y el aviso de saldo bajo; recibo en PDF.
- [ ] Tareas y Plan de estudio: crear, asignar y marcar; hoja de ejercicios en PDF.
- [ ] Informes: gestión y progreso en PDF; la hoja «Compartir» se abre y el PDF se ve bien (márgenes, pie «chedex.app · n / total», sin cortes en tablas).
- [ ] Copias de seguridad: exportar (hoja «Compartir» → guardar en Archivos o Drive), restaurar una copia diaria, importar.
- [ ] **Importar una copia real del Launcher de escritorio** (`chedex-crm-copia-AAAA-MM-DD.json` exportada desde el Launcher): alumnos, clases, cobros y planes aparecen igual que en el escritorio. Usa una copia de prueba o anonimizada.
- [ ] Exportar calendario (.ics) y abrirlo en el calendario del móvil.

## 2. Torneos

- [ ] Asistente: suizo, round robin y eliminatoria; pegar una lista de jugadores; importar alumnos del CRM.
- [ ] Rondas: emparejar, meter resultados, deshacer, cerrar ronda; clasificación con desempates.
- [ ] PDF de cartel, mesas, clasificación y acta; CSV de la clasificación.
- [ ] Copia de seguridad: exportar e importar (también una copia del Launcher de escritorio).

## 3. Ejercicios

- [ ] Descargar la base de problemas (unos 10 MB): progreso, cancelar a medias y volver a descargar. Sin conexión debe dar un error claro.
- [ ] Generar una ficha por tema y nivel, ver la vista previa, generar el PDF con soluciones y compartirlo.
- [ ] El historial evita repetir problemas; «borrar historial» lo reinicia. Elegir un alumno del CRM en la ficha.
- [ ] En un móvil con poca memoria (2–3 GB), la carga de la base no cierra la app.

## 4. Seguimiento

- [ ] Los alumnos del CRM aparecen; añadir uno a mano; poner o cambiar el usuario de Lichess.
- [ ] Actualizar (uno y todos): gráfica, variaciones y progreso mensual. Un usuario inexistente da error solo en ese alumno.
- [ ] Objetivo: poner, ver el estado y quitar.
- [ ] Informe individual y de clase en PDF.

## 5. Avisos de clase (CRM)

- [ ] Al poner un aviso por primera vez, se pide el permiso de notificaciones; si se deniega, Ajustes del CRM lo indica.
- [ ] **Con la app cerrada** (quitada de recientes): el aviso de una clase a pocos minutos llega a su hora.
- [ ] Tras **reiniciar el móvil**, los avisos siguen programados.
- [ ] Resumen de las 8:00 en un día con clases. `notifyMinutes` = 0 desactiva los avisos.
- [ ] Android 12: el permiso de alarmas exactas (Ajustes del CRM → botón para permitirlas).

## 6. General (en cada herramienta)

- [ ] **Rotación**: girar el móvil en una lista, en un formulario abierto y en la gráfica de Seguimiento. No se pierde lo escrito y nada queda cortado.
- [ ] **Botón atrás** de Android, en este orden: cierra el menú (hamburguesa), luego el desplegable, luego el diálogo. Desde la ficha de un alumno (CRM y Seguimiento) vuelve a la lista. Después vuelve al shell («Todas las herramientas»). Solo en el shell, y con todo cerrado, sale de la app.
- [ ] **Sin conexión** (modo avión): CRM, Torneos y Ejercicios con la base ya descargada funcionan completos. Seguimiento muestra los datos guardados y un error claro al actualizar. La descarga de la base da un error claro.
- [ ] Teclado: el campo con el foco queda a la vista y la barra inferior se oculta mientras se escribe.
- [ ] Pantalla pequeña (360 px de ancho) y texto grande del sistema: todo se puede leer y pulsar.
- [ ] Tema: zonas seguras (muesca, barra de gestos) sin solapes.
- [ ] Ningún dato de alumno aparece en `adb logcat` durante las pruebas.
