// "2026-11-20T10:15:00" → "20/11/2026 10:15"
// El back manda la fecha como texto con la hora de Guatemala, así que solo se
// reacomoda (no se usa new Date, que la correría 6 horas creyendo que es UTC).
export function formatearFechaHora(texto: string): string {
  if (!texto || texto.length < 16) {
    return texto;
  }
  const anio = texto.slice(0, 4);
  const mes = texto.slice(5, 7);
  const dia = texto.slice(8, 10);
  const hora = texto.slice(11, 16);
  return dia + '/' + mes + '/' + anio + ' ' + hora;
}

// Fecha de hoy menos unos días, como "2026-10-24" (para los campos de fecha).
// Aquí sí se usa new Date: es la fecha de la computadora de quien usa la pantalla.
export function fechaHaceDias(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return anio + '-' + mes + '-' + dia;
}
