# Mesa de control de básquet

Tablero y mesa de control para partidos de básquet, con estética de tablero LED.

- Reloj de juego con décimas en el último minuto y reloj de posesión (24/14 s) con chicharra.
- Puntos (+1, +2, +3), faltas por jugador (5 puntitos: a la quinta queda expulsado), faltas de equipo y bonus.
- Cambios, tiempos muertos (2 / 3 / 1 por prórroga), flecha de posesión y prórrogas.
- Deshacer, jugada a jugada, parciales por cuarto y planilla en PDF.
- Tablero público para proyectar: botón **Tablero** (abre `/?tablero` en otra ventana del mismo navegador).
- El partido se guarda solo en el navegador (localStorage).

## Desarrollo

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # genera dist/
```

Hecho con React, Vite y Tailwind.
