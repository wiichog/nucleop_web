import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, mientrasCambiaLaSesion, tokenStore } from "./client";
// Contrato generado del OpenAPI (`npm run gen:api`). Se usa para los componentes
// que aún no tienen alias en `types.ts` (puerta de recepción `Access*`).
import type { components } from "./schema";
import {
  AltaGimnasio,
  Appeal,
  AuditLog,
  Dashboard,
  ModerationSignal,
  MotivoModeracion,
  PendingSummary,
  GymClass,
  GymCheckin,
  GymAdmin,
  GymCreado,
  GymStaffAdmin,
  InvitationInput,
  JoinRequest,
  Membership,
  MembershipDetail,
  Paginated,
  Payment,
  Plan,
  PlanOffer,
  BillingGroup,
  FeedItem,
  AthleteOfMonth,
  ErpProduct,
  ProductOrder,
  ErpMovement,
  ErpSale,
  ErpExpense,
  ErpPnl,
  ErpBranch,
  GymClub,
  Coach,
  CoachPayout,
  CoachSummary,
  CoachRequest,
  ServiceType,
  ClassSchedule,
  DropinProduct,
  Wod,
  WodImportConflict,
  WodImportPrompt,
  WodImportPublish,
  WodImportResult,
  WodPartsFromText,
  WodPartInput,
  WodResult,
  BugReport,
  BugReportConfig,
  BugReportDetail,
  ClubAnnouncement,
  ClubContentKind,
  ClubContentRow,
  ClubProfileEditable,
  Chargeback,
  ChargebackStatus,
  ErpPurchaseOrder,
  ErpSupplier,
  ExpenseCategoryInput,
  GymAnnouncement,
  GymStatement,
  InventoryCountResult,
  MovementType,
  InventoryValuation,
  Payout,
  PlatformStatements,
  ProductOrderStatus,
  PurchaseOrderStatus,
  ReturnStatus,
  ShippingInfo,
} from "./types";

// Del contrato generado, no a mano: así el rol trae `gym_name`/`club_name` en
// cuanto el backend los sirve, que es de donde el selector de contexto rotula.
export type Role = components["schemas"]["StaffRole"];

interface Me {
  email: string;
  is_superuser: boolean;
  must_change_password?: boolean;
  // `false` si la cuenta entra con Google, Facebook o Apple y no tiene contraseña.
  // Opcional: un backend anterior al campo no lo manda.
  has_usable_password?: boolean;
  roles: Role[];
  // El backend (`AthleteMeSerializer`) siempre manda este bloque; el panel no lo
  // declaraba y por eso no podía saludar a nadie por su nombre. Es `null` sólo si
  // la cuenta no tiene perfil de atleta.
  athlete?: {
    first_name: string;
    last_name: string;
    photo_url: string | null;
  } | null;
}

// Trae la lista COMPLETA siguiendo la paginación por cursor del backend (DRF
// pagina a 25). Sin esto, las tablas con +25 filas se truncaban a la 1ra página
// y el orden/búsqueda del cliente solo operaba sobre esas 25.
export async function getList<T>(url: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  for (let guard = 0; guard < 50; guard++) {
    const sep: string = url.includes("?") ? "&" : "?";
    const reqUrl: string = cursor ? `${url}${sep}cursor=${encodeURIComponent(cursor)}` : url;
    const resp = await api.get<T[] | Paginated<T>>(reqUrl);
    const data: T[] | Paginated<T> = resp.data;
    if (Array.isArray(data)) return data;
    out.push(...data.results);
    const next: string | null = data.next;
    if (!next) break;
    const m: RegExpMatchArray | null = next.match(/[?&]cursor=([^&]+)/);
    cursor = m ? decodeURIComponent(m[1]) : null;
    if (!cursor) break;
  }
  return out;
}

/**
 * Invalida el resumen de pendientes del gym (badge del menú lateral + campana).
 * Toda acción que RESUELVE un pendiente (aprobar solicitud, moderar un post,
 * cobrar a un moroso, entregar un pedido, publicar el WOD…) tiene que llamarla:
 * si no, el contador se queda mintiendo hasta el refetch automático de 60 s y el
 * admin vuelve a entrar a una bandeja ya vacía.
 */
function invalidarPendientes(qc: QueryClient, gymId: string) {
  qc.invalidateQueries({ queryKey: ["pending-summary", gymId] });
}

export function useLogin() {
  return useMutation({
    mutationFn: async (creds: { email: string; password: string }) => {
      const { data } = await api.post("/auth/login", creds);
      tokenStore.set(data.access, data.refresh);
      return data;
    },
  });
}

export function useSocialLogin() {
  return useMutation({
    mutationFn: async (payload: { provider: "google" | "facebook"; token: string }) => {
      const { data } = await api.post("/auth/social", payload);
      tokenStore.set(data.access, data.refresh);
      return data;
    },
  });
}

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => (await api.get<Me>("/me")).data,
    enabled: !!tokenStore.access,
    // Si /me falló, que otra pantalla lo lea NO lo vuelve a pedir. Sin datos, el
    // reintento devuelve la consulta a `pending`: el `Protected` vuelve al spinner,
    // desmonta la página y, al fallar, la monta otra vez, que lo reintenta… Un
    // bucle que escondía el error tras un spinner eterno y, durante un 429 del box,
    // mandaba 4 refresh cada 7 s por panel abierto. Se reintenta con el botón
    // «Reintentar» de `NoGymAssigned` o al volver a la pestaña.
    retryOnMount: false,
  });
}

export function useDashboard(gymId: string, from?: string, to?: string) {
  const q = from && to ? `?from=${from}&to=${to}` : "";
  return useQuery({
    queryKey: ["dashboard", gymId, from ?? "", to ?? ""],
    queryFn: async () => (await api.get<Dashboard>(`/gym/${gymId}/dashboard${q}`)).data,
    enabled: !!gymId,
  });
}

/**
 * Resumen de pendientes del gym (badge de notificaciones + dashboard).
 * Se refresca solo cada 60s para mantener el badge vivo sin saturar la API.
 */
export function usePendingSummary(gymId: string) {
  return useQuery({
    queryKey: ["pending-summary", gymId],
    queryFn: async () =>
      (await api.get<PendingSummary>(`/gym/${gymId}/pending-summary`)).data,
    enabled: !!gymId,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Cambia la contraseña de quien está en el panel y se queda con el par de tokens
 * que devuelve el backend.
 *
 * Cambiarla CIERRA todas las sesiones (`accounts/services.py:revocar_sesiones`
 * manda a la blacklist el refresh del login y `CHECK_REVOKE_TOKEN` ata cada token
 * al hash de la contraseña), y por eso la respuesta trae un par nuevo. Descartarlo
 * sacaba al propio admin: veía «Contraseña actualizada» y la siguiente petición
 * (el pending-summary, a los ≤60 s) daba 401; el refresh viejo o estaba revocado o
 * renovaba un access atado todavía a la contraseña anterior, y el interceptor lo
 * mandaba a /login sin explicación. Mismo arreglo que `useChangePassword` del app.
 *
 * Va dentro de `mientrasCambiaLaSesion`: un 401 de otra petición que llegue
 * mientras el cambio viaja espera el par nuevo en vez de renovar con el refresh
 * de antes, que ya murió o renueva un access atado a la contraseña vieja.
 */
export function usePasswordChange() {
  return useMutation({
    mutationFn: (body: { current_password?: string; new_password: string }) =>
      mientrasCambiaLaSesion(async () => {
        const { data } = await api.post<components["schemas"]["TokenPair"]>(
          "/auth/password-change",
          body,
        );
        // Antes de devolver, como el app: cuando `mutateAsync` resuelve y la
        // página dice «Contraseña actualizada», la próxima petición ya sale con el
        // access nuevo. Sin par en la respuesta no se toca nada: guardar
        // `undefined` dejaría la cadena «undefined» como token.
        if (data?.access) tokenStore.set(data.access, data.refresh);
        return data;
      }),
  });
}

/** `enabled=false` para quien no administra el gym: el backend le da 403. */
export function useAtRisk(gymId: string, enabled = true) {
  return useQuery({
    queryKey: ["at-risk", gymId],
    queryFn: () => getList<Membership>(`/gym/${gymId}/retention/at-risk`),
    enabled: !!gymId && enabled,
  });
}

export function useOverdue(gymId: string) {
  return useQuery({
    queryKey: ["overdue", gymId],
    queryFn: () => getList<Membership>(`/gym/${gymId}/overdue`),
    enabled: !!gymId,
  });
}

export function useMemberships(gymId: string) {
  return useQuery({
    queryKey: ["memberships", gymId],
    queryFn: () => getList<Membership>(`/gym/${gymId}/memberships`),
    enabled: !!gymId,
  });
}

export function usePlans(gymId: string) {
  return useQuery({
    queryKey: ["plans", gymId],
    queryFn: () => getList<Plan>(`/gym/${gymId}/plans`),
    enabled: !!gymId,
  });
}

export function useGymPayments(gymId: string) {
  return useQuery({
    queryKey: ["payments", gymId],
    queryFn: () => getList<Payment>(`/gym/${gymId}/payments`),
    enabled: !!gymId,
  });
}

export function useRegisterManualPayment(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      membership_id: string;
      /** Plan que se cobra. Si es otro, el backend se lo asigna a la membresía. */
      plan_id?: string | null;
      amount: string;
      method: "cash" | "bank_transfer";
      proof_file?: File;
    }) => {
      const form = new FormData();
      form.append("membership_id", body.membership_id);
      if (body.plan_id) form.append("plan_id", body.plan_id);
      form.append("amount", body.amount);
      form.append("method", body.method);
      if (body.proof_file) form.append("proof_file", body.proof_file);
      return (await api.post<Payment>(`/gym/${gymId}/payments/manual`, form)).data;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["payments", gymId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
      qc.invalidateQueries({ queryKey: ["overdue", gymId] });
      // Un pago manual activa la membresía y saca al atleta de morosos: la ficha,
      // el riesgo, el dashboard y el badge tienen que reflejarlo al instante.
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId, vars.membership_id] });
      qc.invalidateQueries({ queryKey: ["at-risk", gymId] });
      qc.invalidateQueries({ queryKey: ["dashboard", gymId] });
      // Con plan: si la membresía se activó, su solicitud sale de la bandeja.
      if (vars.plan_id) qc.invalidateQueries({ queryKey: ["join-requests", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useRefundPayment(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ paymentId, amount }: { paymentId: string; amount: string }) =>
      (await api.post<Payment>(`/gym/${gymId}/payments/${paymentId}/refund`, { amount })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payments", gymId] });
      qc.invalidateQueries({ queryKey: ["audit", gymId] });
      // El reembolso es un registro NUEVO (histórico inmutable): la ficha del
      // atleta y el dashboard lo tienen que ver sin recargar la página.
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
      qc.invalidateQueries({ queryKey: ["dashboard", gymId] });
    },
  });
}

/**
 * Reintenta la emisión de la factura electrónica (FEL) de un pago desde el panel.
 * Hasta ahora una FEL fallida solo se podía reintentar desde el Django admin, que
 * el staff del gimnasio no tiene.
 *
 * Es IDEMPOTENTE: una factura ya certificada NO se vuelve a mandar a la SAT; a lo
 * sumo repone el enlace al documento si faltaba. Tampoco toca el dinero del pago
 * (`amount`, `status`, recargo): solo su estado de emisión.
 * 400 `fel_not_applicable` (pago no exitoso o monto ≤ 0) · 502 `fel_failed` con el
 * motivo del certificador en `detail`.
 */
export function useRetryFel(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (paymentId: string) =>
      (await api.post<Payment>(`/gym/${gymId}/payments/${paymentId}/fel/retry`, {})).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payments", gymId] });
      // El reintento deja rastro en la bitácora (`fel_retry` / `fel_retry_failed`).
      qc.invalidateQueries({ queryKey: ["audit", gymId] });
    },
  });
}

export function usePasswordResetRequest() {
  return useMutation({
    mutationFn: async (email: string) =>
      (await api.post("/auth/password-reset", { email: email.trim().toLowerCase() })).data,
  });
}

export function usePasswordResetConfirm() {
  return useMutation({
    mutationFn: async (body: { uid: string; token: string; password: string }) =>
      (await api.post("/auth/password-reset/confirm", body)).data,
  });
}

export function useMembershipDetail(gymId: string, membershipId: string) {
  return useQuery({
    queryKey: ["membership-detail", gymId, membershipId],
    queryFn: async () =>
      (await api.get<MembershipDetail>(`/gym/${gymId}/memberships/${membershipId}`)).data,
    enabled: !!gymId && !!membershipId,
  });
}

export function useJoinRequests(gymId: string) {
  return useQuery({
    queryKey: ["join-requests", gymId],
    queryFn: () => getList<JoinRequest>(`/gym/${gymId}/join-requests`),
    enabled: !!gymId,
  });
}

export function useInviteAthlete(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: InvitationInput) =>
      (await api.post<JoinRequest>(`/gym/${gymId}/invitations`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["join-requests", gymId] }),
  });
}

export function useDecideJoinRequest(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      requestId,
      decision,
      comment,
    }: {
      requestId: string;
      decision: "approve" | "reject" | "offer_trial" | "request_info";
      comment?: string;
    }) =>
      (
        await api.post<JoinRequest>(`/gym/${gymId}/join-requests/${requestId}/decide`, {
          decision,
          comment,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["join-requests", gymId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useResetAthletePassword(gymId: string) {
  return useMutation({
    mutationFn: async (membershipId: string) =>
      (await api.post(`/gym/${gymId}/memberships/${membershipId}/reset-password`, {})).data,
  });
}

export function useSendReminder(gymId: string) {
  return useMutation({
    mutationFn: async ({
      membershipId,
      message,
      channel = "push",
    }: {
      membershipId: string;
      message?: string;
      channel?: "push" | "email" | "both";
    }) =>
      (await api.post(`/gym/${gymId}/memberships/${membershipId}/reminder`, { message, channel }))
        .data,
  });
}

export function useEditAthleteProfile(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      membershipId,
      ...body
    }: {
      membershipId: string;
      first_name?: string;
      last_name?: string;
      birth_date?: string | null;
      emergency_contact?: Record<string, unknown> | null;
    }) => (await api.patch(`/gym/${gymId}/memberships/${membershipId}/athlete`, body)).data,
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId, vars.membershipId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
    },
  });
}

