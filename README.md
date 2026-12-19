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
- **Inicio de partida**: se ven las vidas detrás de una capa borrosa con un botón grande, *«¿Quién empieza?»*. Al pulsarlo se sortea el primer jugador (o se anuncia el elegido) y el reloj empieza a contar cuando desaparece el aviso.
- **Botón central ☰**: cuatro acciones principales (deshacer, pasar turno, dados y terminar) y dos carpetas: *Partida* (historial, pausa, reiniciar, salir) y *Pantalla* (pantalla completa, girar el menú, invertir). Se cierra con la ✕.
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

Funciona también en dispositivos antiguos con **iOS 12** (por ejemplo el iPad mini 2 o el iPhone 6) y en Android con Chrome reciente. En los navegadores antiguos la app suple con JavaScript lo que les falta: tamaños relativos de los paneles, separación entre elementos y gestos táctiles. Además se activa sola el **modo ligero** (menos efectos y animaciones), que también se puede activar o desactivar en Ajustes.

## Desarrollo

Son archivos estáticos sin dependencias: `index.html`, `styles.css`, `app.js`, `sw.js` y `manifest.webmanifest`. Para probarla en local:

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
