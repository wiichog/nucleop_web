/**
 * Hooks de la recepción (Vertikal, 30-nov-2026): el horario de la semana y la
 * agenda de personal trainer que lleva el mostrador. Aparte de `hooks.ts` para no
 * engordarlo más; mismo cliente y mismas convenciones.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client";
import { getList } from "./hooks";
import type { GymClass, PtCoach, PtSlotsResponse, TrainingSession } from "./types";

/** Fecha local `YYYY-MM-DD` (la del gym: el panel corre en Guatemala). */
export const isoLocal = (d: Date) => d.toLocaleDateString("en-CA");

/**
 * Clases del gym entre dos fechas (incluidas). Va bajo el prefijo
 * `["gym-classes", gymId]` para que las mutaciones de clases la refresquen.
 */
export function useClasesDelRango(gymId: string, desde: string, hasta: string) {
  return useQuery({
    queryKey: ["gym-classes", gymId, "rango", desde, hasta],
    queryFn: () => getList<GymClass>(`/gym/${gymId}/classes?from=${desde}&to=${hasta}`),
    enabled: !!gymId && !!desde && !!hasta,
  });
}

/** Trainers del gym que ofrecen personal trainer, con su precio. */
export function usePtCoaches(gymId: string) {
  return useQuery({
    queryKey: ["pt-coaches", gymId],
    queryFn: () => getList<PtCoach>(`/gym/${gymId}/pt-coaches`),
    enabled: !!gymId,
  });
}

/** Horas libres de un trainer en un día (las calcula el backend con su agenda). */
export function usePtSlots(gymId: string, staffId: string | null, fecha: string) {
  return useQuery({
    queryKey: ["pt-slots", gymId, staffId, fecha],
    queryFn: async () =>
      (
        await api.get<PtSlotsResponse>(`/gym/${gymId}/pt-coaches/${staffId}/slots`, {
          params: { date_from: fecha, days: 1 },
        })
      ).data,
    enabled: !!gymId && !!staffId && !!fecha,
  });
}

/** Sesiones de PT del gym entre dos fechas (mostrador: admin y recepción). */
export function useSesionesPt(gymId: string, desde: string, hasta: string) {
  return useQuery({
    queryKey: ["pt-sessions", gymId, desde, hasta],
    queryFn: async () =>
      (
        await api.get<TrainingSession[]>(`/gym/${gymId}/pt-sessions`, {
          params: { from: desde, to: hasta },
        })
      ).data,
    enabled: !!gymId,
  });
}

export type CobroPt = "app" | "cash" | "bank_transfer" | "card";

function useInvalidarAgendaPt(gymId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["pt-sessions", gymId] });
    qc.invalidateQueries({ queryKey: ["pt-slots", gymId] });
    qc.invalidateQueries({ queryKey: ["payments", gymId] });
  };
}

/** Agenda una sesión: atleta (su membresía) + trainer + hora + cómo se cobra. */
export function useAgendarPt(gymId: string) {
  const invalidar = useInvalidarAgendaPt(gymId);
  return useMutation({
    mutationFn: async (body: {
      membership_id: string;
      coach: string;
      scheduled_at: string;
      cobro: CobroPt;
      billing_nit?: string;
      billing_name?: string;
    }) => (await api.post<TrainingSession>(`/gym/${gymId}/pt-sessions`, body)).data,
    onSuccess: invalidar,
  });
}

export function useCancelarPt(gymId: string) {
  const invalidar = useInvalidarAgendaPt(gymId);
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      (await api.post<TrainingSession>(`/gym/${gymId}/pt-sessions/${id}/cancel`, { reason: reason ?? "" }))
        .data,
    onSuccess: invalidar,
  });
}

export function useMoverPt(gymId: string) {
  const invalidar = useInvalidarAgendaPt(gymId);
  return useMutation({
    mutationFn: async ({ id, scheduled_at }: { id: string; scheduled_at: string }) =>
      (await api.post<TrainingSession>(`/gym/${gymId}/pt-sessions/${id}/reschedule`, { scheduled_at }))
        .data,
    onSuccess: invalidar,
  });
}