/**
 * Asigna plan (y opcionalmente cuota personalizada / oferta) a una membresía.
 *
 * **`customFee` tiene tres valores con tres significados distintos**, y por eso no
 * se colapsa con `|| null`:
 *
 *   - `undefined` → la clave `custom_fee` **no viaja**: no se toca la cuota.
 *   - `null`      → viaja `custom_fee: null`: se pide **QUITAR** la cuota
 *                   personalizada y volver al precio del plan.
 *   - `"350.00"`  → se fija esa cuota.
 *
 * El backend ya lee la PRESENCIA de la clave (`if "custom_fee" in validated_data`),
 * así que el `null` explícito sí quita la cuota. Además rechaza importes negativos
 * con 400: un dedazo de signo en la cuota es un cobro con signo invertido.
 *
 * Sirve igual para un socio ACTIVO (cambiarle plan o cuota a mitad de ciclo) que
 * para una alta nueva, pero **no hace lo mismo**: sobre una relación activa solo
 * cambia el plan y la cuota, mientras que sobre una que aún no lo está
 * (`approved_no_plan`, `trial`, `expired`, `paused`) la ACTIVA y le fija un
 * vencimiento nuevo contado desde hoy. Quien pinte el formulario tiene que
 * decírselo al operador antes de que apriete Guardar.
 */
export function useAssignPlan(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      membershipId,
      planId,
      customFee,
      offerId,
      serviceTypeIds,
      startDate,
      renewalDate,
    }: {
      membershipId: string;
      planId: string;
      /**
       * Periodo puesto a mano, `YYYY-MM-DD` (solo admin; la recepción recibe 403).
       * Mandan sobre lo calculado y NO registran pago. `undefined` = no tocarlas.
       */
      startDate?: string;
      renewalDate?: string;
      /** `null` = quitar la cuota personalizada · `undefined` = no tocarla. */
      customFee?: string | null;
      offerId?: string;
      /**
       * Servicios que puede reservar (solo admin; la recepción recibe 403).
       * `[]` = los de su plan · `undefined` = no tocarlos.
       */
      serviceTypeIds?: string[];
    }) =>
      (
        await api.post<Membership>(`/gym/${gymId}/memberships/${membershipId}/assign-plan`, {
          plan_id: planId,
          ...(customFee === undefined ? {} : { custom_fee: customFee }),
          offer_id: offerId || null,
          ...(serviceTypeIds === undefined ? {} : { service_type_ids: serviceTypeIds }),
          ...(startDate ? { start_date: startDate } : {}),
          ...(renewalDate ? { renewal_date: renewalDate } : {}),
        })
      ).data,
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["join-requests", gymId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
      // Asignar plan ACTIVA la membresía (decisión del dueño): la ficha abierta, la
      // morosidad y el badge de solicitudes quedaban desfasados.
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId, vars.membershipId] });
      qc.invalidateQueries({ queryKey: ["overdue", gymId] });
      qc.invalidateQueries({ queryKey: ["at-risk", gymId] });
      qc.invalidateQueries({ queryKey: ["dashboard", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

/**
 * Servicios que puede ver y reservar UNA membresía (solo admin). `[]` = volver a
 * los de su plan. El backend es quien filtra el calendario y la rutina del atleta.
 */
export function useSetMembershipServices(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      membershipId,
      serviceTypeIds,
    }: {
      membershipId: string;
      serviceTypeIds: string[];
    }) =>
      (
        await api.put<Membership>(`/gym/${gymId}/memberships/${membershipId}/services`, {
          service_type_ids: serviceTypeIds,
        })
      ).data,
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId, vars.membershipId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
    },
  });
}

/**
 * Renovación automática y método de cobro preferido de UNA membresía.
 *
 * Viaja por `assign-plan`, que es el único endpoint de escritura de la relación,
 * y se manda a propósito SIN `plan_id`: mandarlo re-activaría una membresía
 * pausada o vencida (ver AssignPlanView), y aquí solo se corrige la preferencia
 * de cobro. La página compara la respuesta con lo pedido antes de cantar éxito.
 */
export function useUpdateMembershipBilling(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      membershipId,
      ...body
    }: {
      membershipId: string;
      auto_renew?: boolean;
      payment_method_pref?: "card" | "cash" | "bank_transfer";
    }) =>
      (await api.post<Membership>(`/gym/${gymId}/memberships/${membershipId}/assign-plan`, body))
        .data,
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId, vars.membershipId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
    },
  });
}

/** Invalida todo lo que depende del ESTADO de una membresía (ficha, listas, badges). */
function invalidarMembresia(qc: QueryClient, gymId: string, membershipId?: string) {
  qc.invalidateQueries({ queryKey: ["memberships", gymId] });
  qc.invalidateQueries({
    queryKey: membershipId
      ? ["membership-detail", gymId, membershipId]
      : ["membership-detail", gymId],
  });
  qc.invalidateQueries({ queryKey: ["overdue", gymId] });
  qc.invalidateQueries({ queryKey: ["at-risk", gymId] });
  qc.invalidateQueries({ queryKey: ["dashboard", gymId] });
  invalidarPendientes(qc, gymId);
}

/**
 * Congela la membresía (viaje, lesión). Al reanudar, el vencimiento se corre los
 * días que duró la pausa: el atleta no pierde lo que ya pagó. La transición pasa
 * por `transicionar()` en el backend, nunca se toca el estado a mano.
 *
 * 400 `pause_invalid` si la fecha de retorno no es futura o la transición no es
 * válida; 404 si la membresía no es de ESTE gym; 403 si no es gym_admin de él.
 */
export function usePauseMembership(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      membershipId,
      reason,
      return_date,
    }: {
      membershipId: string;
      /** Nota interna del gym (≤200). NO viaja al atleta. */
      reason?: string;
      /** "YYYY-MM-DD" futura, o null si no se sabe cuándo vuelve. */
      return_date?: string | null;
    }) =>
      (
        await api.post<Membership>(`/gym/${gymId}/memberships/${membershipId}/pause`, {
          reason: reason ?? "",
          return_date: return_date ?? null,
        })
      ).data,
    onSuccess: (_d, vars) => invalidarMembresia(qc, gymId, vars.membershipId),
  });
}

/** Reanuda una membresía pausada. 400 `resume_invalid` si no estaba pausada. */
export function useResumeMembership(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (membershipId: string) =>
      (await api.post<Membership>(`/gym/${gymId}/memberships/${membershipId}/resume`, {})).data,
    onSuccess: (_d, membershipId) => invalidarMembresia(qc, gymId, membershipId),
  });
}

// --- Cobranza: estado de cuenta del gym y depósitos de la plataforma ---

/**
 * Estado de cuenta del gym con Nucleo (`?period=YYYY-MM`; por defecto el mes en
 * curso). Solo cuenta el dinero que pasó por la PASARELA: los pagos manuales ya
 * los cobró el gym. 400 `period_invalid` si el periodo no es YYYY-MM.
 */
export function useGymStatement(gymId: string, period?: string) {
  const q = period ? `?period=${period}` : "";
  return useQuery({
    queryKey: ["billing-statement", gymId, period ?? "actual"],
    queryFn: async () =>
      (await api.get<GymStatement>(`/gym/${gymId}/billing/statement${q}`)).data,
    enabled: !!gymId,
  });
}

/** Liquidación de TODOS los gyms del periodo + lo que ganó Nucleo (superadmin). */
export function usePlatformStatements(period: string | undefined, enabled: boolean) {
  const q = period ? `?period=${period}` : "";
  return useQuery({
    queryKey: ["platform-statements", period ?? "actual"],
    queryFn: async () =>
      (await api.get<PlatformStatements>(`/platform/billing/statements${q}`)).data,
    enabled,
  });
}

/** Depósitos de la red (superadmin). Ambos filtros son opcionales. Sin paginar. */
export function usePlatformPayouts(
  filtro: { period?: string; gymId?: string },
  enabled: boolean,
) {
  const qs = new URLSearchParams();
  if (filtro.period) qs.set("period", filtro.period);
  if (filtro.gymId) qs.set("gym_id", filtro.gymId);
  const query = qs.toString();
  return useQuery({
    queryKey: ["platform-payouts", filtro.period ?? "", filtro.gymId ?? ""],
    queryFn: async () =>
      (await api.get<Payout[]>(`/platform/billing/payouts${query ? `?${query}` : ""}`)).data,
    enabled,
  });
}

/**
 * Genera (o refresca) el payout de un gym para un periodo. Es IDEMPOTENTE: el
 * mismo gym+periodo devuelve el mismo registro actualizado, no crea otro.
 * 400 `payout_invalid`.
 */
export function useGeneratePlatformPayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { gym_id: string; period: string }) =>
      (await api.post<Payout>("/platform/billing/payouts", body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-payouts"] });
      // El statement del gym y el de la red muestran el payout del periodo.
      qc.invalidateQueries({ queryKey: ["platform-statements"] });
      qc.invalidateQueries({ queryKey: ["billing-statement"] });
    },
  });
}

/**
 * Marca el depósito como ejecutado. `reference` (la referencia bancaria) es
 * OBLIGATORIA: sin ella no hay rastro de que el dinero salió.
 * 400 `payout_invalid` si falta o si ya estaba depositado.
 */
export function usePayPlatformPayout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      payoutId,
      reference,
      executed_at,
      notes,
    }: {
      payoutId: string;
      reference: string;
      executed_at?: string;
      notes?: string;
    }) =>
      (
        await api.post<Payout>(`/platform/billing/payouts/${payoutId}/pay`, {
          reference,
          executed_at,
          notes,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-payouts"] });
      qc.invalidateQueries({ queryKey: ["platform-statements"] });
      qc.invalidateQueries({ queryKey: ["billing-statement"] });
    },
  });
}

export function useCreatePlan(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      price: string;
      duration_days: number;
      class_limit?: number | null;
      special_classes_access?: boolean;
      open_gym_access?: boolean;
      auto_renew_default?: boolean;
      benefits?: Record<string, unknown> | null;
      noshow_penalty?: Record<string, unknown> | null;
      service_types?: string[];
      group_kind?: "" | "family" | "corporate";
      max_members?: number | null;
    }) => (await api.post<Plan>(`/gym/${gymId}/plans`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plans", gymId] }),
  });
}

export function usePlanOffers(gymId: string) {
  return useQuery({
    queryKey: ["plan-offers", gymId],
    queryFn: () => getList<PlanOffer>(`/gym/${gymId}/plans/offers`),
    enabled: !!gymId,
  });
}

export function useUpdatePlan(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<Plan> }) =>
      (await api.patch<Plan>(`/gym/${gymId}/plans/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plans", gymId] }),
  });
}

export function useDeletePlan(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/gym/${gymId}/plans/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plans", gymId] }),
  });
}

// --------------------------------------------------------------------------- //
// Plan familiar / empresarial (cuentas pagadoras)
// --------------------------------------------------------------------------- //

/** Toca grupos Y membresías: agregar o quitar a alguien le cambia el plan. */
function invalidarGrupos(qc: QueryClient, gymId: string) {
  qc.invalidateQueries({ queryKey: ["billing-groups", gymId] });
  qc.invalidateQueries({ queryKey: ["memberships", gymId] });
}

export function useBillingGroups(gymId: string, includeClosed = false) {
  return useQuery({
    queryKey: ["billing-groups", gymId, includeClosed],
    queryFn: () =>
      getList<BillingGroup>(
        `/gym/${gymId}/billing-groups${includeClosed ? "?include_closed=1" : ""}`,
      ),
    enabled: !!gymId,
  });
}

export type BillingGroupCreateBody = components["schemas"]["BillingGroupCreate"];

export function useCreateBillingGroup(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: BillingGroupCreateBody) =>
      (await api.post<BillingGroup>(`/gym/${gymId}/billing-groups`, body)).data,
    onSuccess: () => invalidarGrupos(qc, gymId),
  });
}

export function useUpdateBillingGroup(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: components["schemas"]["PatchedBillingGroupUpdate"];
    }) => (await api.patch<BillingGroup>(`/gym/${gymId}/billing-groups/${id}`, body)).data,
    onSuccess: () => invalidarGrupos(qc, gymId),
  });
}

export function useAddBillingGroupMember(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: components["schemas"]["BillingGroupAddMember"];
    }) =>
      (await api.post<BillingGroup>(`/gym/${gymId}/billing-groups/${id}/members`, body)).data,
    onSuccess: () => invalidarGrupos(qc, gymId),
  });
}

export function useRemoveBillingGroupMember(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, membershipId }: { id: string; membershipId: string }) =>
      (await api.delete<BillingGroup>(`/gym/${gymId}/billing-groups/${id}/members/${membershipId}`))
        .data,
    onSuccess: () => invalidarGrupos(qc, gymId),
  });
}

export function useAddBillingGroupDependent(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: components["schemas"]["DependentCreate"];
    }) =>
      (await api.post<BillingGroup>(`/gym/${gymId}/billing-groups/${id}/dependents`, body)).data,
    onSuccess: () => invalidarGrupos(qc, gymId),
  });
}

export function useCloseBillingGroup(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.post<BillingGroup>(`/gym/${gymId}/billing-groups/${id}/close`)).data,
    onSuccess: () => invalidarGrupos(qc, gymId),
  });
}

export function useCreatePlanOffer(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      offer_type: "percent" | "free_months";
      value: string;
      plan?: string | null;
      valid_from?: string | null;
      valid_to?: string | null;
    }) => (await api.post<PlanOffer>(`/gym/${gymId}/plans/offers`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan-offers", gymId] }),
  });
}

export function useTogglePlanOffer(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ offerId, is_active }: { offerId: string; is_active: boolean }) =>
      (await api.patch<PlanOffer>(`/gym/${gymId}/plans/offers/${offerId}`, { is_active })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan-offers", gymId] }),
  });
}

export function useDeletePlanOffer(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (offerId: string) =>
      (await api.delete(`/gym/${gymId}/plans/offers/${offerId}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan-offers", gymId] }),
  });
}

