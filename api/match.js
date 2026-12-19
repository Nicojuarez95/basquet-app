// Guarda y devuelve el estado de un partido compartido, para ver el tablero desde otro dispositivo.
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const CODE = /^[A-Z0-9]{4,8}$/;
const MAX_STATE_BYTES = 300_000;
const hash = (key) => createHash("sha256").update(key).digest("hex");

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.DATABASE_URL) return res.status(500).json({ error: "Falta configurar la base de datos." });
  const sql = neon(process.env.DATABASE_URL);

  try {
    if (req.method === "GET") {
      const code = String(req.query.code || "").toUpperCase();
      if (!CODE.test(code)) return res.status(400).json({ error: "Código inválido." });
      const since = Number(req.query.since) || 0;
      const rows = await sql`
        select state, sent_at, (extract(epoch from updated_at) * 1000)::bigint as received_at
        from matches where code = ${code}`;
      if (!rows.length) return res.status(404).json({ error: "Partido no encontrado." });
      const row = rows[0];
      const meta = { sentAt: Number(row.sent_at), receivedAt: Number(row.received_at), serverNow: Date.now() };
      // Si el que mira ya tiene esta versión, no reenviamos todo el partido.
      if (since && since === meta.sentAt) return res.status(200).json(meta);
      return res.status(200).json({ ...meta, state: row.state });
    }

    if (req.method === "POST") {
      const { code, key, state, sentAt } = req.body || {};
      if (!CODE.test(code || "") || typeof key !== "string" || key.length < 16 || key.length > 128)
        return res.status(400).json({ error: "Datos inválidos." });
      if (!state || typeof state !== "object" || !Number.isFinite(sentAt))
        return res.status(400).json({ error: "Datos inválidos." });
      const json = JSON.stringify(state);
      if (json.length > MAX_STATE_BYTES) return res.status(413).json({ error: "El partido es demasiado grande." });

      // Solo quien creó el código (y tiene su clave) puede actualizarlo.
      const rows = await sql`
        insert into matches (code, key_hash, state, sent_at)
        values (${code}, ${hash(key)}, ${json}::jsonb, ${Math.round(sentAt)})
        on conflict (code) do update
          set state = excluded.state, sent_at = excluded.sent_at, updated_at = now()
          where matches.key_hash = excluded.key_hash
        returning code`;
      if (!rows.length) return res.status(403).json({ error: "Ese código pertenece a otro partido." });
      return res.status(200).json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Método no permitido." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Error del servidor." });
  }
}
