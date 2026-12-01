import { useMemo, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Group,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { Download, Info } from "lucide-react";
import { useCoachSummary } from "../api/hooks";
import type { Coach, CoachSummary, CoachSummaryBucket, CoachSummaryClass } from "../api/types";
import { DetailSheet } from "../components/DetailSheet";
import { PageError } from "../components/PageStatus";
import { SectionLabel } from "../components/ui";
import { downloadCsv } from "../lib/csv";
import { errMsg } from "../lib/errors";
import { fmtQ } from "../lib/money";
import { fechaIso, motivoPeriodoInvalido } from "../lib/periodo";

const money = (v: string | number | null | undefined) => fmtQ(v ?? 0, { decimals: 2 });

/** "2026-10-01" → "1/10/2026", sin pasar por UTC (en Guatemala salía el día anterior). */
export function dia(valor: string): string {
  const [a, m, d] = valor.split("-").map(Number);
  return a && m && d ? new Date(a, m - 1, d).toLocaleDateString("es-GT") : valor;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-11-01" → "nov 2026". */
export function mes(valor: string): string {
  const [a, m] = valor.split("-").map(Number);
  return a && m ? `${MESES[m - 1]} ${a}` : valor;
}

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-GT", {
    timeZone: "America/Guatemala",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export const ESTADO_CLASE: Record<string, { label: string; color: string }> = {
  dada: { label: "Dada", color: "teal" },
  cancelada: { label: "Cancelada por el gym", color: "gray" },
  sin_asistencia: { label: "Sin asistencia", color: "red" },
  en_ventana: { label: "Pasando lista", color: "yellow" },
  por_venir: { label: "Por venir", color: "blue" },
};

export const ESTADO_PAGO: Record<string, string> = {
  liquidado: "Pagada",
  en_liquidacion: "En liquidación sin pagar",
  pendiente: "Registrada, sin liquidar",
  por_registrar: "Por liquidar",
};

type Preset = "8s" | "3m" | "6m" | "anio" | "otro";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "8s", label: "8 semanas" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "anio", label: "Este año" },
  { value: "otro", label: "Otro" },
];

/** El rango de cada atajo, en fechas locales `YYYY-MM-DD`. */
export function rangoDePreset(preset: Exclude<Preset, "otro">, hoy = new Date()): { desde: string; hasta: string } {
  const hasta = fechaIso(hoy);
  if (preset === "8s") {
    const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7));
    lunes.setDate(lunes.getDate() - 7 * 7);
    return { desde: fechaIso(lunes), hasta };
  }
  if (preset === "anio") return { desde: fechaIso(new Date(hoy.getFullYear(), 0, 1)), hasta };
  const meses = preset === "3m" ? 3 : 6;
  return { desde: fechaIso(new Date(hoy.getFullYear(), hoy.getMonth() - (meses - 1), 1)), hasta };
}

type Vista = "semanas" | "meses" | "clases" | "pt";
type Filtro = "todas" | "cuentan" | "no_cuentan";

/**
 * Filas para el CSV de la pestaña que se está viendo. En «Clases» baja las que se
 * ven con el filtro elegido («No cuentan», etc.), no todas.
 */
export function csvDe(
  vista: Vista,
  data: CoachSummary,
  clases: CoachSummaryClass[] = data.clases,
): { headers: string[]; rows: (string | number)[][] } {
  if (vista === "semanas" || vista === "meses") {
    const filas = vista === "semanas" ? data.semanas : data.meses;
    return {
      headers: [
        vista === "semanas" ? "Semana (desde)" : "Mes",
        "Hasta",
        "Programadas",
        "Dadas",
        "Canceladas",
        "Sin asistencia",
        "Por dar",
        "Monto clases",
        "Comisión PT",
        "Sesiones PT",
        "Devengado",
      ],
      rows: filas.map((b) => [
        vista === "semanas" ? b.inicio : mes(b.inicio),
        b.fin,
        b.programadas,
        b.dadas,
        b.canceladas,
        b.sin_asistencia,
        b.por_dar,
        b.monto_clases,
        b.comision_pt,
        b.sesiones_pt,
        b.devengado,
      ]),
    };
  }
  if (vista === "pt") {
    return {
      headers: ["Fecha", "Atleta", "Estado", "Precio"],
      rows: data.personal_training.sesiones.map((s) => [
        fechaHora(s.scheduled_at),
        s.athlete_name,
        ESTADO_PT[s.status] ?? s.status,
        s.price,
      ]),
    };
  }
  return {
    headers: ["Fecha", "Clase", "Estado", "Asistencias", "Cuenta para pago", "Monto", "Pago", "Motivo"],
    rows: clases.map((c) => [
      fechaHora(c.starts_at),
      c.class_type,
      ESTADO_CLASE[c.estado]?.label ?? c.estado,
      c.asistencias,
      c.cuenta_para_pago ? "Sí" : "No",
      c.monto ?? "",
      c.estado_pago ? (ESTADO_PAGO[c.estado_pago] ?? c.estado_pago) : "",
      c.motivo,
    ]),
  };
}