export function useGymClasses(gymId: string) {
  return useQuery({
    queryKey: ["gym-classes", gymId],
    queryFn: () => getList<GymClass>(`/gym/${gymId}/classes`),
    enabled: !!gymId,
  });
}

/** Clases pasadas del gym (últimos 60 días, hasta ayer) para la pestaña "Pasado". */
export function useGymPastClasses(gymId: string) {
  const iso = (d: Date) => d.toLocaleDateString("en-CA");
  const hoy = new Date();
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  const desde = new Date(hoy);
  desde.setDate(hoy.getDate() - 60);
  return useQuery({
    // Bajo el prefijo ["gym-classes", gymId] para que las mutaciones de clases
    // (cancelar/eliminar/editar) también refresquen esta lista.
    queryKey: ["gym-classes", gymId, "past", iso(ayer)],
    queryFn: () => getList<GymClass>(`/gym/${gymId}/classes?from=${iso(desde)}&to=${iso(ayer)}`),
    enabled: !!gymId,
  });
}

export function useCreateRecurringClasses(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      class_type: string;
      start_time: string;
      duration_min: number;
      capacity: number;
      weekdays: number[];
      from_date: string;
      to_date?: string;
      open_ended?: boolean;
      coach_id?: string | null;
      branch_id?: string | null;
      assignment_lead_min?: number;
    }) => (await api.post(`/gym/${gymId}/classes/recurring`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-classes", gymId] }),
  });
}

export function useUpdateClass(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      classId,
      body,
    }: {
      classId: string;
      body: Partial<{
        coach: string | null;
        assignment_lead_min: number;
        pay_extra: boolean;
        extra_amount: string | number;
        branch: string | null;
        /** Límite de reserva de ESTA clase; null = el del gym (Vertikal, 30-nov-2026). */
        reservations_open_hours_before: number | null;
        reservations_close_minutes_before: number | null;
        reservations_close_previous_day_at: string | null;
      }>;
    }) => (await api.patch(`/gym/${gymId}/classes/${classId}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-classes", gymId] }),
  });
}

export function useCancelClass(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (classId: string) =>
      (await api.post(`/gym/${gymId}/classes/${classId}/cancel`, {})).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-classes", gymId] }),
  });
}

export function useDeleteClass(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (classId: string) =>
      (await api.delete(`/gym/${gymId}/classes/${classId}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-classes", gymId] }),
  });
}

// --- Servicios / tipos de clase (catálogo) ---
export function useServiceTypes(gymId: string) {
  return useQuery({
    queryKey: ["service-types", gymId],
    queryFn: () => getList<ServiceType>(`/gym/${gymId}/service-types`),
    enabled: !!gymId,
  });
}

export function useCreateServiceType(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Partial<ServiceType>) =>
      (await api.post<ServiceType>(`/gym/${gymId}/service-types`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["service-types", gymId] }),
  });
}

export function useUpdateServiceType(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<ServiceType> }) =>
      (await api.patch<ServiceType>(`/gym/${gymId}/service-types/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["service-types", gymId] }),
  });
}

/** Sube/reemplaza la foto de portada de un servicio (PATCH multipart). */
export function useUploadServiceTypePhoto(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const form = new FormData();
      form.append("photo", file);
      return (
        await api.patch<ServiceType>(`/gym/${gymId}/service-types/${id}`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["service-types", gymId] }),
  });
}

export function useDeleteServiceType(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/gym/${gymId}/service-types/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["service-types", gymId] }),
  });
}

// --- Drop-ins / pases (gestionados por cada gym desde su panel) ---
export function useGymDropinProducts(gymId: string) {
  return useQuery({
    queryKey: ["dropin-products", gymId],
    queryFn: () => getList<DropinProduct>(`/gym/${gymId}/dropin-products`),
    enabled: !!gymId,
  });
}

export function useCreateDropinProduct(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Partial<DropinProduct>) =>
      (await api.post<DropinProduct>(`/gym/${gymId}/dropin-products`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dropin-products", gymId] }),
  });
}

export function useUpdateDropinProduct(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<DropinProduct> }) =>
      (await api.patch<DropinProduct>(`/gym/${gymId}/dropin-products/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dropin-products", gymId] }),
  });
}

export function useDeactivateDropinProduct(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/gym/${gymId}/dropin-products/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["dropin-products", gymId] }),
  });
}

// --- Horario semanal (plantillas) ---
export function useSchedules(gymId: string) {
  return useQuery({
    queryKey: ["schedules", gymId],
    queryFn: () => getList<ClassSchedule>(`/gym/${gymId}/schedules`),
    enabled: !!gymId,
  });
}

export function useCreateSchedule(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Partial<ClassSchedule>) =>
      (await api.post<ClassSchedule>(`/gym/${gymId}/schedules`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["schedules", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
    },
  });
}

export function useUpdateSchedule(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<ClassSchedule> }) =>
      (await api.patch<ClassSchedule>(`/gym/${gymId}/schedules/${id}`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["schedules", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
    },
  });
}

export function useDeleteSchedule(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/gym/${gymId}/schedules/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["schedules", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
    },
  });
}

export function useMaterializeSchedules(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await api.post<{ materialized: number }>(`/gym/${gymId}/schedules/materialize`, {})).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-classes", gymId] }),
  });
}

// --- WOD y board ---
export function useWods(gymId: string, date?: string) {
  const q = date ? `?date=${date}` : "";
  return useQuery({
    queryKey: ["wods", gymId, date ?? ""],
    queryFn: () => getList<Wod>(`/gym/${gymId}/wods${q}`),
    enabled: !!gymId,
  });
}

/** Los workouts de un rango (la semana del panel), de todos los programas. */
export function useWodsRango(gymId: string, desde: string, hasta: string) {
  return useQuery({
    // Bajo ["wods", gymId]: crear, editar o borrar ya invalida esta llave.
    queryKey: ["wods", gymId, "rango", desde, hasta],
    queryFn: () => getList<Wod>(`/gym/${gymId}/wods?date_from=${desde}&date_to=${hasta}`),
    enabled: !!gymId && !!desde && !!hasta,
  });
}

export function useCreateWod(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Omit<Partial<Wod>, "parts"> & { parts?: WodPartInput[] }) =>
      (await api.post<Wod>(`/gym/${gymId}/wods`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wods", gymId] });
      // El pendiente "clases sin rutina (próx. 48h)" baja al publicar el WOD.
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useUpdateWod(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id: string;
      body: Omit<Partial<Wod>, "parts"> & { parts?: WodPartInput[] };
    }) => (await api.patch<Wod>(`/gym/${gymId}/wods/${id}`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wods", gymId] });
      // Renombrar una parte cambia el `part_title` que muestra el board.
      qc.invalidateQueries({ queryKey: ["wod-board", gymId] });
    },
  });
}

export function useDeleteWod(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/gym/${gymId}/wods/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wods", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

/** Board de un WOD; con partes, el de `partId` (sin ella, el de la parte principal). */
export function useWodBoard(gymId: string, wodId: string, classId?: string, partId?: string) {
  const params = new URLSearchParams();
  if (classId) params.set("class_id", classId);
  if (partId) params.set("part_id", partId);
  const q = params.toString() ? `?${params}` : "";
  return useQuery({
    queryKey: ["wod-board", gymId, wodId, classId ?? "", partId ?? ""],
    queryFn: async () =>
      (await api.get<WodResult[]>(`/gym/${gymId}/wods/${wodId}/results${q}`)).data,
    enabled: !!gymId && !!wodId,
  });
}

export function useAddWodResult(gymId: string, wodId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      athlete_id: string;
      raw_score: string;
      scaling: string;
      part_id?: string | null;
      gym_class_id?: string | null;
      notes?: string;
      /** Rondas y reps del peso (sólo bloques de carga). Ausentes = no se tocan. */
      sets?: number | null;
      reps?: number | null;
    }) => (await api.post<WodResult>(`/gym/${gymId}/wods/${wodId}/results`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wod-board", gymId, wodId] });
      // La lista trae `results_count` del workout y de cada bloque: sin esto la
      // columna «Resultados» seguía en 0 y el editor dejaba quitar un bloque con
      // scores (el backend lo rechazaba, pero el botón no debía ofrecerse).
      qc.invalidateQueries({ queryKey: ["wods", gymId] });
    },
  });
}

// --- Programación por lote (prompt para otra IA + importación de su JSON) ---

/** Pide el prompt para un rango. Es una mutación porque se dispara al tocar
 *  «Copiar prompt», no al abrir el modal: así siempre sale con las fechas elegidas. */
export function useWodImportPrompt(gymId: string) {
  return useMutation({
    mutationFn: async ({ desde, hasta }: { desde: string; hasta: string }) =>
      (
        await api.get<WodImportPrompt>(`/gym/${gymId}/wods/import/prompt`, {
          params: { date_from: desde, date_to: hasta },
        })
      ).data,
  });
}

/**
 * Propone los bloques del WOD a partir del texto pegado. No escribe nada: el
 * formulario los muestra y se guardan con el workout.
 */
export function useWodPartsFromText(gymId: string) {
  return useMutation({
    mutationFn: async (text: string) =>
      (await api.post<WodPartsFromText>(`/gym/${gymId}/wods/parts-from-text`, { text })).data,
  });
}

/**
 * Vista previa (`dry_run`) o importación. Un 400 con filas trae la vista previa
 * en `response.data`: quien llama la muestra en vez de un error suelto.
 */
