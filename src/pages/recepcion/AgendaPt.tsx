import { useState } from "react";
import {
  Badge,
  Button,
  Group,
  Modal,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { DateInput, TimeInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import {
  type CobroPt,
  isoLocal,
  useAgendarPt,
  useCancelarPt,
  useMoverPt,
  usePtCoaches,
  usePtSlots,
  useSesionesPt,
} from "../../api/agendaPt";
import { useMemberships } from "../../api/hooks";
import type { TrainingSession } from "../../api/types";
import { PageError } from "../../components/PageStatus";
import { Encabezado, Tarjeta } from "../../components/Tarjeta";
import { errMsg } from "../../lib/errors";
import { fmtQ } from "../../lib/money";

const ok = (message: string) => notifications.show({ color: "teal", message });
const fail = (error: unknown, porDefecto: string) =>
  notifications.show({ color: "red", message: errMsg(error, porDefecto) });

const FORMATO_FECHA = "DD/MM/YYYY";
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-GT", { hour: "2-digit", minute: "2-digit" });
const diaLargo = (iso: string) =>
  new Date(iso).toLocaleDateString("es-GT", { weekday: "long", day: "numeric", month: "long" });

export const ESTADO_PT: Record<string, { texto: string; color: string }> = {
  pending_payment: { texto: "Pendiente de pago", color: "yellow" },
  scheduled: { texto: "Programada", color: "teal" },
  completed: { texto: "Completada", color: "blue" },
  cancelled: { texto: "Cancelada", color: "gray" },
  no_show: { texto: "No vino", color: "red" },
};

export const COBROS: { value: CobroPt; label: string }[] = [
  { value: "app", label: "Paga en el app" },
  { value: "cash", label: "Efectivo" },
  { value: "bank_transfer", label: "Transferencia" },
  { value: "card", label: "Datáfono" },
];

/** Relaciones cerradas: no se les agenda nada. */
const ESTADOS_TERMINALES = new Set(["former_member", "rejected"]);

/** Fecha local + «HH:MM» → instante ISO (el panel corre en hora de Guatemala). */
export function instanteDe(fecha: Date, horaTexto: string): string | null {
  const m = horaTexto.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), Number(m[1]), Number(m[2]));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Sesiones agrupadas por día local, en orden. */
export function sesionesPorDia(sesiones: TrainingSession[]): [string, TrainingSession[]][] {
  const grupos = new Map<string, TrainingSession[]>();
  for (const s of [...sesiones].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))) {
    const dia = isoLocal(new Date(s.scheduled_at));
    grupos.set(dia, [...(grupos.get(dia) ?? []), s]);
  }
  return [...grupos.entries()];
}

/**
 * Agenda de personal trainer del mostrador (Vertikal 30-nov-2026: «que el perfil
 * de ella pueda asignar las clases de los personals»). Lista las sesiones de los
 * próximos 7 días y agenda nuevas: atleta + trainer + hora. El precio es el del
 * trainer y la agenda la valida el backend (su horario, sus otras sesiones y sus
 * clases); aquí solo se elige.
 */
