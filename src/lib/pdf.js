import { STAFF_ROLES, computeStats, describeEvent, formatGameClock, periodShort } from "./game";

// jsPDF pesa bastante: se carga recién cuando se pide la planilla.
export async function exportPDF(state) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const stats = computeStats(state);
  const { A, B } = state.teams;
  const doc = new jsPDF();
  const periods = Object.keys(stats.periods).map(Number);

  doc.setFontSize(18);
  doc.text("Planilla de partido", 14, 18);
  doc.setFontSize(12);
  doc.text(`${A.name} ${stats.score.A} - ${stats.score.B} ${B.name}`, 14, 27);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(new Date().toLocaleString("es-AR"), 14, 33);
  const referee = (state.config.referee || "").trim();
  if (referee) doc.text(`Árbitro: ${referee}`, 14, 38);
  doc.setTextColor(0);

  autoTable(doc, {
    startY: referee ? 43 : 38,
    head: [["Equipo", ...periods.map(periodShort), "Total"]],
    body: ["A", "B"].map((t) => [
      state.teams[t].name,
      ...periods.map((p) => stats.periods[p][t]),
      stats.score[t],
    ]),
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59] },
  });

  const colors = { A: [37, 99, 235], B: [220, 38, 38] };
  for (const t of ["A", "B"]) {
    const y = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(12);
    doc.text(state.teams[t].name, 14, y);
    const team = state.teams[t];
    const captain = team.players.find((pl) => pl.id === team.captainId);
    const staff = [
      ...STAFF_ROLES.map(([role, label]) => [label, team.staff?.[role]?.trim()]),
      ["Capitán", captain ? `#${captain.number} ${captain.name}` : ""],
    ]
      .filter(([, v]) => v)
      .map(([label, v]) => `${label}: ${v}`)
      .join("   ·   ");
    if (staff) {
      doc.setFontSize(9);
      doc.setTextColor(90);
      doc.text(staff, 14, y + 5, { maxWidth: 182 });
      doc.setTextColor(0);
    }
    autoTable(doc, {
      startY: y + (staff ? 9 : 3),
      head: [["N°", "Jugador", "Pts", "TL", "2P", "3P", "Faltas", "Estado"]],
      body: state.teams[t].players.map((p) => {
        const s = stats.players[p.id];
        return [
          p.number,
          p.id === team.captainId ? `${p.name} (C)` : p.name,
          s.points,
          s.ft,
          s.fg2,
          s.fg3,
          s.fouls,
          s.fouls >= 5 ? "Expulsado" : state.onCourt[t].includes(p.id) ? "En cancha" : "Banco",
        ];
      }),
      theme: "grid",
      styles: { fontSize: 9 },
      headStyles: { fillColor: colors[t] },
    });
  }

  if (state.events.length) {
    doc.addPage();
    doc.setFontSize(12);
    doc.text("Jugada a jugada", 14, 18);
    autoTable(doc, {
      startY: 22,
      head: [["Período", "Reloj", "Equipo", "Acción"]],
      body: state.events.map((e) => [
        periodShort(e.period),
        formatGameClock(e.gameMs),
        state.teams[e.team].name,
        describeEvent(state, e),
      ]),
      theme: "striped",
      styles: { fontSize: 8 },
      headStyles: { fillColor: [30, 41, 59] },
    });
  }

  const slug = (s) => s.trim().replace(/[^\p{L}\p{N}]+/gu, "_") || "equipo";
  doc.save(`planilla_${slug(A.name)}_vs_${slug(B.name)}.pdf`);
}