export function useWodImport(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      data: string;
      date_from: string;
      date_to: string;
      on_conflict: WodImportConflict;
      publish: WodImportPublish;
      dry_run: boolean;
    }) => (await api.post<WodImportResult>(`/gym/${gymId}/wods/import`, body)).data,
    onSuccess: (res) => {
      if (res.dry_run) return;
      qc.invalidateQueries({ queryKey: ["wods", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

/** Deshace una importación: borra los WODs del lote que todavía no tienen scores. */
export function useUndoWodImport(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (batch: string) =>
      (
        await api.delete<{ deleted: number; kept_with_scores: number }>(
          `/gym/${gymId}/wods/import/${batch}`,
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["wods", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

// --- Coaches y liquidaciones ---
export function useGymCoaches(gymId: string) {
  return useQuery({
    queryKey: ["gym-coaches", gymId],
    queryFn: () => getList<Coach>(`/gym/${gymId}/coaches`),
    enabled: !!gymId,
  });
}

/**
 * Resumen y reporte de un coach (clases por semana y mes, liquidado y pendiente,
 * clase por clase si cuenta para su pago). Solo lectura: no registra ni liquida.
 */
export function useCoachSummary(
  gymId: string,
  staffId: string | null,
  rango: { desde?: string; hasta?: string } = {},
) {
  return useQuery({
    queryKey: ["coach-summary", gymId, staffId, rango.desde ?? "", rango.hasta ?? ""],
    queryFn: async () =>
      (
        await api.get<CoachSummary>(`/gym/${gymId}/coaches/${staffId}/summary`, {
          params: { desde: rango.desde || undefined, hasta: rango.hasta || undefined },
        })
      ).data,
    enabled: !!gymId && !!staffId,
  });
}

export function useUpdateCoach(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      staffId,
      body,
    }: {
      staffId: string;
      body: Partial<{
        pay_type: "per_class" | "fixed";
        per_class_rate: string | number;
        fixed_amount: string | number;
        is_active: boolean;
        can_program_wods: boolean;
        offers_pt: boolean;
        pt_price: string | number;
        pt_commission_pct: string | number;
      }>;
    }) => (await api.patch(`/gym/${gymId}/coaches/${staffId}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-coaches", gymId] }),
  });
}

export function useCoachPayouts(gymId: string) {
  return useQuery({
    queryKey: ["coach-payouts", gymId],
    queryFn: () => getList<CoachPayout>(`/gym/${gymId}/coach-payouts`),
    enabled: !!gymId,
  });
}

export function useGeneratePayout(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { period_start: string; period_end: string; coach_id?: string | null }) =>
      (await api.post<CoachPayout[]>(`/gym/${gymId}/coach-payouts/generate`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coach-payouts", gymId] }),
  });
}

/**
 * Sube (o reemplaza) la factura de una liquidación por el coach: para cuando se
 * la manda por fuera del app. Multipart; el backend valida formato y tamaño.
 */
export function useUploadPayoutInvoice(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ payoutId, file }: { payoutId: string; file: File }) => {
      const form = new FormData();
      form.append("invoice_file", file);
      return (
        await api.post<CoachPayout>(`/gym/${gymId}/coach-payouts/${payoutId}/invoice`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-payouts", gymId] });
      // El gasto de nómina de esa liquidación pudo tomarla como comprobante.
      qc.invalidateQueries({ queryKey: ["erp-expenses", gymId] });
    },
  });
}

export function usePayPayout(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payoutId: string) =>
      (await api.post(`/gym/${gymId}/coach-payouts/${payoutId}/pay`, {})).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coach-payouts", gymId] }),
  });
}

/**
 * Invita como coach a quien ya es miembro, con el correo de SU ficha (la bandeja
 * no lo trae). Misma invitación que `useInviteCoach`: nadie queda coach sin
 * aceptar. `null` = la ficha no tiene correo y no se mandó nada.
 */
export function useInviteCoachFromMembership(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (membershipId: string) => {
      const ficha = (await api.get<MembershipDetail>(`/gym/${gymId}/memberships/${membershipId}`)).data;
      const { email, first_name, last_name } = ficha.athlete_profile;
      if (!email) return null;
      return (
        await api.post<CoachRequest>(`/gym/${gymId}/coach-invitations`, { email, first_name, last_name })
      ).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-requests", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-coaches", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

// --- Onboarding de coaches ---
export function useInviteCoach(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { email: string; first_name?: string; last_name?: string; phone?: string }) =>
      (await api.post<CoachRequest>(`/gym/${gymId}/coach-invitations`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-requests", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-coaches", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useCoachRequests(gymId: string, status = "pending") {
  return useQuery({
    queryKey: ["coach-requests", gymId, status],
    queryFn: () => getList<CoachRequest>(`/gym/${gymId}/coach-requests?status=${status}`),
    enabled: !!gymId,
  });
}

/** Da de baja a un coach: sus clases futuras quedan sin coach y sale del equipo.
 *  No borra nada (sus clases dadas y lo que se le debe se quedan). */
export function useDeactivateCoach(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (staffId: string) =>
      (await api.post<{ clases_liberadas: number }>(`/gym/${gymId}/coaches/${staffId}/deactivate`, {}))
        .data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-coaches", gymId] });
      // Sus clases futuras vuelven a «sin coach»: cambian la agenda y los pendientes.
      qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useDecideCoachRequest(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    // `cancel` retira una invitación que mandó el gym y nadie ha contestado.
    mutationFn: async ({
      requestId,
      action,
    }: {
      requestId: string;
      action: "approve" | "reject" | "cancel";
    }) => (await api.post(`/gym/${gymId}/coach-requests/${requestId}/${action}`, {})).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-requests", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-coaches", gymId] });
      // Aprobar/rechazar un coach baja el pendiente "coaches por aprobar".
      invalidarPendientes(qc, gymId);
      // Un coach nuevo puede cubrir clases sin coach → refresca la agenda.
      qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
    },
  });
}

export function useGymClubs(gymId: string) {
  return useQuery({
    queryKey: ["gym-clubs", gymId],
    queryFn: () => getList<GymClub>(`/gym/${gymId}/clubs`),
    enabled: !!gymId,
  });
}

/**
 * Aprueba o rechaza la solicitud de club. `note` (≤255) es OPCIONAL: si va vacía
 * el atleta igual recibe un motivo legible en `/me/club-requests`.
 */
export function useDecideClub(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      clubId,
      decision,
      note,
    }: {
      clubId: string;
      decision: "approve" | "reject";
      note?: string;
    }) =>
      (await api.post<GymClub>(`/gym/${gymId}/clubs/${clubId}/decide`, { decision, note })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-clubs", gymId] });
      invalidarPendientes(qc, gymId);
      // Aprobar un club puede darle el rol club_admin al solicitante: relee /me
      // para que el menú "Mi club" aparezca sin volver a iniciar sesión.
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

// El admin crea un club propio (queda aprobado de una vez).
export function useCreateGymClub(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { name: string; club_type: string }) =>
      (await api.post<GymClub>(`/gym/${gymId}/clubs/create`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-clubs", gymId] });
      invalidarPendientes(qc, gymId);
      // El creador queda como admin del club: relee /me para que aparezca el
      // menú "Mi club" en cuanto el backend cree su rol club_admin.
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}

export function useCreateClass(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      class_type: string;
      starts_at: string;
      duration_min: number;
      capacity: number;
    }) => (await api.post<GymClass>(`/gym/${gymId}/classes`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-classes", gymId] }),
  });
}

export function useClassCheckins(gymId: string, classId: string) {
  return useQuery({
    queryKey: ["class-checkins", gymId, classId],
    queryFn: async () =>
      (await api.get<GymCheckin[]>(`/gym/${gymId}/classes/${classId}/checkins`)).data,
    enabled: !!gymId && !!classId,
  });
}

export interface ClassQr {
  id: string;
  gym_name?: string;
  class_type: string;
  starts_at: string;
  qr_token: string;
}

/** QR de asistencia de una clase (para mostrarlo/enviarlo desde el panel). */
export function useClassQr(gymId: string, classId: string) {
  return useQuery({
    queryKey: ["class-qr", gymId, classId],
    queryFn: async () => (await api.get<ClassQr>(`/gym/${gymId}/classes/${classId}/qr`)).data,
    enabled: !!gymId && !!classId,
  });
}

/**
 * Credencial con la que recepción marca presente a alguien: EXACTAMENTE una.
 * `membershipId` = socio del gym; `dropinPurchaseId` = visitante con pase drop-in
 * (antes no había forma de anotarlo: el gym le cobraba y no le quedaba registro
 * de que entró). Mandar las dos, o ninguna, es 400 `checkin_invalid`. Qué pase se
 * consume lo decide el backend, nunca el panel.
 */
export type CredencialCheckin = { membershipId?: string; dropinPurchaseId?: string };

export function useReceptionCheckin(gymId: string, classId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (credencial: string | CredencialCheckin) => {
      const body =
        typeof credencial === "string"
          ? { membership_id: credencial }
          : credencial.dropinPurchaseId
            ? { dropin_purchase_id: credencial.dropinPurchaseId }
            : { membership_id: credencial.membershipId };
      return (await api.post<GymCheckin>(`/gym/${gymId}/classes/${classId}/checkins`, body)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["class-checkins", gymId, classId] });
      // La lista de Recepción lee el roster, no los check-ins: sin esto el Sign In
      // quedaba guardado (201) y la fila seguía diciendo «Reservó».
      qc.invalidateQueries({ queryKey: ["class-roster", gymId, classId] });
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId] });
    },
  });
}

export function useAuditLogs(gymId: string) {
  return useQuery({
    queryKey: ["audit", gymId],
    queryFn: () => getList<AuditLog>(`/gym/${gymId}/audit`),
    enabled: !!gymId,
  });
}

export function useExportAudit(gymId: string) {
  return useMutation({
    mutationFn: async () => {
      const response = await api.get(`/gym/${gymId}/audit/export`, {
        responseType: "blob",
      });
      const href = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = href;
      link.download = "auditoria-nucleo.csv";
      link.click();
      URL.revokeObjectURL(href);
    },
  });
}

export function usePlatformGyms(enabled: boolean) {
  return useQuery({
    queryKey: ["platform-gyms"],
    queryFn: () => getList<GymAdmin>("/platform/gyms"),
    enabled,
  });
}

/**
 * Alta COMPLETA de un gimnasio: crea el gym, su suscripción SaaS, un plan
 * vendible y (si se manda correo) su `gym_admin`. Sustituyó al alta a medias
 * `POST /platform/gyms {name, location_text}`, que dejaba un gimnasio sin
 * suscripción, sin plan que vender y sin nadie que pudiera entrar a su panel.
 * La respuesta trae el gym más el resumen de lo que se creó a su alrededor.
 */
export function useCrearGimnasioCompleto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: AltaGimnasio) =>
      (await api.post<GymCreado>("/platform/gyms", body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-gyms"] }),
  });
}

/**
 * Suspende o reactiva el gimnasio. `is_active` solo lo mueve PLATAFORMA: el
 * serializer lo pone read-only para cualquiera que no sea superadmin, así que un
 * PATCH del propio gym lo ignora en silencio.
 */
export function useSetGymActivo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ gymId, is_active }: { gymId: string; is_active: boolean }) =>
      (await api.patch<GymAdmin>(`/gym/${gymId}`, { is_active })).data,
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["platform-gyms"] });
      qc.invalidateQueries({ queryKey: ["gym-config", vars.gymId] });
    },
  });
}

/** Administradores (`gym_admin`) del gimnasio. Solo los de ESE gym. */
export function useGymAdmins(gymId: string) {
  return useQuery({
    queryKey: ["gym-admins", gymId],
    queryFn: async () => (await api.get<GymStaffAdmin[]>(`/gym/${gymId}/admins`)).data,
    enabled: !!gymId,
  });
}

/**
 * Invita (o reactiva) a un `gym_admin`. Idempotente por identidad: si el correo
 * ya existe reutiliza la persona en vez de duplicar el atleta.
 */
export function useInviteGymAdmin(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      email: string;
      first_name?: string;
      last_name?: string;
      phone?: string;
    }) => (await api.post<GymStaffAdmin>(`/gym/${gymId}/admins`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["gym-admins", gymId] }),
  });
}

export function useUpdatePlatformGym() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      gymId,
      body,
    }: {
      gymId: string;
      body: {
        saas_plan: string;
        platform_commission_pct: string;
        fixed_fee: string | null;
        is_public: boolean;
      };
    }) => (await api.patch<GymAdmin>(`/gym/${gymId}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-gyms"] }),
  });
}

/** Config editable del gym por su propio admin (ej. reservas de clases futuras). */
type GymConfig = GymAdmin;

export function useGymConfig(gymId: string) {
  return useQuery({
    queryKey: ["gym-config", gymId],
    queryFn: async () => (await api.get<GymConfig>(`/gym/${gymId}`)).data,
    enabled: !!gymId,
  });
}

/**
 * Config editable por el ADMIN DEL GYM. `platform_commission_pct`, `fixed_fee` y
 * `saas_plan` NO están aquí a propósito: son de plataforma y un PATCH del gym los
 * ignora en silencio (para eso está `useUpdatePlatformGym`).
 */
export function useUpdateGymConfig(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      allow_future_reservations?: boolean;
      /**
       * Horas antes del inicio en que se abre la reserva de CADA clase (1..720).
       * Con valor manda sobre `allow_future_reservations`; `null` = la política
       * de siempre (Vertikal, 16-nov-2026: «Siempre 12 h antes»).
       */
      reservations_open_hours_before?: number | null;
      /**
       * Cierre de la reserva (Vertikal, 19-nov-2026). `null` = no cierra antes de
       * la clase. Las de la mañana (inicio antes de `reservations_morning_until_hour`)
       * cierran la noche anterior a `reservations_close_previous_day_at` ("22:00");
       * el resto `reservations_close_minutes_before` minutos antes (1..1440).
       */
      reservations_close_minutes_before?: number | null;
      reservations_close_previous_day_at?: string | null;
      reservations_morning_until_hour?: number | null;
      /** Días sin asistir a ESTE gym para marcar "en riesgo" (1..365). */
      risk_inactivity_days?: number;
      /**
       * Días de mora tolerados antes del CORTE automático (1..365, def. 30).
       * Fuera de rango el backend responde 400 `{detail, code, message}`.
       *
       * ⚠️ Calibra el corte (`membresias_para_corte_por_mora`: ACTIVE → vencida,
       * reversible al pagar), **no la etiqueta**: `membresias_morosas` marca
       * moroso desde el día 1 de vencido sin mirar la gracia. Quien escriba la
       * ayuda de esta perilla no puede prometer que sube el umbral de la lista
       * de morosos, porque no lo hace.
       */
      overdue_grace_days?: number;
      /** Días tras el vencimiento sin bloqueo (0..60). Menor que `overdue_grace_days`. */
      payment_grace_days?: number;
    }) => (await api.patch<GymConfig>(`/gym/${gymId}`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-config", gymId] });
      // El umbral de riesgo redefine quién sale en retención y en el badge.
      qc.invalidateQueries({ queryKey: ["at-risk", gymId] });
      // La gracia mueve el corte, que sí cambia el ESTADO de las membresías
      // cortadas (y con él la bandeja de morosos y el contador del badge).
      qc.invalidateQueries({ queryKey: ["overdue", gymId] });
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useGymFeed(gymId: string) {
  return useQuery({
    queryKey: ["gym-feed", gymId],
    queryFn: () => getList<FeedItem>(`/gym/${gymId}/feed`),
    enabled: !!gymId,
  });
}

export function useAthleteOfMonth(gymId: string) {
  return useQuery({
    queryKey: ["athlete-of-month", gymId],
    queryFn: async () => {
      try {
        const { data } = await api.get<AthleteOfMonth>(`/gym/${gymId}/athlete-of-month`);
        return data;
      } catch (error: unknown) {
        if (
          typeof error === "object" &&
          error !== null &&
          "response" in error &&
          (error as { response?: { status?: number } }).response?.status === 204
        ) {
          return null;
        }
        throw error;
      }
    },
    enabled: !!gymId,
  });
}

export function useComputeAthleteOfMonth(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await api.post<AthleteOfMonth>(`/gym/${gymId}/athlete-of-month/compute`, {})).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["athlete-of-month", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
    },
  });
}

export function useAthletesOfMonth(gymId: string) {
  return useQuery({
    queryKey: ["athletes-of-month", gymId],
    queryFn: () => getList<AthleteOfMonth>(`/gym/${gymId}/athletes-of-month`),
    enabled: !!gymId,
  });
}

/** Histórico completo de atletas del mes (todos los períodos, recientes primero). */
export function useAthletesOfMonthHistory(gymId: string) {
  return useQuery({
    queryKey: ["athletes-of-month", gymId, "history"],
    queryFn: () => getList<AthleteOfMonth>(`/gym/${gymId}/athletes-of-month?period=all`),
    enabled: !!gymId,
  });
}

export function useSetAthleteOfMonth(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { class_type: string; athlete_id: string | null }) =>
      (await api.post(`/gym/${gymId}/athletes-of-month/set`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["athletes-of-month", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
    },
  });
}

export function usePostAnnouncement(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      title: string;
      body: string;
      class_type?: string;
      photo?: File | null;
      video?: File | null;
    }) => {
      const form = new FormData();
      form.append("title", input.title);
      form.append("body", input.body);
      if (input.class_type) form.append("class_type", input.class_type);
      if (input.photo) form.append("photo", input.photo);
      if (input.video) form.append("video", input.video);
      return (await api.post(`/gym/${gymId}/announcements`, form)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
      // …y la lista de publicados, desde donde ahora se corrige o se da de baja.
      qc.invalidateQueries({ queryKey: ["gym-announcements", gymId] });
    },
  });
}

// --- Perfil y anuncios del propio club (rol club_admin) ---

/** Ficha editable del club. `is_public`/`status` los decide el gym, no el club. */
export function useClubAdminProfile(clubId: string) {
  return useQuery({
    queryKey: ["club-admin-profile", clubId],
    queryFn: async () => (await api.get<ClubProfileEditable>(`/club/${clubId}/profile`)).data,
    enabled: !!clubId,
  });
}

export function useUpdateClubAdminProfile(clubId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name?: string;
      club_type?: string;
      description?: string;
      photo?: File | null;
    }) => {
      if (input.photo) {
        const form = new FormData();
        if (input.name) form.append("name", input.name);
        if (input.club_type) form.append("club_type", input.club_type);
        if (input.description != null) form.append("description", input.description);
        form.append("photo", input.photo);
        return (
          await api.patch<ClubProfileEditable>(`/club/${clubId}/profile`, form, {
            headers: { "Content-Type": "multipart/form-data" },
          })
        ).data;
      }
      const { photo: _sin, ...body } = input;
      return (await api.patch<ClubProfileEditable>(`/club/${clubId}/profile`, body)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["club-admin-profile", clubId] });
      // El nombre del club aparece también en el listado del gym.
      qc.invalidateQueries({ queryKey: ["gym-clubs"] });
    },
  });
}

