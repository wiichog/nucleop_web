/**
 * Lenguaje de la rutina del día por disciplina (Vertikal, 30-nov-2026).
 *
 * «WOD» es vocabulario de CrossFit: las coaches de Pilates no lo entienden. Cada
 * servicio trae ya resuelto (backend, `apps/classes/rutina.py`) cómo se llama su
 * rutina (`routine_label`: «WOD», «Rutina del día»…), si registra resultados y si
 * tiene ranking. Aquí sólo se decide cómo se escribe en una frase.
 */

/** Nombre neutro cuando la pantalla mezcla disciplinas (o el backend es viejo). */
export const ETIQUETA_NEUTRA = "Rutina";

/** Cómo se llama la rutina de un servicio; sin dato (backend viejo, General) es «WOD». */
export function etiquetaDe(servicio?: { routine_label?: string | null } | null): string {
  return servicio?.routine_label?.trim() || "WOD";
}

/**
 * La etiqueta dentro de una frase: «Publicar rutina del día», pero «Publicar WOD»
 * (una sigla se queda en mayúsculas).
 */
export function enFrase(etiqueta: string): string {
  const primera = etiqueta.split(/\s+/)[0] ?? "";
  if (primera.length > 1 && primera === primera.toUpperCase()) return etiqueta;
  return etiqueta.charAt(0).toLowerCase() + etiqueta.slice(1);
}

/** Una sola etiqueta si todas coinciden; la neutra si se mezclan disciplinas. */
export function etiquetaComun(etiquetas: string[]): string {
  const distintas = [...new Set(etiquetas.map((e) => e.trim()).filter(Boolean))];
  return distintas.length === 1 ? distintas[0] : ETIQUETA_NEUTRA;
}