/**
 * Resumen y reporte de UN coach (Vertikal, nov-2026): clases dadas por semana y
 * por mes, lo liquidado y lo pendiente, y clase por clase si cuenta para su pago
 * y por qué. Todo lo calcula el backend (`/coaches/{staff}/summary`); aquí solo
 * se muestra. No registra ni liquida nada: eso sigue en «Pagos a coaches».
 */
export function CoachResumenSheet({
  gymId,
  coach,
  onClose,
}: {
  gymId: string;
  coach: Coach | null;
  onClose: () => void;
}) {
  const [preset, setPreset] = useState<Preset>("6m");
  const [desdeOtro, setDesdeOtro] = useState<Date | null>(null);
  const [hastaOtro, setHastaOtro] = useState<Date | null>(null);
  const [vista, setVista] = useState<Vista>("semanas");
  const [filtro, setFiltro] = useState<Filtro>("todas");

  const invalido = preset === "otro" ? motivoPeriodoInvalido(desdeOtro, hastaOtro) : null;
  const rango =
    preset === "otro"
      ? { desde: fechaIso(desdeOtro), hasta: fechaIso(hastaOtro) }
      : rangoDePreset(preset);
  const summary = useCoachSummary(gymId, coach && !invalido ? coach.staff_role : null, rango);
  const data = summary.data;

  const clases = useMemo(() => {
    const todas = data?.clases ?? [];
    if (filtro === "cuentan") return todas.filter((c) => c.cuenta_para_pago);
    if (filtro === "no_cuentan") return todas.filter((c) => !c.cuenta_para_pago);
    return todas;
  }, [data, filtro]);

  const exportar = () => {
    if (!data || !coach) return;
    const { headers, rows } = csvDe(vista, data, clases);
    const quien = (coach.name || coach.email).replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase();
    downloadCsv(`resumen-${quien}-${vista}-${data.desde}-a-${data.hasta}.csv`, headers, rows);
  };

  return (
    <DetailSheet
      opened={!!coach}
      onClose={onClose}
      title={coach ? `Resumen de ${coach.name || coach.email}` : "Resumen del coach"}
      size={760}
    >
      {coach && (
        <Stack gap="md">
          <div>
            <SectionLabel mb={6}>Periodo</SectionLabel>
            <SegmentedControl
              fullWidth
              size="xs"
              value={preset}
              onChange={(v) => setPreset(v as Preset)}
              data={PRESETS}
              aria-label="Periodo del resumen"
            />
            {preset === "otro" && (
              <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm" mt="sm">
                <DatePickerInput
                  label="Desde"
                  placeholder="Desde"
                  value={desdeOtro}
                  onChange={setDesdeOtro}
                  valueFormat="DD/MM/YYYY"
                  error={invalido?.desde}
                />
                <DatePickerInput
                  label="Hasta"
                  placeholder="Hasta"
                  value={hastaOtro}
                  onChange={setHastaOtro}
                  valueFormat="DD/MM/YYYY"
                  error={invalido?.hasta}
                />
              </SimpleGrid>
            )}
          </div>

          {invalido ? (
            <Text size="sm" c="dimmed">
              {invalido.mensaje}
            </Text>
          ) : summary.isError ? (
            <PageError
              message={errMsg(summary.error, "No se pudo cargar el resumen del coach.")}
              onRetry={() => summary.refetch()}
            />
          ) : !data ? (
            <Text size="sm" c="dimmed">
              Calculando…
            </Text>
          ) : (
            <>
              <Text size="sm" c="dimmed">
                Del {dia(data.desde)} al {dia(data.hasta)} ·{" "}
                {data.coach.pay_type === "fixed"
                  ? `Salario fijo ${money(data.coach.fixed_amount)} (no pasa por este cálculo; solo las clases con pago extra)`
                  : `Tarifa por clase ${money(data.coach.per_class_rate)}`}
              </Text>

              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
                <Cifra titulo="Clases dadas" valor={String(data.totales.dadas)} detalle={`de ${data.totales.programadas} programadas`} />
                <Cifra titulo="Liquidado" valor={money(data.dinero.liquidado)} detalle="ya pagado" color="teal" />
                <Cifra
                  titulo="Pendiente"
                  valor={money(data.dinero.pendiente)}
                  detalle="por liquidar en el periodo"
                  color="orange"
                />
                <Cifra titulo="Devengado" valor={money(data.dinero.devengado)} detalle="liquidado + pendiente" />
              </SimpleGrid>

              <DesglosePendiente data={data} />

              <Alert variant="light" color="blue" icon={<Info size={16} />} title="¿Cómo se confirma que una clase se dio?">
                <Text size="sm">{data.ayuda_confirmacion}</Text>
              </Alert>

              <Group justify="space-between" wrap="wrap" gap="xs">
                <Tabs value={vista} onChange={(v) => v && setVista(v as Vista)}>
                  <Tabs.List>
                    <Tabs.Tab value="semanas">Por semana</Tabs.Tab>
                    <Tabs.Tab value="meses">Por mes</Tabs.Tab>
                    <Tabs.Tab value="clases">Clases</Tabs.Tab>
                    <Tabs.Tab value="pt">Personal trainer</Tabs.Tab>
                  </Tabs.List>
                </Tabs>
                <Button size="xs" variant="default" leftSection={<Download size={14} />} onClick={exportar}>
                  Exportar CSV
                </Button>
              </Group>

              {vista === "semanas" && <TablaCubetas filas={data.semanas} etiqueta={(b) => `${dia(b.inicio)} – ${dia(b.fin)}`} />}
              {vista === "meses" && <TablaCubetas filas={data.meses} etiqueta={(b) => mes(b.inicio)} />}
              {vista === "clases" && (
                <>
                  <SegmentedControl
                    size="xs"
                    value={filtro}
                    onChange={(v) => setFiltro(v as Filtro)}
                    data={[
                      { value: "todas", label: "Todas" },
                      { value: "cuentan", label: "Cuentan para pago" },
                      { value: "no_cuentan", label: "No cuentan" },
                    ]}
                    aria-label="Filtrar clases"
                  />
                  <TablaClases filas={clases} />
                </>
              )}
              {vista === "pt" && <PersonalTrainer data={data} />}
            </>
          )}
        </Stack>
      )}
    </DetailSheet>
  );
}

