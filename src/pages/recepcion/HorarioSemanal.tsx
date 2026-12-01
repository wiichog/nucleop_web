import { useMemo, useState } from "react";
import { ActionIcon, Badge, Button, Group, Stack, Text } from "@mantine/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isoLocal, useClasesDelRango } from "../../api/agendaPt";
import type { GymClass } from "../../api/types";
import { PageError } from "../../components/PageStatus";
import { Tarjeta } from "../../components/Tarjeta";

const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-GT", { hour: "2-digit", minute: "2-digit" });

/** Lunes (00:00 local) de la semana de `d`, corrido `semanas` semanas. */
export function lunesDe(d: Date, semanas = 0): Date {
  const lunes = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (lunes.getDay() + 6) % 7; // 0 = lunes
  lunes.setDate(lunes.getDate() - dow + semanas * 7);
  return lunes;
}

/** Los 7 días (lunes a domingo) de la semana que empieza en `lunes`. */
export function diasDeLaSemana(lunes: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(lunes);
    d.setDate(lunes.getDate() + i);
    return d;
  });
}

/** Clases de un día (fecha local `YYYY-MM-DD`), por hora. Las canceladas se quedan: se ven tachadas. */
export function clasesDelDia(clases: GymClass[], dia: string): GymClass[] {
  return clases
    .filter((c) => isoLocal(new Date(c.starts_at)) === dia)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

/** «8/12 inscritos» o «8 inscritos» si la clase no tiene cupo. */
export function cupoDe(c: Pick<GymClass, "reserved_count" | "capacity">): string {
  const n = c.reserved_count ?? 0;
  return c.capacity ? `${n}/${c.capacity} inscritos` : `${n} ${n === 1 ? "inscrito" : "inscritos"}`;
}

/**
 * El horario de la semana del box, para la recepción (Vertikal 30-nov-2026: «que
 * esté el horario semanal así tiene la información de las clases»). Un día a la
 * vez —en el celular siete columnas no caben— con hora, programa, coach y cupo.
 * Tocar una clase la abre abajo para pasar lista.
 */
export function HorarioSemanal({
  gymId,
  claseId,
  onElegir,
}: {
  gymId: string;
  claseId: string;
  onElegir: (clase: GymClass) => void;
}) {
  const hoy = isoLocal(new Date());
  const [semanas, setSemanas] = useState(0);
  const [diaElegido, setDiaElegido] = useState(hoy);
  const lunes = useMemo(() => lunesDe(new Date(), semanas), [semanas]);
  const dias = useMemo(() => diasDeLaSemana(lunes), [lunes]);
  const desde = isoLocal(dias[0]);
  const hasta = isoLocal(dias[6]);
  const clases = useClasesDelRango(gymId, desde, hasta);
  // Al cambiar de semana, el día elegido se queda dentro de ella (hoy si está).
  const dia = diaElegido >= desde && diaElegido <= hasta ? diaElegido : hoy >= desde && hoy <= hasta ? hoy : desde;
  const delDia = clasesDelDia(clases.data ?? [], dia);
  const titulo = `${dias[0].toLocaleDateString("es-GT", { day: "numeric", month: "short" })} – ${dias[6].toLocaleDateString("es-GT", { day: "numeric", month: "short" })}`;

  return (
    <Tarjeta etiqueta="Horario de la semana">
      <Group justify="space-between" wrap="nowrap" mb="xs">
        <ActionIcon variant="subtle" aria-label="Semana anterior" onClick={() => setSemanas((n) => n - 1)}>
          <ChevronLeft size={18} />
        </ActionIcon>
        <div style={{ textAlign: "center" }}>
          <Text fw={700}>Horario de la semana</Text>
          <Text size="xs" c="dimmed">
            {titulo}
            {semanas !== 0 && (
              <>
                {" · "}
                <Text
                  span
                  size="xs"
                  c="var(--mantine-primary-color-filled)"
                  style={{ cursor: "pointer" }}
                  onClick={() => {
                    setSemanas(0);
                    setDiaElegido(hoy);
                  }}
                >
                  Volver a esta semana
                </Text>
              </>
            )}
          </Text>
        </div>
        <ActionIcon variant="subtle" aria-label="Semana siguiente" onClick={() => setSemanas((n) => n + 1)}>
          <ChevronRight size={18} />
        </ActionIcon>
      </Group>

      <Group gap={6} justify="center" wrap="wrap" mb="sm">
        {dias.map((d, i) => {
          const iso = isoLocal(d);
          const n = clasesDelDia(clases.data ?? [], iso).filter((c) => c.status !== "cancelled").length;
          return (
            <Button
              key={iso}
              size="compact-sm"
              variant={iso === dia ? "filled" : iso === hoy ? "light" : "default"}
              onClick={() => setDiaElegido(iso)}
              aria-pressed={iso === dia}
            >
              {DIAS_CORTOS[i]} {d.getDate()}
              {n > 0 && (
                <Text span size="xs" ml={4} opacity={0.7}>
                  ({n})
                </Text>
              )}
            </Button>
          );
        })}
      </Group>

      {clases.isError ? (
        <PageError onRetry={() => clases.refetch()} />
      ) : clases.isLoading ? (
        <Text size="sm" c="dimmed">
          Cargando horario…
        </Text>
      ) : delDia.length === 0 ? (
        <Text size="sm" c="dimmed">
          No hay clases este día.
        </Text>
      ) : (
        <Stack gap={6}>
          {delDia.map((c) => {
            const cancelada = c.status === "cancelled";
            const fin = new Date(new Date(c.starts_at).getTime() + (c.duration_min ?? 60) * 60_000);
            return (
              <Tarjeta
                key={c.id}
                etiqueta={`Pasar lista de ${c.service_type_name || c.class_type} a las ${hora(c.starts_at)}`}
                onClick={cancelada ? undefined : () => onElegir(c)}
                color={c.color || undefined}
                apagada={cancelada}
                style={c.id === claseId ? { outline: "2px solid var(--mantine-primary-color-filled)" } : undefined}
              >
                <Group justify="space-between" wrap="nowrap" gap="sm">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <Text size="sm" fw={600} td={cancelada ? "line-through" : undefined}>
                      {hora(c.starts_at)}–{hora(fin.toISOString())} · {c.service_type_name || c.class_type}
                    </Text>
                    <Text size="xs" c="dimmed" truncate>
                      {c.coach_name || "Sin coach asignado"}
                    </Text>
                  </div>
                  {cancelada ? (
                    <Badge size="sm" variant="light" color="gray">
                      Cancelada
                    </Badge>
                  ) : (
                    <Badge
                      size="sm"
                      variant="light"
                      color={c.capacity && (c.reserved_count ?? 0) >= c.capacity ? "red" : "gray"}
                    >
                      {cupoDe(c)}
                    </Badge>
                  )}
                </Group>
              </Tarjeta>
            );
          })}
        </Stack>
      )}
    </Tarjeta>
  );
}
