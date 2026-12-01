/**
 * Rutinas personalizadas por atleta (Vertikal, punto 12): el programa que el
 * trainer le arma a UN atleta. Aparte de `hooks.ts` para no engordarlo; mismo
 * cliente y mismas convenciones. Tipos del contrato generado (OpenAPI).
 *
 * El backend decide quién ve qué: el admin, todos los programas del gym; el
 * coach, sólo los que tiene asignados. Aquí no se filtra nada por rol.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import { getList } from "./hooks";
import type { components } from "./schema";

type S = components["schemas"];
export type ProgramaPersonal = S["ProgramaPersonal"];
export type ProgramaPersonalDetalle = S["ProgramaPersonalDetalle"];
export type SesionPersonal = S["SesionPersonal"];
export type SesionPersonalResumen = S["SesionPersonalResumen"];
export type BloquePersonal = S["BloquePersonal"];
export type EstadoProgramaPersonal = S["EstadoProgramaPersonal"];
export type AtletaCandidato = S["AtletaCandidato"];
export type TrainerOpcion = S["TrainerOpcion"];
export type ProgramaPersonalInput = S["ProgramaPersonalInput"];

/** Lo que se manda de un bloque al guardar (sin los campos que calcula el backend). */
export type BloquePersonalInput = Partial<
  Omit<BloquePersonal, "order" | "kind_display" | "resultado" | "results_count">
> & { title: string };

const raiz = (gymId: string) => `/gym/${gymId}/rutinas-personales`;
const CLAVE = "rutinas-personales";

export const ESTADOS_PROGRAMA: { value: EstadoProgramaPersonal; label: string; color: string }[] = [
  { value: "borrador", label: "Borrador", color: "gray" },
  { value: "activo", label: "Activo", color: "teal" },
  { value: "terminado", label: "Terminado", color: "blue" },
  { value: "archivado", label: "Archivado", color: "dark" },
];

export function useProgramasPersonales(gymId: string, filtros: { athlete?: string; estado?: string } = {}) {
  const params = new URLSearchParams();
  if (filtros.athlete) params.set("athlete", filtros.athlete);
  if (filtros.estado) params.set("estado", filtros.estado);
  const q = params.toString();
  return useQuery({
    queryKey: [CLAVE, gymId, "lista", filtros.athlete ?? "", filtros.estado ?? ""],
    queryFn: () => getList<ProgramaPersonal>(`${raiz(gymId)}${q ? `?${q}` : ""}`),
    enabled: !!gymId,
  });
}

export function useProgramaPersonal(gymId: string, id: string | null) {
  return useQuery({
    queryKey: [CLAVE, gymId, "programa", id],
    queryFn: async () => (await api.get<ProgramaPersonalDetalle>(`${raiz(gymId)}/${id}`)).data,
    enabled: !!gymId && !!id,
  });
}

export function useSesionPersonal(gymId: string, id: string | null) {
  return useQuery({
    queryKey: [CLAVE, gymId, "sesion", id],
    queryFn: async () => (await api.get<SesionPersonal>(`${raiz(gymId)}/sesiones/${id}`)).data,
    enabled: !!gymId && !!id,
  });
}

export function useAtletasCandidatos(gymId: string, buscar: string, enabled = true) {
  return useQuery({
    queryKey: [CLAVE, gymId, "atletas", buscar],
    queryFn: async () =>
      (await api.get<AtletaCandidato[]>(`${raiz(gymId)}/atletas`, { params: { q: buscar || undefined } })).data,
    enabled: !!gymId && enabled,
  });
}

export function useTrainersPersonal(gymId: string, enabled = true) {
  return useQuery({
    queryKey: [CLAVE, gymId, "trainers"],
    queryFn: async () => (await api.get<TrainerOpcion[]>(`${raiz(gymId)}/trainers`)).data,
    enabled: !!gymId && enabled,
  });
}

/** Toda mutación refresca la sección entera: lista, programa y sesión abiertos. */
function useMutacion<V, R>(gymId: string, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: [CLAVE, gymId] }),
  });
}

export function useCrearPrograma(gymId: string) {
  return useMutacion(gymId, async (datos: ProgramaPersonalInput) =>
    (await api.post<ProgramaPersonalDetalle>(raiz(gymId), datos)).data,
  );
}

export function useEditarPrograma(gymId: string) {
  return useMutacion(gymId, async ({ id, ...datos }: Partial<ProgramaPersonalInput> & { id: string }) =>
    (await api.patch<ProgramaPersonalDetalle>(`${raiz(gymId)}/${id}`, datos)).data,
  );
}