export function AgendaPt({ gymId }: { gymId: string }) {
  const hoy = new Date();
  const desde = isoLocal(hoy);
  const fin = new Date(hoy);
  fin.setDate(hoy.getDate() + 6);
  const sesiones = useSesionesPt(gymId, desde, isoLocal(fin));
  const cancelar = useCancelarPt(gymId);
  const [agendando, setAgendando] = useState(false);
  const [moviendo, setMoviendo] = useState<TrainingSession | null>(null);
  const [cancelando, setCancelando] = useState<TrainingSession | null>(null);

  const onCancelar = async () => {
    if (!cancelando) return;
    const s = cancelando;
    setCancelando(null);
    try {
      await cancelar.mutateAsync({ id: s.id });
      ok(`Se canceló la sesión de ${s.athlete_name}.`);
    } catch (e) {
      fail(e, "No se pudo cancelar la sesión.");
    }
  };

  const dias = sesionesPorDia(sesiones.data ?? []);

  return (
    <div>
      <Encabezado titulo="Personal trainer">
        <Button onClick={() => setAgendando(true)}>Agendar sesión</Button>
      </Encabezado>
      {sesiones.isError ? (
        <PageError onRetry={() => sesiones.refetch()} />
      ) : sesiones.isLoading ? (
        <Text size="sm" c="dimmed">
          Cargando agenda…
        </Text>
      ) : dias.length === 0 ? (
        <Text size="sm" c="dimmed">
          No hay sesiones de personal trainer en los próximos 7 días.
        </Text>
      ) : (
        <Stack gap="md">
          {dias.map(([dia, lista]) => (
            <div key={dia}>
              <Text size="xs" fw={700} tt="uppercase" c="dimmed" mb={6} style={{ letterSpacing: "0.06em" }}>
                {diaLargo(lista[0].scheduled_at)}
              </Text>
              <Stack gap={6}>
                {lista.map((s) => {
                  const estado = ESTADO_PT[s.status] ?? { texto: s.status, color: "gray" };
                  const viva = s.status === "scheduled" || s.status === "pending_payment";
                  return (
                    <Tarjeta key={s.id} etiqueta={`Sesión de ${s.athlete_name}`} apagada={!viva}>
                      <Group justify="space-between" wrap="wrap" gap="sm">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <Text size="sm" fw={600}>
                            {hora(s.scheduled_at)} · {s.athlete_name}
                          </Text>
                          <Text size="xs" c="dimmed">
                            Con {s.coach_name || "trainer"} · {fmtQ(s.price, { decimals: 2 })}
                          </Text>
                          <Badge size="xs" variant="light" color={estado.color} mt={4}>
                            {estado.texto}
                          </Badge>
                        </div>
                        {viva && (
                          <Group gap="xs">
                            <Button size="xs" variant="default" onClick={() => setMoviendo(s)}>
                              Mover
                            </Button>
                            <Button size="xs" variant="subtle" color="red" onClick={() => setCancelando(s)}>
                              Cancelar
                            </Button>
                          </Group>
                        )}
                      </Group>
                    </Tarjeta>
                  );
                })}
              </Stack>
            </div>
          ))}
        </Stack>
      )}

      <AgendarPtModal gymId={gymId} opened={agendando} onClose={() => setAgendando(false)} />
      <MoverPtModal gymId={gymId} sesion={moviendo} onClose={() => setMoviendo(null)} />
      <Modal opened={!!cancelando} onClose={() => setCancelando(null)} title="Cancelar sesión" centered>
        <Text size="sm">
          {cancelando?.status === "scheduled"
            ? `La sesión de ${cancelando.athlete_name} ya está pagada: cancelarla le devuelve el dinero. Si no eres administrador, el sistema no te deja; puedes moverla de horario.`
            : `Se cancela la sesión de ${cancelando?.athlete_name ?? ""}. Todavía no estaba pagada.`}
        </Text>
        <Group justify="flex-end" mt="lg">
          <Button variant="default" onClick={() => setCancelando(null)}>
            Volver
          </Button>
          <Button color="red" onClick={onCancelar} loading={cancelar.isPending}>
            Cancelar sesión
          </Button>
        </Group>
      </Modal>
    </div>
  );
}

/** Fecha y hora de la sesión: los huecos libres del trainer, o la hora a mano. */
function FechaYHora({
  gymId,
  coachId,
  fecha,
  setFecha,
  horaTexto,
  setHoraTexto,
}: {
  gymId: string;
  coachId: string | null;
  fecha: Date | null;
  setFecha: (d: Date | null) => void;
  horaTexto: string;
  setHoraTexto: (h: string) => void;
}) {
  const slots = usePtSlots(gymId, coachId, fecha ? isoLocal(fecha) : "");
  const libres = slots.data?.days?.[0]?.slots ?? [];
  return (
    <Stack gap="xs">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        <DateInput
          label="Fecha"
          value={fecha}
          onChange={setFecha}
          valueFormat={FORMATO_FECHA}
          minDate={new Date()}
          popoverProps={{ withinPortal: true }}
          required
        />
        <TimeInput
          label="Hora"
          value={horaTexto}
          onChange={(e) => setHoraTexto(e.currentTarget.value)}
          required
        />
      </SimpleGrid>
      {coachId && fecha && libres.length > 0 && (
        <div>
          <Text size="xs" c="dimmed" mb={4}>
            Horas libres del trainer ese día:
          </Text>
          <Group gap={6}>
            {libres.map((s) => (
              <Button
                key={s.start}
                size="compact-xs"
                variant={horaTexto === s.label ? "filled" : "light"}
                onClick={() => setHoraTexto(s.label)}
              >
                {s.label}
              </Button>
            ))}
          </Group>
        </div>
      )}
      {coachId && fecha && !slots.isLoading && libres.length === 0 && (
        <Text size="xs" c="dimmed">
          El trainer no tiene horas publicadas libres ese día. Escribe la hora: el sistema revisa que no
          choque con otra sesión ni con una clase suya.
        </Text>
      )}
    </Stack>
  );
}

