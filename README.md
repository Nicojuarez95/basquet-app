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

## Tablero en vivo en otro dispositivo

El botón **En vivo** de la mesa genera un código de partido. En otro dispositivo se abre `/?ver=CODIGO` y el tablero se actualiza solo (consulta una vez por segundo).

Usa una función de Vercel (`api/match.js`) y una base Postgres en Neon. Necesita la variable de entorno `DATABASE_URL` en Vercel y esta tabla:

```sql
create table matches (
  code text primary key check (code ~ '^[A-Z0-9]{4,8}$'),
  key_hash text not null,
  state jsonb not null,
  sent_at bigint not null,
  updated_at timestamptz not null default now()
);
```