export function useClubAdminAnnouncements(clubId: string) {
  return useQuery({
    queryKey: ["club-admin-announcements", clubId],
    queryFn: () => getList<ClubAnnouncement>(`/club/${clubId}/announcements`),
    enabled: !!clubId,
  });
}

/** Publica un anuncio del club y NOTIFICA a sus miembros. */
export function useClubAdminCreateAnnouncement(clubId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { title: string; body: string; photo?: File | null }) => {
      const form = new FormData();
      form.append("title", input.title);
      form.append("body", input.body);
      if (input.photo) form.append("photo", input.photo);
      return (
        await api.post<ClubAnnouncement>(`/club/${clubId}/announcements`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["club-admin-announcements", clubId] }),
  });
}

export function useClubAdminDeleteAnnouncement(clubId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/club/${clubId}/announcements/${id}`)).data,
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["club-admin-announcements", clubId] }),
  });
}

export function useClubAdminChallenges(clubId: string) {
  return useQuery({
    queryKey: ["club-admin-challenges", clubId],
    queryFn: () => getList<import("./types").ClubChallenge>(`/club/${clubId}/challenges`),
    enabled: !!clubId,
  });
}

export function useClubAdminCreateChallenge(clubId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      description?: string;
      metric: string;
      target_value: string;
      starts_at: string;
      ends_at: string;
      points_reward?: number;
    }) => (await api.post(`/club/${clubId}/challenges`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["club-admin-challenges", clubId] }),
  });
}

export function useClubAdminPendingSubmissions(clubId: string, challengeId?: string) {
  const q = challengeId ? `?challenge_id=${challengeId}` : "";
  return useQuery({
    queryKey: ["club-admin-submissions", clubId, challengeId ?? ""],
    queryFn: async () => {
      const { data } = await api.get<import("./types").ClubChallengeSubmission[]>(
        `/club/${clubId}/challenge-submissions${q}`,
      );
      return data;
    },
    enabled: !!clubId,
  });
}

export function useClubAdminReviewSubmission(clubId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      submissionId,
      action,
      note,
    }: {
      submissionId: string;
      action: "approve" | "reject";
      note?: string;
    }) =>
      (
        await api.post(`/club/${clubId}/challenge-submissions/${submissionId}/review`, {
          action,
          note,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["club-admin-submissions", clubId] });
      qc.invalidateQueries({ queryKey: ["club-admin-challenges", clubId] });
      qc.invalidateQueries({ queryKey: ["club-admin-challenge-board"] });
    },
  });
}

export function useClubAdminChallengeLeaderboard(clubId: string, challengeId: string) {
  return useQuery({
    queryKey: ["club-admin-challenge-board", clubId, challengeId],
    queryFn: async () => {
      const { data } = await api.get<import("./types").ClubChallengeLeaderboardRow[]>(
        `/club/${clubId}/challenges/${challengeId}/leaderboard`,
      );
      return data;
    },
    enabled: !!clubId && !!challengeId,
  });
}

export function useClubAdminActivities(clubId: string) {
  return useQuery({
    queryKey: ["club-admin-activities", clubId],
    queryFn: () => getList<import("./types").ClubActivityAdmin>(`/club/${clubId}/activities`),
    enabled: !!clubId,
  });
}

export function useClubAdminCreateActivity(clubId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      starts_at: string;
      location?: string;
      is_free?: boolean;
      capacity?: number;
    }) => (await api.post(`/club/${clubId}/activities`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["club-admin-activities", clubId] }),
  });
}

export function useClubAdminRsvps(clubId: string, activityId: string) {
  return useQuery({
    queryKey: ["club-admin-rsvps", clubId, activityId],
    queryFn: () =>
      getList<import("./types").ClubActivityRsvpRow>(
        `/club/${clubId}/activities/${activityId}/rsvps`,
      ),
    enabled: !!clubId && !!activityId,
  });
}

export function useClubAdminConfirm(clubId: string, activityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (athleteId: string) =>
      api.post(`/club/${clubId}/activities/${activityId}/confirm`, { athlete_id: athleteId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["club-admin-rsvps", clubId, activityId] });
      qc.invalidateQueries({ queryKey: ["club-admin-activities", clubId] });
    },
  });
}

// --- Sucursales (multi-sede) ---
export function useBranches(gymId: string) {
  return useQuery({
    queryKey: ["branches", gymId],
    queryFn: () => getList<ErpBranch>(`/gym/${gymId}/branches`),
    enabled: !!gymId,
  });
}

export function useCreateBranch(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { name: string; location_text?: string }) =>
      (await api.post<ErpBranch>(`/gym/${gymId}/branches`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["branches", gymId] }),
  });
}

export function useUpdateBranch(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: { name?: string; location_text?: string } }) =>
      (await api.patch<ErpBranch>(`/gym/${gymId}/branches/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["branches", gymId] }),
  });
}

export function useDeleteBranch(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/gym/${gymId}/branches/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["branches", gymId] }),
  });
}

// --- ERP (§18) ---
export function useErpProducts(gymId: string) {
  return useQuery({
    queryKey: ["erp-products", gymId],
    queryFn: () => getList<ErpProduct>(`/gym/${gymId}/erp/products`),
    enabled: !!gymId,
  });
}

export function useCreateErpProduct(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      category: string;
      sale_price: string;
      cost_price: string;
      reorder_level?: number;
      sku?: string;
      // Tienda de la app
      show_in_marketplace?: boolean;
      description?: string;
      sizes?: string[];
      colors?: string[];
      delivery_days?: number;
      is_upcoming?: boolean;
      launch_date?: string | null;
      // Receta (preparados/licuados): insumos a descontar al vender.
      components?: { component: string; qty: number }[];
    }) => (await api.post<ErpProduct>(`/gym/${gymId}/erp/products`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-products", gymId] }),
  });
}

export function useUpdateErpProduct(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<ErpProduct> }) =>
      (await api.patch<ErpProduct>(`/gym/${gymId}/erp/products/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-products", gymId] }),
  });
}

export function useDeleteErpProduct(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/gym/${gymId}/erp/products/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-products", gymId] }),
  });
}

/** Sube/reemplaza la foto de un producto (PATCH multipart). */
export function useUploadProductPhoto(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const form = new FormData();
      form.append("photo", file);
      return (
        await api.patch<ErpProduct>(`/gym/${gymId}/erp/products/${id}`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-products", gymId] }),
  });
}

/** Sube VARIAS imágenes a la galería de un producto (multipart, campo 'images'). */
export function useUploadProductImages(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, files }: { id: string; files: File[] }) => {
      const form = new FormData();
      for (const f of files) form.append("images", f);
      return (
        await api.post<ErpProduct>(`/gym/${gymId}/erp/products/${id}/images`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-products", gymId] }),
  });
}

/** Elimina una imagen de la galería de un producto. */
export function useDeleteProductImage(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, imageId }: { id: string; imageId: string }) =>
      (await api.delete(`/gym/${gymId}/erp/products/${id}/images/${imageId}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-products", gymId] }),
  });
}

// --- Pedidos de la tienda (marketplace de la app) ---

/**
 * Pedidos del gym. Sin paginación (tope 300, `-created_at`).
 * `return_status` convierte la lista en la BANDEJA DE DEVOLUCIONES.
 */
export function useGymProductOrders(
  gymId: string,
  filtro?: { status?: ProductOrderStatus; return_status?: Exclude<ReturnStatus, ""> },
) {
  const qs = new URLSearchParams();
  if (filtro?.status) qs.set("status", filtro.status);
  if (filtro?.return_status) qs.set("return_status", filtro.return_status);
  const query = qs.toString();
  return useQuery({
    queryKey: ["marketplace-orders", gymId, filtro?.status ?? "", filtro?.return_status ?? ""],
    queryFn: async () =>
      (
        await api.get<ProductOrder[]>(
          `/gym/${gymId}/marketplace-orders${query ? `?${query}` : ""}`,
        )
      ).data,
    enabled: !!gymId,
  });
}

/** Invalida todo lo que toca un pedido: bandejas, stock y badge de pendientes. */
function invalidarPedidos(qc: QueryClient, gymId: string) {
  qc.invalidateQueries({ queryKey: ["marketplace-orders", gymId] });
  qc.invalidateQueries({ queryKey: ["erp-products", gymId] });
  qc.invalidateQueries({ queryKey: ["erp-valuation", gymId] });
  invalidarPendientes(qc, gymId);
}

/**
 * Avanza el seguimiento del pedido (preparar → enviar → entregar) o lo cancela.
 * `tracking_code` acompaña al envío. 400 `order_transition_invalid` si la
 * transición no es válida (p. ej. shipped → preparing): la máquina de estados
 * vive en el backend; el panel solo la pide.
 */
export function useUpdateProductOrder(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      status,
      tracking_code,
      note,
    }: {
      id: string;
      status: "preparing" | "shipped" | "delivered" | "cancelled";
      /** Guía/rastreo del envío (≤60). */
      tracking_code?: string;
      /** Nota del hito, visible en la línea de tiempo del atleta (≤255). */
      note?: string;
    }) =>
      (
        await api.patch<ProductOrder>(`/gym/${gymId}/marketplace-orders/${id}`, {
          status,
          tracking_code,
          note,
        })
      ).data,
    onSuccess: () => invalidarPedidos(qc, gymId),
  });
}

// Devuelve un pedido pagado: reembolsa la base (sin el recargo de Nucleo), REGRESA
// EL STOCK al inventario y lo deja en "cancelled".
export function useRefundProductOrder(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (orderId: string) =>
      (await api.post<ProductOrder>(`/gym/${gymId}/marketplace-orders/${orderId}/refund`)).data,
    onSuccess: () => {
      invalidarPedidos(qc, gymId);
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
      qc.invalidateQueries({ queryKey: ["payments", gymId] });
    },
  });
}

/**
 * Aprueba la devolución que pidió el atleta: reembolso + stock de vuelta y el
 * pedido queda en "returned". 400 `return_invalid` si no hay una pendiente.
 */
export function useApproveOrderReturn(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      (
        await api.post<ProductOrder>(`/gym/${gymId}/marketplace-orders/${id}/return/approve`, {
          reason: reason ?? "",
        })
      ).data,
    onSuccess: () => {
      invalidarPedidos(qc, gymId);
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
      qc.invalidateQueries({ queryKey: ["payments", gymId] });
    },
  });
}

/** Rechaza la devolución. El pedido CONSERVA su estado de entrega. */
export function useRejectOrderReturn(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      (
        await api.post<ProductOrder>(`/gym/${gymId}/marketplace-orders/${id}/return/reject`, {
          reason: reason ?? "",
        })
      ).data,
    onSuccess: () => invalidarPedidos(qc, gymId),
  });
}

/** Condiciones de envío de la tienda (panel: cualquier rol del gym las lee). */
export function useGymShippingConfig(gymId: string) {
  return useQuery({
    queryKey: ["marketplace-shipping", gymId],
    queryFn: async () =>
      (await api.get<ShippingInfo>(`/gym/${gymId}/marketplace/shipping`)).data,
    enabled: !!gymId,
  });
}

/** Guarda las condiciones de envío (solo gym_admin; si no, 403 `forbidden`). */
export function useUpdateGymShippingConfig(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      enabled: boolean;
      cost: string;
      free_over: string | null;
      eta_days: number;
      note: string;
    }) => (await api.put<ShippingInfo>(`/gym/${gymId}/marketplace/shipping`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["marketplace-shipping", gymId] }),
  });
}

export function useCreateErpMovement(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      // `adjustment` es el ÚNICO tipo que corre en los dos sentidos (un conteo
      // puede encontrar de más o de menos); el resto va siempre en positivo y el
      // signo lo pone el backend. Ver `useInventoryCount` para el conteo físico.
      product_id: string;
      type: "purchase" | "adjustment" | "loss" | "return";
      qty: number;
      unit_cost?: string;
      note?: string;
    }) => (await api.post<ErpMovement>(`/gym/${gymId}/erp/inventory/movements`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp-products", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
      // Mover el ledger de inventario cambia el valor del stock.
      qc.invalidateQueries({ queryKey: ["erp-valuation", gymId] });
      // …y el kardex es justamente ese ledger: sin esto la merma recién
      // registrada no aparecía en la lista hasta recargar la página.
      qc.invalidateQueries({ queryKey: ["erp-movements", gymId] });
    },
  });
}

export function useErpSales(gymId: string) {
  return useQuery({
    queryKey: ["erp-sales", gymId],
    queryFn: () => getList<ErpSale>(`/gym/${gymId}/erp/sales`),
    enabled: !!gymId,
  });
}

export function useCreateErpSale(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      athlete_id?: string | null;
      branch_id?: string | null;
      method: "cash" | "card" | "bank_transfer";
      note?: string;
      lines: { product_id: string; qty: number }[];
    }) => (await api.post<ErpSale>(`/gym/${gymId}/erp/sales`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp-sales", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-products", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
      // Mover el ledger de inventario cambia el valor del stock.
      qc.invalidateQueries({ queryKey: ["erp-valuation", gymId] });
    },
  });
}

/** Devolución (total o parcial) de una venta POS: regresa stock + reembolso. */
export function useReturnErpSale(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { id: string; items?: { product_id: string; qty: number }[] }) =>
      (
        await api.post<ErpSale>(`/gym/${gymId}/erp/sales/${vars.id}/return`, {
          items: vars.items ?? [],
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp-sales", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-products", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
      // Mover el ledger de inventario cambia el valor del stock.
      qc.invalidateQueries({ queryKey: ["erp-valuation", gymId] });
    },
  });
}

// --- Gastos (histórico inmutable: se anulan o se corrigen, NUNCA se editan) ---