export function useBorrarPrograma(gymId: string) {
  return useMutacion(gymId, async (id: string) => {
    await api.delete(`${raiz(gymId)}/${id}`);
  });
}

export function useDuplicarPrograma(gymId: string) {
  return useMutacion(
    gymId,
    async ({ id, ...datos }: { id: string; athlete?: string; nombre?: string; fecha_inicio?: string | null }) =>
      (await api.post<ProgramaPersonalDetalle>(`${raiz(gymId)}/${id}/duplicar`, datos)).data,
  );
}

export function useCopiarSemana(gymId: string) {
  return useMutacion(gymId, async ({ id, desde, hacia }: { id: string; desde: string; hacia?: string }) =>
    (await api.post<ProgramaPersonalDetalle>(`${raiz(gymId)}/${id}/copiar-semana`, { desde, hacia })).data,
  );
}

export type SesionInput = {
  fecha?: string;
  titulo?: string;
  notas?: string;
  bloques?: BloquePersonalInput[];
};

export function useGuardarSesion(gymId: string) {
  return useMutacion(
    gymId,
    async ({ programaId, sesionId, ...datos }: SesionInput & { programaId: string; sesionId?: string }) =>
      sesionId
        ? (await api.patch<SesionPersonal>(`${raiz(gymId)}/sesiones/${sesionId}`, datos)).data
        : (await api.post<SesionPersonal>(`${raiz(gymId)}/${programaId}/sesiones`, datos)).data,
  );
}

export function useDuplicarSesion(gymId: string) {
  return useMutacion(gymId, async ({ id, fecha }: { id: string; fecha?: string }) =>
    (await api.post<SesionPersonal>(`${raiz(gymId)}/sesiones/${id}/duplicar`, { fecha })).data,
  );
}

export function useBorrarSesion(gymId: string) {
  return useMutacion(gymId, async (id: string) => {
    await api.delete(`${raiz(gymId)}/sesiones/${id}`);
  });
}

export function useAnotarResultado(gymId: string) {
  return useMutacion(
    gymId,
    async ({ sesionId, ...datos }: { sesionId: string; bloque: string; raw_score: string; notes?: string }) =>
      (await api.post(`${raiz(gymId)}/sesiones/${sesionId}/resultados`, datos)).data,
  );
}

export function useCompletarSesion(gymId: string) {
  return useMutacion(gymId, async ({ sesionId, comentario }: { sesionId: string; comentario?: string }) =>
    (await api.post<SesionPersonal>(`${raiz(gymId)}/sesiones/${sesionId}/completar`, { comentario })).data,
  );
}

export function useComentarSesion(gymId: string) {
  return useMutacion(gymId, async ({ sesionId, texto }: { sesionId: string; texto: string }) =>
    (await api.post<SesionPersonal>(`${raiz(gymId)}/sesiones/${sesionId}/comentarios`, { texto })).data,
  );
}

// --- Utilidades puras (cubiertas por tests) ----------------------------------

/** Lunes (`YYYY-MM-DD`) de la semana de una fecha `YYYY-MM-DD`, sin zona horaria. */
export function lunesDe(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d));
  const dia = (f.getUTCDay() + 6) % 7; // 0 = lunes
  f.setUTCDate(f.getUTCDate() - dia);
  return f.toISOString().slice(0, 10);
}

/** Suma días a una fecha `YYYY-MM-DD`. */
export function sumarDias(iso: string, dias: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d + dias));
  return f.toISOString().slice(0, 10);
}

/** Sesiones agrupadas por semana (lunes), en orden. */
export function porSemana<T extends { fecha: string }>(sesiones: T[]): { lunes: string; sesiones: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const s of [...sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const l = lunesDe(s.fecha);
    grupos.set(l, [...(grupos.get(l) ?? []), s]);
  }
  return [...grupos.entries()].map(([lunes, ss]) => ({ lunes, sesiones: ss }));
}

/** «lun 3 dic» para una fecha `YYYY-MM-DD` (sin correrse de día por zona horaria). */
export function fechaLarga(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-GT", { weekday: "short", day: "numeric", month: "short" });
}

/** Los bloques de una sesión guardada, listos para el editor de bloques del WOD. */
export function bloquesParaEditar(bloques: BloquePersonal[]): (BloquePersonalInput & { results_count?: number })[] {
  return [...bloques]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(({ order: _o, kind_display: _k, resultado: _r, ...resto }) => ({
      ...resto,
      description: resto.description ?? "",
    }));
}
