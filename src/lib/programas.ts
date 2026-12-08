/**
 * Programas y subprogramas del catálogo de servicios (`ServiceType.parent`).
 *
 * Vertikal, 8-dic-2026: «Functional e Hybrid no son programas, son parte de
 * CrossFit. Los programas solo son CrossFit, Pilates, Personals y Gym». Quien
 * tiene el programa reserva sus subprogramas sin que su plan los nombre (lo
 * decide el backend, `servicios_permitidos`), así que donde se ELIGEN servicios
 * —un plan, una solicitud, la ficha— sólo se ofrecen programas.
 *
 * Un subprograma que ya estaba elegido se sigue mostrando (con su programa en la
 * etiqueta): esconderlo dejaría un valor elegido que nadie ve ni puede quitar.
 */
type Servicio = { id: string; name: string; parent?: string | null; parent_name?: string | null };

export function etiquetaServicio(s: Servicio) {
  return s.parent_name ? `${s.name} (parte de ${s.parent_name})` : s.name;
}

/** Los programas del catálogo, más los subprogramas que ya están en `elegidos`. */
export function paraElegir<T extends Servicio>(catalogo: T[], elegidos: string[] = []): T[] {
  const ya = new Set(elegidos.map(String));
  return catalogo.filter((s) => !s.parent || ya.has(String(s.id)));
}