function Cifra({ titulo, valor, detalle, color }: { titulo: string; valor: string; detalle: string; color?: string }) {
  return (
    <div>
      <SectionLabel mb={2}>{titulo}</SectionLabel>
      <Text fw={600} fz="lg" className="a-tabular" c={color}>
        {valor}
      </Text>
      <Text size="xs" c="dimmed">
        {detalle}
      </Text>
    </div>
  );
}

/** De qué está hecho el pendiente, y lo que se le debe de cualquier fecha. */
function DesglosePendiente({ data }: { data: CoachSummary }) {
  const d = data.dinero;
  const partes = [
    { label: "Clases dadas aún sin liquidar", valor: d.por_registrar },
    { label: "Registrado sin liquidación", valor: d.registrado_sin_liquidacion },
    { label: "En liquidación sin pagar", valor: d.en_liquidacion },
  ].filter((p) => Number(p.valor) > 0);
  return (
    <Stack gap={2}>
      {partes.map((p) => (
        <Group key={p.label} justify="space-between" gap="xs">
          <Text size="sm" c="dimmed">
            {p.label}
          </Text>
          <Text size="sm" className="a-tabular">
            {money(p.valor)}
          </Text>
        </Group>
      ))}
      {(Number(d.comision_pt_liquidada) > 0 || Number(d.comision_pt_pendiente) > 0) && (
        <Group justify="space-between" gap="xs">
          <Text size="sm" c="dimmed">
            Comisión de personal trainer (pagada / pendiente)
          </Text>
          <Text size="sm" className="a-tabular">
            {money(d.comision_pt_liquidada)} / {money(d.comision_pt_pendiente)}
          </Text>
        </Group>
      )}
      <Group justify="space-between" gap="xs">
        <Text size="sm" fw={600}>
          Pendiente total, de cualquier fecha
        </Text>
        <Text size="sm" fw={600} className="a-tabular">
          {money(d.pendiente_total)}
        </Text>
      </Group>
    </Stack>
  );
}