/** Filtros del listado. `voided` sin valor = vienen todos (anulados incluidos). */
export type FiltroGastos = { voided?: boolean; category?: ExpenseCategoryInput };

export function useErpExpenses(gymId: string, filtro?: FiltroGastos) {
  const qs = new URLSearchParams();
  if (filtro?.voided != null) qs.set("voided", String(filtro.voided));
  if (filtro?.category) qs.set("category", filtro.category);
  const query = qs.toString();
  return useQuery({
    queryKey: ["erp-expenses", gymId, filtro?.voided ?? "todos", filtro?.category ?? ""],
    queryFn: () =>
      getList<ErpExpense>(`/gym/${gymId}/erp/expenses${query ? `?${query}` : ""}`),
    enabled: !!gymId,
  });
}

/** Ficha de un gasto. No hay PUT/PATCH/DELETE: son 405 a propósito. */
export function useErpExpense(gymId: string, expenseId: string) {
  return useQuery({
    queryKey: ["erp-expense", gymId, expenseId],
    queryFn: async () =>
      (await api.get<ErpExpense>(`/gym/${gymId}/erp/expenses/${expenseId}`)).data,
    enabled: !!gymId && !!expenseId,
  });
}

/** Un gasto mueve el OPEX y por tanto la utilidad: siempre refresca el P&L. */
function invalidarGastos(qc: QueryClient, gymId: string) {
  qc.invalidateQueries({ queryKey: ["erp-expenses", gymId] });
  qc.invalidateQueries({ queryKey: ["erp-expense", gymId] });
  qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
}

/** Registra un gasto. Con `proof_file` viaja multipart. `amount<=0` es 400. */
export function useCreateErpExpense(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      branch?: string | null;
      category: ExpenseCategoryInput;
      amount: string;
      description?: string;
      incurred_on: string;
      proof_url?: string;
      proof_file?: File;
    }) => {
      if (!body.proof_file) {
        const { proof_file: _sin, ...json } = body;
        return (await api.post<ErpExpense>(`/gym/${gymId}/erp/expenses`, json)).data;
      }
      const form = new FormData();
      form.append("category", body.category);
      form.append("amount", body.amount);
      form.append("incurred_on", body.incurred_on);
      if (body.branch) form.append("branch", body.branch);
      if (body.description) form.append("description", body.description);
      if (body.proof_url) form.append("proof_url", body.proof_url);
      form.append("proof_file", body.proof_file);
      return (
        await api.post<ErpExpense>(`/gym/${gymId}/erp/expenses`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => invalidarGastos(qc, gymId),
  });
}

/** Anula un gasto mal capturado (no se borra: queda con motivo y fecha). */
export function useVoidErpExpense(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      (
        await api.post<ErpExpense>(`/gym/${gymId}/erp/expenses/${id}/void`, {
          reason: reason ?? "",
        })
      ).data,
    onSuccess: () => invalidarGastos(qc, gymId),
  });
}

/**
 * Corrige un gasto: anula el original y devuelve el gasto NUEVO que lo sustituye
 * (`replaces` apunta al viejo). Solo se mandan los campos que cambian; el resto
 * se hereda. 400 si el gasto ya está anulado o ya fue corregido.
 */
export function useCorrectErpExpense(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...cambios
    }: {
      id: string;
      category?: ExpenseCategoryInput;
      amount?: string;
      description?: string;
      incurred_on?: string;
      branch?: string | null;
      proof_url?: string;
      proof_file?: File;
    }) => {
      if (!cambios.proof_file) {
        const { proof_file: _sin, ...json } = cambios;
        return (await api.post<ErpExpense>(`/gym/${gymId}/erp/expenses/${id}/correct`, json))
          .data;
      }
      const form = new FormData();
      if (cambios.category) form.append("category", cambios.category);
      if (cambios.amount) form.append("amount", cambios.amount);
      if (cambios.description != null) form.append("description", cambios.description);
      if (cambios.incurred_on) form.append("incurred_on", cambios.incurred_on);
      if (cambios.branch) form.append("branch", cambios.branch);
      if (cambios.proof_url) form.append("proof_url", cambios.proof_url);
      form.append("proof_file", cambios.proof_file);
      return (
        await api.post<ErpExpense>(`/gym/${gymId}/erp/expenses/${id}/correct`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => invalidarGastos(qc, gymId),
  });
}

/** Adjunta el comprobante (factura/recibo) de un gasto ya registrado. */
export function useUploadExpenseProof(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const form = new FormData();
      form.append("proof_file", file);
      return (
        await api.post<ErpExpense>(`/gym/${gymId}/erp/expenses/${id}/proof`, form, {
          headers: { "Content-Type": "multipart/form-data" },
        })
      ).data;
    },
    onSuccess: () => invalidarGastos(qc, gymId),
  });
}

// --- Proveedores ---
export function useErpSuppliers(
  gymId: string,
  filtro?: { is_active?: boolean; search?: string },
) {
  const qs = new URLSearchParams();
  if (filtro?.is_active != null) qs.set("is_active", String(filtro.is_active));
  if (filtro?.search) qs.set("search", filtro.search);
  const query = qs.toString();
  return useQuery({
    queryKey: ["erp-suppliers", gymId, filtro?.is_active ?? "", filtro?.search ?? ""],
    queryFn: () =>
      getList<ErpSupplier>(`/gym/${gymId}/erp/suppliers${query ? `?${query}` : ""}`),
    enabled: !!gymId,
  });
}

export function useCreateErpSupplier(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name: string;
      contact_name?: string;
      phone?: string;
      email?: string;
      tax_id?: string;
      notes?: string;
    }) => (await api.post<ErpSupplier>(`/gym/${gymId}/erp/suppliers`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-suppliers", gymId] }),
  });
}

export function useUpdateErpSupplier(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Partial<ErpSupplier> }) =>
      (await api.patch<ErpSupplier>(`/gym/${gymId}/erp/suppliers/${id}`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp-suppliers", gymId] });
      // El nombre del proveedor viaja denormalizado en cada orden de compra.
      qc.invalidateQueries({ queryKey: ["erp-purchase-orders", gymId] });
    },
  });
}

/** Baja del proveedor (soft-delete: sale del listado, sus órdenes se conservan). */
export function useDeleteErpSupplier(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/gym/${gymId}/erp/suppliers/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-suppliers", gymId] }),
  });
}

// --- Órdenes de compra ---
export function useErpPurchaseOrders(
  gymId: string,
  filtro?: { status?: PurchaseOrderStatus; supplier?: string },
) {
  const qs = new URLSearchParams();
  if (filtro?.status) qs.set("status", filtro.status);
  if (filtro?.supplier) qs.set("supplier", filtro.supplier);
  const query = qs.toString();
  return useQuery({
    queryKey: ["erp-purchase-orders", gymId, filtro?.status ?? "", filtro?.supplier ?? ""],
    queryFn: () =>
      getList<ErpPurchaseOrder>(`/gym/${gymId}/erp/purchase-orders${query ? `?${query}` : ""}`),
    enabled: !!gymId,
  });
}

export function useErpPurchaseOrder(gymId: string, orderId: string) {
  return useQuery({
    queryKey: ["erp-purchase-order", gymId, orderId],
    queryFn: async () =>
      (await api.get<ErpPurchaseOrder>(`/gym/${gymId}/erp/purchase-orders/${orderId}`)).data,
    enabled: !!gymId && !!orderId,
  });
}

/** Crea la orden. Un proveedor de OTRO gym es 404 (aislamiento por gym). */
export function useCreateErpPurchaseOrder(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      supplier_id: string;
      branch_id?: string | null;
      status?: "draft" | "ordered";
      reference?: string;
      expected_on?: string;
      ordered_on?: string;
      note?: string;
      lines: { product_id: string; qty: number; unit_cost?: string }[];
    }) => (await api.post<ErpPurchaseOrder>(`/gym/${gymId}/erp/purchase-orders`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["erp-purchase-orders", gymId] }),
  });
}

/**
 * Recibe la orden (total o parcial): CARGA EL STOCK con su costo real. `items`
 * vacío = todo lo pendiente. 400 si la orden está cerrada/anulada o si se pide
 * más de lo ordenado.
 */
export function useReceiveErpPurchaseOrder(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      items,
      update_cost,
      note,
    }: {
      id: string;
      items?: { line_id: string; qty: number }[];
      update_cost?: boolean;
      note?: string;
    }) =>
      (
        await api.post<ErpPurchaseOrder>(`/gym/${gymId}/erp/purchase-orders/${id}/receive`, {
          items: items ?? [],
          update_cost: update_cost ?? true,
          note: note ?? "",
        })
      ).data,
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["erp-purchase-orders", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-purchase-order", gymId, vars.id] });
      // Recibir mueve el ledger de inventario: stock, valuación y P&L.
      qc.invalidateQueries({ queryKey: ["erp-products", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-valuation", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
    },
  });
}

/** Anula la orden (o su pendiente). Lo ya recibido NO se revierte aquí. */
export function useCancelErpPurchaseOrder(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason?: string }) =>
      (
        await api.post<ErpPurchaseOrder>(`/gym/${gymId}/erp/purchase-orders/${id}/cancel`, {
          reason: reason ?? "",
        })
      ).data,
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ["erp-purchase-orders", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-purchase-order", gymId, vars.id] });
    },
  });
}

/** Valuación del inventario (valor, capital dormido, rotación). No paginada. */
export function useErpInventoryValuation(gymId: string, days = 90) {
  return useQuery({
    queryKey: ["erp-valuation", gymId, days],
    queryFn: async () =>
      (
        await api.get<InventoryValuation>(
          `/gym/${gymId}/erp/reports/inventory-valuation?days=${days}`,
        )
      ).data,
    enabled: !!gymId,
  });
}

export function useErpPnl(gymId: string, from: string, to: string, branch?: string) {
  const branchQ = branch ? `&branch=${branch}` : "";
  return useQuery({
    queryKey: ["erp-pnl", gymId, from, to, branch ?? ""],
    queryFn: async () =>
      (await api.get<ErpPnl>(`/gym/${gymId}/erp/reports/pnl?from=${from}&to=${to}${branchQ}`)).data,
    enabled: !!gymId && !!from && !!to,
  });
}

export function useUpsertPlatformSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      gymId,
      body,
    }: {
      gymId: string;
      body: {
        saas_plan: string;
        monthly_price: string;
        status: string;
        next_billing_date: string | null;
      };
    }) => (await api.put(`/platform/gyms/${gymId}/subscription`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-gyms"] }),
  });
}

// --- Tickets, moderación de posts y handoff de salida ---
export function useGymTickets(gymId: string, status?: string) {
  return useQuery({
    queryKey: ["gym-tickets", gymId, status ?? "all"],
    queryFn: () =>
      getList<import("./types").GymTicket>(
        `/gym/${gymId}/tickets${status ? `?status=${status}` : ""}`,
      ),
    enabled: !!gymId,
  });
}

export function useTicketReply(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ticketId, body }: { ticketId: string; body: string }) =>
      (await api.post(`/gym/${gymId}/tickets/${ticketId}/messages`, { body })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-tickets", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useTicketStatus(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ticketId, status }: { ticketId: string; status: string }) =>
      (await api.patch(`/gym/${gymId}/tickets/${ticketId}`, { status })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-tickets", gymId] });
      // Cerrar un ticket baja el pendiente "reportes abiertos".
      invalidarPendientes(qc, gymId);
    },
  });
}

export function useGymPendingPosts(gymId: string) {
  return useQuery({
    queryKey: ["gym-posts", gymId],
    queryFn: () => getList<import("./types").AthletePost>(`/gym/${gymId}/posts?status=pending`),
    enabled: !!gymId,
  });
}

/**
 * Aprueba o rechaza un post pendiente. Al RECHAZAR el motivo es obligatorio
 * (`400 {"code":"reason_required"}` si falta): es lo que se le dice al autor y
 * lo único contra lo que puede apelar. `approve` ignora motivo y nota.
 */
export function useDecidePost(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      postId,
      action,
      reason,
      note,
    }: {
      postId: string;
      action: "approve" | "reject";
      reason?: MotivoModeracion | "";
      note?: string;
    }) =>
      (
        await api.post(
          `/gym/${gymId}/posts/${postId}/${action}`,
          action === "reject" ? { reason, note: note || "" } : {},
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-posts", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
      // Moderar baja el pendiente "posts en moderación".
      invalidarPendientes(qc, gymId);
    },
  });
}

/**
 * Cola de comentarios reportados del gym (moderación REACTIVA). Un reporte de
 * un atleta oculta el comentario del feed; esta lista es la única vía para
 * devolverlo o borrarlo definitivamente.
 */
export function useGymReportedComments(gymId: string) {
  return useQuery({
    queryKey: ["gym-reported-comments", gymId],
    queryFn: () =>
      getList<import("./types").ReportedComment>(`/gym/${gymId}/reported-comments`),
    enabled: !!gymId,
  });
}

/**
 * Resuelve un comentario reportado: `approve` lo restaura en el feed
 * (`hidden=false`, contador de reportes a cero) y `reject` lo borra. Al eliminar
 * el motivo es OBLIGATORIO (`400 {"code":"reason_required"}`): es el texto que
 * recibe el autor, porque después del borrado ya no queda de dónde leerlo.
 */
