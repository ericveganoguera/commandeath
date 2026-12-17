# 💀 Commandeath

Contador de vidas para **Magic: The Gathering – Commander**, de 2 a 6 jugadores. Es una web app instalable (PWA): funciona a pantalla completa, sin barras, y también sin conexión.

## Funciones

- **De 2 a 6 jugadores**, con cada panel girado hacia su asiento alrededor de la mesa. La partida se juega en horizontal y los menús son verticales.
- **Toque** en la mitad izquierda o derecha del panel: −1 / +1. **Mantener pulsado**: ±10, con un indicador del cambio acumulado.
- **Daño de comandante** (⚔️) por oponente, con soporte para **compañeros** (dos comandantes). Resta vida automáticamente y avisa al llegar a 21.
- **Contadores** (✦): veneno, impuesto de comandante, energía, experiencia, radiación, **monarca**, **iniciativa** y rendición.
- **Muerte**: al llegar a 0 vidas, 10 venenos o 21 de daño de comandante, el juego pregunta *«¿Estás muerto?»*.
  - Si respondes que sí, el panel se pone negro con una calavera cómica, y se pregunta quién te ha eliminado.
  - Si respondes que no, sigues jugando.
- **Botón central ☰**: deshacer el último movimiento (siempre disponible), historial, cronómetro, dados, reiniciar, terminar y salir.
- **Cronómetro de turnos**: marca el turno activo, cuenta rondas, avisa de los turnos largos y se puede pausar.
- **Al terminar**: clasificación, gráfica de la vida, premios (Verdugo, General, Sanador, Tortuga…), tabla por jugador, matriz de daño de comandante e historial completo.
- **Estadísticas por jugador** sin necesidad de apuntar mazos:
  - winrate, posición media y rachas
  - eliminaciones, **némesis** y **víctima favorita**
  - resultados por tamaño de mesa y **cara a cara**
  - turno medio y filtros por periodo
- **Copia de seguridad**: exporta e importa los datos en JSON para pasarlos a otro móvil.
- Se mantiene la pantalla encendida y vibra al tocar.

## Diseño

El estilo es de pegatina macabra:
- fondo de sangre seca
- tarjetas color hueso con trazo de tinta y sombra dura
- verde veneno como acento
- tipografías Bowlby One y Figtree, incluidas en el repositorio para que funcionen sin conexión

Los jugadores eligen color entre los cinco colores de maná (más incoloro y dorado) o uno de los diez gremios, que se pinta como una carta híbrida bicolor.

## Instalar

Abre la web en el móvil y luego:

- **Android (Chrome)**: menú ⋮ → *Instalar aplicación*.
- **iPhone (Safari)**: Compartir → *Añadir a pantalla de inicio*.

## Cuentas, amigos y grupos (opcional)

Se puede jugar siempre **sin cuenta**: como invitado o con jugadores locales guardados en el móvil.

Si se activan las cuentas (ver [`supabase/README.md`](supabase/README.md)):

- Cada persona inicia sesión con **Google** (Apple, más adelante) y tiene un **código de amigo** de 6 letras.
- Solo hace falta **un móvil** con sesión iniciada en la mesa: quien lleva la partida sienta a sus **amigos** o a gente de sus **grupos de juego**, y la partida suma a las estadísticas de todos.
- Los **grupos de juego** (vuestra mesa habitual) tienen código de invitación y **ranking propio**.
- Las partidas se guardan primero en el móvil y se suben solas cuando hay conexión.
- Un jugador local antiguo se puede **vincular** a una cuenta para conservar su historial.

## Desarrollo

Son archivos estáticos sin paso de compilación: `index.html`, `styles.css`, `app.js`, `cloud.js` (cuentas), `config.js`, `sw.js` y `manifest.webmanifest`. La única dependencia es la librería de Supabase, incluida en `vendor/` y cargada solo si hay cuentas configuradas. Para probarla en local:

```bash
python3 -m http.server 8000
```

Los datos se guardan en el `localStorage` del dispositivo.

### Versiones

El número de versión tiene la forma `X.Y.Z`:

- **X**: salida a producción. Mientras sea `0`, la app está en desarrollo.
- **Y**: cambios importantes, como funciones nuevas o rediseños.
- **Z**: arreglos y parches.

Cada vez que se publica hay que actualizar `APP_VERSION` en `app.js` y `CACHE` en `sw.js`, para que los móviles que ya la tienen instalada descarguen la versión nueva.

## Créditos

- **Sirena** (`sounds/sirena.mp3`): [«Pneumatic Air Raid Siren»](https://commons.wikimedia.org/wiki/File:Pneumatic_Air_Raid_Siren.wav), de Glosome, en Wikimedia Commons. Licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Se ha recortado a un ciclo de 15 segundos (arranque, aullido y caída) y se ha normalizado el volumen. El archivo modificado se comparte con la misma licencia.
- **Tipografías**: Bowlby One y Figtree (SIL Open Font License).

*Proyecto de fans, no oficial. Magic: The Gathering es una marca de Wizards of the Coast.*