function TablaCubetas({
  filas,
  etiqueta,
}: {
  filas: CoachSummaryBucket[];
  etiqueta: (b: CoachSummaryBucket) => string;
}) {
  if (filas.length === 0) return <Text size="sm" c="dimmed">No hay datos en este periodo.</Text>;
  return (
    <Table.ScrollContainer minWidth={560}>
      <Table striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Periodo</Table.Th>
            <Table.Th ta="right">Programadas</Table.Th>
            <Table.Th ta="right">Dadas</Table.Th>
            <Table.Th ta="right">Canceladas</Table.Th>
            <Table.Th ta="right">Por dar</Table.Th>
            <Table.Th ta="right">Sesiones PT</Table.Th>
            <Table.Th ta="right">Devengado</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {filas.map((b) => (
            <Table.Tr key={b.inicio}>
              <Table.Td style={{ whiteSpace: "nowrap" }}>
                {etiqueta(b)}
                {b.parcial && (
                  <Text span size="xs" c="dimmed">
                    {" "}
                    (parcial)
                  </Text>
                )}
              </Table.Td>
              <Table.Td ta="right">{b.programadas}</Table.Td>
              <Table.Td ta="right" fw={600}>
                {b.dadas}
              </Table.Td>
              <Table.Td ta="right">
                {b.canceladas}
                {b.sin_asistencia > 0 && (
                  <Text span size="xs" c="dimmed">
                    {" "}
                    ({b.sin_asistencia} sin asistencia)
                  </Text>
                )}
              </Table.Td>
              <Table.Td ta="right">{b.por_dar}</Table.Td>
              <Table.Td ta="right">{b.sesiones_pt}</Table.Td>
              <Table.Td ta="right" className="a-tabular" style={{ whiteSpace: "nowrap" }}>
                {money(b.devengado)}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function TablaClases({ filas }: { filas: CoachSummaryClass[] }) {
  if (filas.length === 0) return <Text size="sm" c="dimmed">No hay clases que mostrar.</Text>;
  return (
    <Table.ScrollContainer minWidth={620}>
      <Table striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Fecha</Table.Th>
            <Table.Th>Estado</Table.Th>
            <Table.Th ta="right">Asist.</Table.Th>
            <Table.Th ta="right">Monto</Table.Th>
            <Table.Th>Por qué</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {filas.map((c) => {
            const estado = ESTADO_CLASE[c.estado] ?? { label: c.estado, color: "gray" };
            return (
              <Table.Tr key={c.id}>
                <Table.Td style={{ whiteSpace: "nowrap" }}>
                  <Text size="sm">{fechaHora(c.starts_at)}</Text>
                  <Text size="xs" c="dimmed">
                    {c.class_type}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Badge size="sm" variant="light" color={estado.color}>
                    {estado.label}
                  </Badge>
                </Table.Td>
                <Table.Td ta="right">{c.asistencias}</Table.Td>
                <Table.Td ta="right" style={{ whiteSpace: "nowrap" }}>
                  {c.cuenta_para_pago ? (
                    <>
                      <Text size="sm" className="a-tabular">
                        {money(c.monto)}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {c.estado_pago ? ESTADO_PAGO[c.estado_pago] ?? c.estado_pago : ""}
                      </Text>
                    </>
                  ) : (
                    <Text size="sm" c="dimmed">
                      No cuenta
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  <Text size="xs">{c.motivo}</Text>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

const ESTADO_PT: Record<string, string> = {
  pending_payment: "Pendiente de pago",
  scheduled: "Programada",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No se presentó",
};

function PersonalTrainer({ data }: { data: CoachSummary }) {
  const pt = data.personal_training;
  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
        <Cifra titulo="Completadas" valor={String(pt.completadas)} detalle="sesiones" />
        <Cifra titulo="Programadas" valor={String(pt.programadas)} detalle="por dar" />
        <Cifra titulo="Canceladas" valor={String(pt.canceladas)} detalle={`${pt.no_show} no se presentó`} />
        <Cifra
          titulo="Comisión"
          valor={money(Number(data.dinero.comision_pt_liquidada) + Number(data.dinero.comision_pt_pendiente))}
          detalle="pagada + pendiente"
        />
      </SimpleGrid>
      {pt.sesiones.length === 0 ? (
        <Text size="sm" c="dimmed">
          No dio sesiones de personal trainer en este periodo.
        </Text>
      ) : (
        <Table.ScrollContainer minWidth={420}>
          <Table striped>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Fecha</Table.Th>
                <Table.Th>Atleta</Table.Th>
                <Table.Th>Estado</Table.Th>
                <Table.Th ta="right">Precio</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {pt.sesiones.map((s) => (
                <Table.Tr key={s.id}>
                  <Table.Td style={{ whiteSpace: "nowrap" }}>{fechaHora(s.scheduled_at)}</Table.Td>
                  <Table.Td>{s.athlete_name}</Table.Td>
                  <Table.Td>{ESTADO_PT[s.status] ?? s.status}</Table.Td>
                  <Table.Td ta="right" className="a-tabular">
                    {money(s.price)}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      )}
    </Stack>
  );
}