export function useDecideComment(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      commentId,
      action,
      reason,
      note,
    }: {
      commentId: string;
      action: "approve" | "reject";
      reason?: MotivoModeracion | "";
      note?: string;
    }) =>
      (
        await api.post(
          `/gym/${gymId}/comments/${commentId}/${action}`,
          action === "reject" ? { reason, note: note || "" } : {},
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-reported-comments", gymId] });
      // Restaurar devuelve el comentario al feed: el conteo de comentarios cambia.
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

// --- Debido proceso: apelaciones y señal de moderación ---

/**
 * Cola de apelaciones del gym. Por defecto sólo las que esperan su decisión
 * (`pending`); `status=all` trae el histórico, incluidas las que ya escalaron a
 * Nucleo (ésas ya no las resuelve el gym).
 */
export function useGymAppeals(gymId: string, status?: string) {
  return useQuery({
    queryKey: ["gym-appeals", gymId, status ?? "pending"],
    queryFn: async () =>
      (
        await api.get<Appeal[]>(
          `/gym/${gymId}/appeals${status ? `?status=${status}` : ""}`,
        )
      ).data,
    enabled: !!gymId,
  });
}

/**
 * El gym re-revisa una apelación. `accept` RESTAURA el contenido (el post vuelve
 * al feed / el comentario deja de estar oculto); `reject` mantiene la sanción.
 * En ambos casos el backend avisa al atleta.
 */
export function useDecideAppeal(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      appealId,
      action,
      note,
      reason,
    }: {
      appealId: string;
      action: "accept" | "reject";
      note?: string;
      reason?: MotivoModeracion | "";
    }) =>
      (
        await api.post<Appeal>(`/gym/${gymId}/appeals/${appealId}/${action}`, {
          note: note || "",
          ...(reason ? { reason } : {}),
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-appeals", gymId] });
      // Aceptar republica: el feed, la cola de posts y la de comentarios cambian.
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-posts", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-reported-comments", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

/**
 * Señal de moderación: bloqueos y reportes ACUMULADOS por atleta dentro de este
 * gym. Sólo conteos — el backend nunca devuelve quién bloqueó ni quién reportó, y
 * omite a quien no supera el umbral de anonimato.
 */
export function useModerationSignals(gymId: string) {
  return useQuery({
    queryKey: ["gym-moderation-signals", gymId],
    queryFn: async () =>
      (await api.get<ModerationSignal[]>(`/gym/${gymId}/moderation-signals`)).data,
    enabled: !!gymId,
  });
}

/**
 * Cola de apelaciones ESCALADAS a Nucleo (todos los gyms, superadmin). Por
 * defecto `status=escalated`, que es lo que espera decisión de soporte.
 */
export function usePlatformAppeals(status: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["platform-appeals", status ?? "escalated"],
    queryFn: async () =>
      (await api.get<Appeal[]>(`/platform/appeals${status ? `?status=${status}` : ""}`)).data,
    enabled,
  });
}

/** Soporte de Nucleo resuelve una escalada. Última instancia: no hay otra vuelta. */
export function useDecidePlatformAppeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      appealId,
      action,
      note,
      reason,
    }: {
      appealId: string;
      action: "accept" | "reject";
      note?: string;
      reason?: MotivoModeracion | "";
    }) =>
      (
        await api.post<Appeal>(`/platform/appeals/${appealId}/${action}`, {
          note: note || "",
          ...(reason ? { reason } : {}),
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-appeals"] });
      // La apelación también vive en la cola del gym: su estado cambió.
      qc.invalidateQueries({ queryKey: ["gym-appeals"] });
    },
  });
}

// --- Moderación del contenido escrito DENTRO de los clubes ---
// (`apps/clubs/moderation.py`). Hasta ahora esta cola sólo se leía entrando al
// Django admin: un club es un canal de difusión a decenas de atletas y nadie del
// gimnasio podía ver qué se publicaba ahí.

/** Filtros de la cola de contenido de club. Todos opcionales; vacío = todo. */
export interface ClubContentFilters {
  /** `announcement | activity | challenge | post`. Vacío = los cuatro. */
  kind?: string;
  /** Acota a un club concreto del gimnasio. */
  club_id?: string;
  /** `approved | rejected`. */
  status?: string;
  /** `true` = sólo lo que un miembro denunció: la cola urgente. */
  reported?: boolean;
}

function qsContenidoDeClub(filtros: ClubContentFilters): string {
  const params = new URLSearchParams();
  if (filtros.kind) params.set("kind", filtros.kind);
  if (filtros.club_id) params.set("club_id", filtros.club_id);
  if (filtros.status) params.set("status", filtros.status);
  // Sólo se manda cuando es `true`: `reported=false` también filtraría en el
  // backend (`_es_verdadero` lo lee como falso, pero el parámetro viaja igual) y
  // ensuciaría la clave de caché con dos URLs equivalentes.
  if (filtros.reported) params.set("reported", "true");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/**
 * Todo el texto escrito dentro de los clubes de ESTE gimnasio (los cuatro tipos).
 *
 * El endpoint devuelve un **array plano** (sin cursor), así que no pasa por
 * `getList`. El aislamiento por gym lo impone el backend filtrando por
 * `club__gym_id`: no existe un modo "todos los clubes".
 */
export function useGymClubContent(gymId: string, filtros: ClubContentFilters = {}) {
  return useQuery({
    queryKey: ["gym-club-content", gymId, filtros],
    queryFn: async () =>
      (
        await api.get<ClubContentRow[]>(
          `/gym/${gymId}/club-content${qsContenidoDeClub(filtros)}`,
        )
      ).data,
    enabled: !!gymId,
  });
}

/**
 * El gimnasio retira (`reject`) o restaura (`approve`) contenido de sus clubes.
 *
 * Al retirar el motivo es OBLIGATORIO (mismo `exigir_motivo` que el feed: 400
 * `reason_required` si falta) porque es lo que se le dice al autor. Retirar **no
 * borra**: el texto se conserva para que quede constancia de lo que se publicó.
 */
export function useDecideClubContent(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      kind,
      contentId,
      action,
      reason,
      note,
    }: {
      kind: ClubContentKind | string;
      contentId: string;
      action: "approve" | "reject";
      reason?: MotivoModeracion | "";
      note?: string;
    }) =>
      (
        await api.post<ClubContentRow>(
          `/gym/${gymId}/club-content/${kind}/${contentId}/${action}`,
          action === "reject" ? { reason, note: note || "" } : {},
        )
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-club-content", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

/**
 * Cola de la PLATAFORMA: clubes legados sin gimnasio (`Club.gym = NULL`).
 *
 * Ningún gimnasio los alcanza —no son de nadie—, así que si Nucleo no los mira,
 * nadie los mira. Mismo criterio que las apelaciones escaladas.
 */
export function usePlatformClubContent(filtros: ClubContentFilters, enabled: boolean) {
  return useQuery({
    queryKey: ["platform-club-content", filtros],
    queryFn: async () =>
      (await api.get<ClubContentRow[]>(`/platform/club-content${qsContenidoDeClub(filtros)}`))
        .data,
    enabled,
  });
}

/** Nucleo retira o restaura contenido de un club sin gimnasio. */
export function useDecidePlatformClubContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      kind,
      contentId,
      action,
      reason,
      note,
    }: {
      kind: ClubContentKind | string;
      contentId: string;
      action: "approve" | "reject";
      reason?: MotivoModeracion | "";
      note?: string;
    }) =>
      (
        await api.post<ClubContentRow>(
          `/platform/club-content/${kind}/${contentId}/${action}`,
          action === "reject" ? { reason, note: note || "" } : {},
        )
      ).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-club-content"] }),
  });
}

export function useGymLeaveDecision(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ membershipId, action }: { membershipId: string; action: "request" | "approve" | "cancel" }) =>
      (await api.post(`/gym/${gymId}/memberships/${membershipId}/leave/${action}`, {})).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["memberships", gymId] });
      qc.invalidateQueries({ queryKey: ["membership-detail", gymId] });
      qc.invalidateQueries({ queryKey: ["overdue", gymId] });
      qc.invalidateQueries({ queryKey: ["at-risk", gymId] });
      invalidarPendientes(qc, gymId);
    },
  });
}

// --- Servicios del gym ---
// El CRUD de servicios se fusionó en classes.ServiceType: el catálogo se crea en
// Clases (useServiceTypes/useCreateServiceType/useUpdateServiceType) y su cobro +
// activación se configuran en Planes. Los hooks de /services/manage se retiraron.

// --- Reporte de errores del software (apps.bugreports) ---
// Reporter: cualquier usuario del panel envía un reporte. Consola: el superadmin
// gestiona triage/estado/prompt de fix bajo /platform/reports. Distinto de GymTicket.
export interface ReportInput {
  description: string;
  surface: string;
  app_version?: string;
  build?: string;
  os_name?: string;
  os_version?: string;
  device_model?: string;
  user_agent?: string;
  screen?: string;
  locale?: string;
  timezone?: string;
  stack_trace?: string;
  gym?: string | null;
  attachment?: File | null;
}

/** Estado del kill-switch para la superficie (oculta el reporter si está apagado). */
export function useReportConfig() {
  // Espera a que cargue la cuenta. Antes salía junto con /me con solo tener token, y
  // si /me fallaba por un 429 del throttle de /auth/refresh, cada reintento de la
  // config gastaba otro refresh. Sin config, el botón se muestra igual.
  const cuenta = useMe();
  return useQuery({
    queryKey: ["report-config"],
    queryFn: async () => (await api.get<BugReportConfig>("/reports/config")).data,
    enabled: !!cuenta.data,
    staleTime: 60_000,
  });
}

/** Envía un reporte desde el admin web (multipart por el adjunto opcional). */
export function useSubmitReport() {
  return useMutation({
    mutationFn: async (input: ReportInput) => {
      const form = new FormData();
      Object.entries(input).forEach(([key, value]) => {
        if (key === "attachment" || value === undefined || value === null || value === "") return;
        form.append(key, String(value));
      });
      if (input.attachment) form.append("attachment", input.attachment);
      return (await api.post("/reports", form)).data;
    },
  });
}

/** Filtros de la bandeja. `status` acepta un estado, `open` (default) o `all`. */
export interface ReportFilters {
  status?: string;
  surface?: string;
  kind?: string;
  severity?: string;
  q?: string;
}

/**
 * Bandeja de reportes de TODA la red (superadmin). Usa `getList` porque el
 * endpoint pagina por cursor y la pantalla filtra/ordena sobre el conjunto.
 *
 * Pide `with_prompt=1` para que cada fila traiga su prompt de fix: así el botón
 * de copiar de la lista escribe en el portapapeles en el mismo clic, sin ir al
 * servidor en medio (que es lo que algunos navegadores bloquean).
 */
export function usePlatformReports(filters: ReportFilters, enabled: boolean) {
  const qs = new URLSearchParams([
    ...(Object.entries(filters).filter(([, v]) => !!v) as [string, string][]),
    ["with_prompt", "1"],
  ]).toString();
  return useQuery({
    queryKey: ["platform-reports", filters],
    queryFn: async () => getList<BugReport>(`/platform/reports?${qs}`),
    enabled,
  });
}

/** Ficha completa de un reporte (incluye el prompt de fix para Claude Code). */
export function usePlatformReport(reportId: string) {
  return useQuery({
    queryKey: ["platform-report", reportId],
    queryFn: async () => (await api.get<BugReportDetail>(`/platform/reports/${reportId}`)).data,
    enabled: !!reportId,
  });
}

/** Triage del operador: estado, clasificación y notas. Solo se manda lo que cambia. */
export function useTriagePlatformReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      reportId,
      ...cambios
    }: {
      reportId: string;
      status?: string;
      kind?: string;
      severity?: string;
      operator_notes?: string;
    }) => (await api.patch<BugReportDetail>(`/platform/reports/${reportId}`, cambios)).data,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["platform-reports"] });
      qc.setQueryData(["platform-report", data.id], data);
    },
  });
}

// ===========================================================================
// Lo que hasta hoy obligaba a entrar al Django admin
// (bloqueo de membresías · ficha pública del gimnasio · puerta de recepción)
// ===========================================================================

/**
 * Bloquea el acceso de un socio: **sanción**, no baja ni corte por mora.
 *
 * Tres cosas distintas que el panel no debe confundir:
 *  - **mora** → corte automático a "vencida", que se revierte sola al pagar;
 *  - **salida** → handoff de baja (`useGymLeaveDecision`), que cierra la relación;
 *  - **bloqueo** → esto: la relación sigue viva (conserva puntos de comunidad,
 *    antigüedad e historial) pero sin acceso, y se levanta con `useUnblockMembership`.
 *
 * El `motivo` NO tiene campo propio: viaja en el comentario de
 * `MembershipStatusHistory`, que es append-only y ya llega en `status_history` de
 * la ficha. Queda registrado quién y por qué, sin poder reescribirse después.
 *
 * Idempotente: bloquear dos veces devuelve 200 y deja UNA sola fila de historial.
 * 400 `block_invalid` si el estado no admite bloqueo (solo activa, en prueba,
 * pausada o vencida) · 404 si la membresía no es de ESTE gym · 403 si no es
 * `gym_admin` de él.
 */
export function useBlockMembership(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ membershipId, reason }: { membershipId: string; reason?: string }) =>
      (
        await api.post<Membership>(`/gym/${gymId}/memberships/${membershipId}/block`, {
          reason: reason ?? "",
        })
      ).data,
    onSuccess: (_d, vars) => invalidarMembresia(qc, gymId, vars.membershipId),
  });
}

/**
 * Levanta el bloqueo. El backend devuelve la membresía al estado que tenía ANTES
 * de la sanción (lo lee del historial), no la "activa": desbloquear a un socio
 * vencido lo deja vencido. Por eso el panel no promete un estado concreto y
 * muestra el que responde el servidor.
 *
 * 400 `unblock_invalid` si la membresía no estaba bloqueada.
 */
export function useUnblockMembership(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ membershipId, reason }: { membershipId: string; reason?: string }) =>
      (
        await api.post<Membership>(`/gym/${gymId}/memberships/${membershipId}/unblock`, {
          reason: reason ?? "",
        })
      ).data,
    onSuccess: (_d, vars) => invalidarMembresia(qc, gymId, vars.membershipId),
  });
}

/**
 * Ficha PÚBLICA del gimnasio: exactamente lo que el atleta ve en la app (nombre,
 * logo, descripción, ubicación, contacto y horarios).
 *
 * Va por el mismo `PATCH /gym/{id}` que `useUpdateGymConfig`, pero se mantiene
 * aparte a propósito: aquello son perillas de operación (reservas futuras, riesgo,
 * gracia de mora) y esto es la cara del gimnasio hacia afuera. Mezclarlas haría
 * que un error al guardar la descripción reviviera el umbral de riesgo del
 * formulario de al lado.
 *
 * `is_active`, `platform_commission_pct`, `fixed_fee` y `saas_plan` NO se mandan
 * nunca desde aquí: son de plataforma y el backend los ignora en silencio
 * (responde 200 sin aplicarlos), que es la peor forma de fallar.
 */