function AgendarPtModal({ gymId, opened, onClose }: { gymId: string; opened: boolean; onClose: () => void }) {
  const memberships = useMemberships(gymId);
  const coaches = usePtCoaches(gymId);
  const agendar = useAgendarPt(gymId);
  const [membershipId, setMembershipId] = useState<string | null>(null);
  const [coachId, setCoachId] = useState<string | null>(null);
  const [fecha, setFecha] = useState<Date | null>(null);
  const [horaTexto, setHoraTexto] = useState("");
  const [cobro, setCobro] = useState<CobroPt>("app");
  const [nit, setNit] = useState("");
  const [nombreFactura, setNombreFactura] = useState("");

  const coach = (coaches.data ?? []).find((c) => c.staff_role === coachId || c.id === coachId);
  const instante = fecha ? instanteDe(fecha, horaTexto) : null;

  const cerrar = () => {
    setMembershipId(null);
    setCoachId(null);
    setFecha(null);
    setHoraTexto("");
    setCobro("app");
    setNit("");
    setNombreFactura("");
    onClose();
  };

  const onAgendar = async () => {
    if (!membershipId || !coachId || !instante) return;
    try {
      const s = await agendar.mutateAsync({
        membership_id: membershipId,
        coach: coachId,
        scheduled_at: instante,
        cobro,
        billing_nit: cobro === "app" ? undefined : nit.trim() || "CF",
        billing_name: cobro === "app" ? undefined : nombreFactura.trim() || "CONSUMIDOR FINAL",
      });
      ok(
        s.status === "pending_payment"
          ? `Sesión agendada. ${s.athlete_name} la paga desde el app para confirmarla.`
          : `Sesión agendada y cobrada. ${s.coach_name || "El trainer"} ya la ve en su agenda.`,
      );
      cerrar();
    } catch (e) {
      fail(e, "No se pudo agendar la sesión.");
    }
  };

  return (
    <Modal opened={opened} onClose={cerrar} title="Agendar personal trainer" centered>
      <Stack gap="sm">
        <Select
          label="Atleta"
          placeholder="Busca por nombre…"
          searchable
          value={membershipId}
          onChange={setMembershipId}
          nothingFoundMessage="Nadie con ese nombre"
          comboboxProps={{ withinPortal: true }}
          data={(memberships.data ?? [])
            .filter((m) => !ESTADOS_TERMINALES.has(m.status ?? ""))
            .map((m) => ({ value: m.id, label: m.athlete_name ?? "" }))}
        />
        <Select
          label="Trainer"
          placeholder={coaches.isLoading ? "Cargando trainers…" : "Elige el trainer"}
          value={coachId}
          onChange={setCoachId}
          comboboxProps={{ withinPortal: true }}
          nothingFoundMessage="Ningún coach ofrece personal trainer."
          error={coaches.isError ? "No se pudieron cargar los trainers." : undefined}
          data={(coaches.data ?? []).map((c) => ({
            value: c.staff_role,
            label: `${c.name} · ${fmtQ(c.pt_price, { decimals: 2 })}`,
          }))}
        />
        <FechaYHora
          gymId={gymId}
          coachId={coachId}
          fecha={fecha}
          setFecha={setFecha}
          horaTexto={horaTexto}
          setHoraTexto={setHoraTexto}
        />
        <div>
          <Text size="sm" fw={500} mb={4}>
            Cobro
          </Text>
          <SegmentedControl
            fullWidth
            value={cobro}
            onChange={(v) => setCobro(v as CobroPt)}
            data={COBROS}
          />
        </div>
        {cobro === "app" ? (
          <Text size="xs" c="dimmed">
            Queda pendiente: el atleta la paga con tarjeta desde el app y ahí se confirma.
          </Text>
        ) : (
          <>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              <TextInput label="NIT" placeholder="CF" value={nit} onChange={(e) => setNit(e.currentTarget.value)} />
              <TextInput
                label="Nombre en la factura"
                placeholder="CONSUMIDOR FINAL"
                value={nombreFactura}
                onChange={(e) => setNombreFactura(e.currentTarget.value)}
              />
            </SimpleGrid>
            <Text size="xs" c="dimmed">
              Se registra como pagada al tocar el botón: cobra primero el dinero.
            </Text>
          </>
        )}
        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={cerrar}>
            Cancelar
          </Button>
          <Button
            disabled={!membershipId || !coachId || !instante}
            loading={agendar.isPending}
            onClick={onAgendar}
          >
            {cobro !== "app" && coach ? `Cobrar ${fmtQ(coach.pt_price, { decimals: 2 })} y agendar` : "Agendar"}
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function MoverPtModal({
  gymId,
  sesion,
  onClose,
}: {
  gymId: string;
  sesion: TrainingSession | null;
  onClose: () => void;
}) {
  const mover = useMoverPt(gymId);
  const [fecha, setFecha] = useState<Date | null>(null);
  const [horaTexto, setHoraTexto] = useState("");
  const instante = fecha ? instanteDe(fecha, horaTexto) : null;

  const cerrar = () => {
    setFecha(null);
    setHoraTexto("");
    onClose();
  };

  const onMover = async () => {
    if (!sesion || !instante) return;
    try {
      await mover.mutateAsync({ id: sesion.id, scheduled_at: instante });
      ok(`Sesión de ${sesion.athlete_name} movida.`);
      cerrar();
    } catch (e) {
      fail(e, "No se pudo mover la sesión.");
    }
  };

  return (
    <Modal opened={!!sesion} onClose={cerrar} title={`Mover sesión · ${sesion?.athlete_name ?? ""}`} centered>
      <Stack gap="sm">
        {sesion && (
          <Text size="sm" c="dimmed">
            Ahora: {diaLargo(sesion.scheduled_at)} a las {hora(sesion.scheduled_at)} con {sesion.coach_name}.
          </Text>
        )}
        <FechaYHora
          gymId={gymId}
          coachId={sesion?.coach ?? null}
          fecha={fecha}
          setFecha={setFecha}
          horaTexto={horaTexto}
          setHoraTexto={setHoraTexto}
        />
        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={cerrar}>
            Volver
          </Button>
          <Button disabled={!instante} loading={mover.isPending} onClick={onMover}>
            Mover
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