export function useUpdateGymProfile(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      name?: string;
      location_text?: string;
      address?: string;
      description?: string;
      /** URL absoluta del logo (el backend valida el formato: es un `URLField`). */
      logo_url?: string;
      lat?: string | null;
      lng?: string | null;
      contact?: Record<string, unknown> | null;
      business_hours?: Record<string, unknown> | null;
      is_public?: boolean;
    }) => (await api.patch<GymAdmin>(`/gym/${gymId}`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-config", gymId] });
      // El nombre del gym también vive en el selector de contexto del header.
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["platform-gyms"] });
    },
  });
}

// --- Puerta del gimnasio (recepción) ---------------------------------------
// `/gym/{id}/access/*`: un solo resolvedor para el carnet del atleta, el pase
// drop-in y el QR de la clase. El panel usa por ahora el BUSCADOR y la admisión;
// el lector de cámara vive en el app.

export type AccessSearch = components["schemas"]["AccessSearch"];
export type AccessSearchResult = components["schemas"]["AccessSearchResult"];
export type AccessAdmit = components["schemas"]["AccessAdmit"];

/**
 * Buscador de recepción acotado a la gente de ESTE gimnasio (socios de cualquier
 * estado y visitantes que compraron un drop-in aquí). Devuelve la misma ficha que
 * el lector de QR, así que dice de un vistazo si la persona ya reservó la clase y
 * si ya está marcada presente — cosa que el selector del padrón no podía decir.
 *
 * El backend ignora las búsquedas de menos de 2 caracteres (contesta 200 con
 * `results: []`), así que el hook no consulta hasta que hay algo que buscar.
 * Del teléfono solo vuelven los últimos 4 dígitos (`phone_hint`), lo justo para
 * desempatar homónimos.
 */
export function useAccessSearch(gymId: string, texto: string, gymClassId?: string) {
  const q = texto.trim();
  const qs = new URLSearchParams({ q });
  if (gymClassId) qs.set("gym_class_id", gymClassId);
  return useQuery({
    queryKey: ["access-search", gymId, q, gymClassId ?? ""],
    queryFn: async () =>
      (await api.get<AccessSearch>(`/gym/${gymId}/access/search?${qs.toString()}`)).data,
    enabled: !!gymId && q.length >= 2,
    staleTime: 15_000,
  });
}

/**
 * Marca presente desde recepción, socio o visitante con pase.
 *
 * A diferencia de `useReceptionCheckin` (que exige la credencial exacta) aquí se
 * manda el `athlete_id` y **el backend decide** qué pase se consume: si hay
 * membresía al día la usa, y si no, el drop-in vigente. El panel nunca elige la
 * credencial — hacerlo sería mover una regla de negocio al cliente.
 *
 * 201 con `granted:true`. 400 `{detail, code, message, granted:false}` con
 * `code`: `no_access`, `checkin_duplicate`, `checkin_window_closed`, `class_full`,
 * `membership_overdue`, `plan_service_not_included`, `plan_class_limit_reached`,
 * `no_open_class`, `dropin_none`. 404 `athlete_not_found`.
 */
export function useAccessAdmit(gymId: string, gymClassId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      athleteId,
      action = "class_checkin",
    }: {
      athleteId: string;
      action?: "class_checkin" | "dropin_entry";
    }) =>
      (
        await api.post<AccessAdmit>(`/gym/${gymId}/access/admit`, {
          action,
          athlete_id: athleteId,
          gym_class_id: gymClassId || null,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["class-checkins", gymId, gymClassId] });
      qc.invalidateQueries({ queryKey: ["class-roster", gymId, gymClassId] });
      qc.invalidateQueries({ queryKey: ["access-search", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
    },
  });
}

export type AccessResolve = components["schemas"]["AccessResolve"];
export type ClassRosterRow = components["schemas"]["ClassRosterRow"];

/**
 * Lee un código en la puerta (carnet del atleta, pase drop-in o QR de clase). NO
 * escribe nada: admitir es aparte. Es lo único que encuentra a un visitante de
 * OTRO box (el buscador por nombre solo ve a la gente de este gimnasio): su
 * carnet trae la acción `sell_dropin`. En el panel el código llega pegado o por
 * una lectora USB, que «teclea» el contenido del QR.
 */
export function useAccessResolve(gymId: string, gymClassId?: string) {
  return useMutation({
    mutationFn: async (code: string) =>
      (
        await api.post<AccessResolve>(`/gym/${gymId}/access/resolve`, {
          code,
          gym_class_id: gymClassId || null,
        })
      ).data,
  });
}

/**
 * Lista de UNA clase para pasar lista: quienes reservaron (y su lista de espera),
 * con su estado. Con `q` además busca socios que NO reservaron (walk-ins).
 * Admin, coach y recepción (`ROLES_OPERAN_CLASES`).
 */
export function useClassRoster(gymId: string, classId: string) {
  return useQuery({
    queryKey: ["class-roster", gymId, classId],
    queryFn: async () =>
      (await api.get<ClassRosterRow[]>(`/gym/${gymId}/classes/${classId}/roster`)).data,
    enabled: !!gymId && !!classId,
  });
}

function refrescarLista(qc: ReturnType<typeof useQueryClient>, gymId: string, classId: string) {
  qc.invalidateQueries({ queryKey: ["class-roster", gymId, classId] });
  qc.invalidateQueries({ queryKey: ["class-checkins", gymId, classId] });
  qc.invalidateQueries({ queryKey: ["gym-classes", gymId] });
  qc.invalidateQueries({ queryKey: ["access-search", gymId] });
}

/**
 * No Show de una reserva (`marcar: true`) o deshacerlo (`false`). No resta puntos
 * ni gasta clase del plan, y libera el lugar a la lista de espera si la clase no
 * ha empezado. Se deshace mientras la ventana de asistencia siga abierta.
 */
export function useNoShow(gymId: string, classId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ reservationId, marcar }: { reservationId: string; marcar: boolean }) => {
      const url = `/gym/${gymId}/classes/${classId}/reservations/${reservationId}/no-show`;
      return (marcar ? await api.post(url) : await api.delete(url)).data;
    },
    onSuccess: () => refrescarLista(qc, gymId, classId),
  });
}

/** Quita una asistencia mal puesta (y los puntos que dio). */
export function useUndoCheckin(gymId: string, classId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (checkinId: string) =>
      (await api.delete(`/gym/${gymId}/classes/${classId}/checkins/${checkinId}`)).data,
    onSuccess: () => refrescarLista(qc, gymId, classId),
  });
}

/** Pases drop-in ACTIVOS del gym (el catálogo público, el mismo que ve el atleta). */
export function usePublicDropins(gymId: string) {
  return useQuery({
    queryKey: ["public-dropins", gymId],
    queryFn: () => getList<DropinProduct>(`/gyms/${gymId}/dropins`),
    enabled: !!gymId,
  });
}

export type DropinCounterSale = components["schemas"]["DropinCounterSale"];

/**
 * Vende un pase en el mostrador y lo cobra en el momento: efectivo, transferencia
 * o el datáfono del gym (`card`). Va como pago MANUAL: sin recargo de Nucleo. El
 * pase nace pagado y ya abre la puerta. Admin y recepción.
 */
export function useSellDropin(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: DropinCounterSale) =>
      (await api.post<{ id: string; product_name: string; amount: string }>(
        `/gym/${gymId}/dropins/sell`,
        body,
      )).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["access-search", gymId] });
      qc.invalidateQueries({ queryKey: ["payments", gymId] });
    },
  });
}

// =============================================================================
// Contracargos (disputas de tarjeta), kardex de inventario y anuncios del gym.
// =============================================================================

/**
 * Contracargos que sufrió ESTE gimnasio. El aislamiento lo impone el backend con
 * el `gym_id` de la URL; aquí solo se filtra por estado.
 */
export function useGymChargebacks(
  gymId: string,
  status?: ChargebackStatus | "",
  /** `false` para quien no administra: la consulta sería un 403 seguro. */
  activo = true,
) {
  const qs = status ? `?status=${status}` : "";
  return useQuery({
    queryKey: ["chargebacks", gymId, status ?? ""],
    queryFn: () => getList<Chargeback>(`/gym/${gymId}/billing/chargebacks${qs}`),
    enabled: !!gymId && activo,
  });
}

/**
 * El gym responde la disputa con su evidencia (asistencias, contrato, chats).
 * Deja el expediente listo y con fecha: el envío al banco lo hace Nucleo por el
 * canal del proveedor, porque Pagalo todavía no expone API de disputas.
 *
 * 400 `chargeback_invalid` si la ventana venció, si el caso ya se resolvió o si
 * no se mandó ni nota ni enlace.
 */
export function useSubmitChargebackEvidence(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      chargebackId,
      notes,
      evidence_url,
    }: {
      chargebackId: string;
      notes?: string;
      evidence_url?: string;
    }) =>
      (
        await api.post<Chargeback>(
          `/gym/${gymId}/billing/chargebacks/${chargebackId}/evidence`,
          { notes, evidence_url },
        )
      ).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["chargebacks", gymId] }),
  });
}

/** Bandeja de contracargos de TODA la red (superadmin). Nucleo adelanta el descubierto; la cuota se descuenta del depósito del gym. */
export function usePlatformChargebacks(
  filtros: { status?: string; gym_id?: string },
  enabled: boolean,
) {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => !!v) as [string, string][],
  ).toString();
  return useQuery({
    queryKey: ["platform-chargebacks", filtros],
    queryFn: () => getList<Chargeback>(`/platform/billing/chargebacks${qs ? `?${qs}` : ""}`),
    enabled,
  });
}

/**
 * Cierra la disputa con el fallo del banco. `won` registra un pago POSITIVO de
 * compensación (el negativo no se edita: histórico inmutable) y `lost` deja la
 * pérdida firme.
 */
export function useResolvePlatformChargeback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      chargebackId,
      result,
      notes,
    }: {
      chargebackId: string;
      result: "won" | "lost";
      notes?: string;
    }) =>
      (
        await api.post<Chargeback>(`/platform/billing/chargebacks/${chargebackId}/resolve`, {
          result,
          notes,
        })
      ).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["platform-chargebacks"] });
      qc.invalidateQueries({ queryKey: ["platform-statements"] });
    },
  });
}

/**
 * Kardex: el ledger de inventario del gym (`?product=&type=`). `Product.stock_qty`
 * es la suma denormalizada de ESTAS filas, así que es la única forma de auditar
 * por qué el stock dice lo que dice.
 */
export function useErpMovements(
  gymId: string,
  filtros: { product?: string; type?: MovementType | "" } = {},
) {
  const qs = new URLSearchParams(
    Object.entries(filtros).filter(([, v]) => !!v) as [string, string][],
  ).toString();
  return useQuery({
    queryKey: ["erp-movements", gymId, filtros.product ?? "", filtros.type ?? ""],
    queryFn: () => getList<ErpMovement>(`/gym/${gymId}/erp/inventory/movements${qs ? `?${qs}` : ""}`),
    enabled: !!gymId,
  });
}

/**
 * Ajuste por conteo físico. Se manda lo CONTADO, nunca la diferencia: si la
 * restara el panel, una venta ocurrida entre leer el stock y mandar el ajuste
 * quedaría borrada. Responde 200 sin asiento cuando el conteo cuadró.
 */
export function useInventoryCount(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { product_id: string; counted_qty: number; note?: string }) =>
      (await api.post<InventoryCountResult>(`/gym/${gymId}/erp/inventory/count`, body)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["erp-products", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-movements", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-valuation", gymId] });
      qc.invalidateQueries({ queryKey: ["erp-pnl", gymId] });
    },
  });
}

/** Anuncios publicados por el gym (los dados de baja ya no vienen). */
export function useGymAnnouncements(gymId: string) {
  return useQuery({
    queryKey: ["gym-announcements", gymId],
    queryFn: () => getList<GymAnnouncement>(`/gym/${gymId}/announcements`),
    enabled: !!gymId,
  });
}

/**
 * Corrige un anuncio ya publicado. **No vuelve a notificar**: el push ya salió y
 * repetirlo por corregir una tilde sería spam para todo el gimnasio.
 */
export function useUpdateAnnouncement(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...input
    }: {
      id: string;
      title?: string;
      body?: string;
      class_type?: string;
      photo?: File | null;
      video?: File | null;
    }) => {
      const form = new FormData();
      if (input.title !== undefined) form.append("title", input.title);
      if (input.body !== undefined) form.append("body", input.body);
      if (input.class_type !== undefined) form.append("class_type", input.class_type);
      if (input.photo) form.append("photo", input.photo);
      if (input.video) form.append("video", input.video);
      return (await api.patch<GymAnnouncement>(`/gym/${gymId}/announcements/${id}`, form)).data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-announcements", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
    },
  });
}

/** Baja del anuncio. Es SOFT-delete: sale del feed y del panel, queda el rastro. */
export function useDeleteAnnouncement(gymId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (await api.delete(`/gym/${gymId}/announcements/${id}`)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gym-announcements", gymId] });
      qc.invalidateQueries({ queryKey: ["gym-feed", gymId] });
    },
  });
}

// ── Encuesta de satisfacción (apps.encuestas) ────────────────────────────────
// Las respuestas son anónimas: el contrato no trae nombre ni correo de nadie.
export type Encuesta = components["schemas"]["Encuesta"];
export type ResultadosEncuesta = components["schemas"]["ResultadosEncuesta"];

export function useEncuestas(gymId: string) {
  return useQuery({
    queryKey: ["encuestas", gymId],
    queryFn: async () => (await api.get<Encuesta[]>(`/gyms/${gymId}/encuestas`)).data,
    enabled: !!gymId,
  });
}

export function useResultadosEncuesta(gymId: string, encuestaId: string) {
  return useQuery({
    queryKey: ["encuesta-resultados", gymId, encuestaId],
    queryFn: async () =>
      (await api.get<ResultadosEncuesta>(`/gyms/${gymId}/encuestas/${encuestaId}/resultados`))
        .data,
    enabled: !!gymId && !!encuestaId,
  });
}
