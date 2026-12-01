import { FormEvent, useState } from "react";
import { Button, Group, Modal, NumberInput, SimpleGrid, Stack, Text } from "@mantine/core";
import { TimeInput } from "@mantine/dates";
import { errMsg } from "../../lib/errors";

/**
 * Límite de reserva de UNA clase o de una franja del Horario (Vertikal, 30-nov-2026).
 *
 * Vacío = lo que diga el gimnasio (la configuración de «Las reservas abren» y
 * «Cierre de reservas» arriba de Clases). El cálculo real lo hace el backend
 * (`classes/services.py:politica_de_reserva`); aquí solo se editan los tres
 * números y se muestra lo que el backend ya resolvió.
 */
export type LimiteDeReserva = {
  reservations_open_hours_before?: number | null;
  reservations_close_minutes_before?: number | null;
  reservations_close_previous_day_at?: string | null;
};

export type BorradorLimite = { abre: number | string; cierraMin: number | string; cierraNoche: string };

export function borradorDe(x: LimiteDeReserva | null | undefined): BorradorLimite {
  return {
    abre: x?.reservations_open_hours_before ?? "",
    cierraMin: x?.reservations_close_minutes_before ?? "",
    cierraNoche: x?.reservations_close_previous_day_at?.slice(0, 5) ?? "",
  };
}

/** El cuerpo del PATCH: vacío viaja como `null` (= vuelve al default del gym). */
export function cuerpoDe(b: BorradorLimite): Required<LimiteDeReserva> {
  const num = (v: number | string) => (v === "" || v === null ? null : Number(v));
  return {
    reservations_open_hours_before: num(b.abre),
    reservations_close_minutes_before: num(b.cierraMin),
    reservations_close_previous_day_at: b.cierraNoche ? b.cierraNoche : null,
  };
}

/** ¿La clase (o franja) trae algún límite propio? */
export function tieneLimitePropio(x: LimiteDeReserva | null | undefined): boolean {
  return !!(
    x?.reservations_open_hours_before ||
    x?.reservations_close_minutes_before ||
    x?.reservations_close_previous_day_at
  );
}

/** «jue 19 nov, 11:00 p. m.» en hora de Guatemala. */
export function fechaHoraCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const fecha = d
    .toLocaleDateString("es-GT", { weekday: "short", day: "numeric", month: "short", timeZone: "America/Guatemala" })
    .replace(/\./g, "")
    .replace(/,/g, "");
  const hora = d
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Guatemala" })
    .replace("AM", "a. m.")
    .replace("PM", "p. m.");
  return `${fecha}, ${hora}`;
}

/** «Se puede reservar desde … · Cierra …», con lo que ya resolvió el backend. */
export function textoDeReserva(abre: string | null | undefined, cierra: string | null | undefined): string {
  const desde = abre ? `Se puede reservar desde el ${fechaHoraCorta(abre)}` : "Se puede reservar desde ya";
  const hasta = cierra ? `cierra el ${fechaHoraCorta(cierra)}` : "no cierra antes de la clase";
  return `${desde} · ${hasta}`;
}

/** Los tres campos. `quien`: «esta clase» / «esta franja», para los textos. */
export function CamposLimiteReserva({
  value,
  onChange,
  quien,
}: {
  value: BorradorLimite;
  onChange: (b: BorradorLimite) => void;
  quien: string;
}) {
  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        Límite de reserva
      </Text>
      <Text size="xs" c="dimmed">
        Vacío = la regla del gimnasio. Si pones un cierre aquí, reemplaza al del gimnasio para {quien}.
      </Text>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
        <NumberInput
          label="Abre"
          placeholder="Como el gym"
          rightSection={<Text size="xs" c="dimmed">h antes</Text>}
          rightSectionWidth={56}
          min={1}
          max={720}
          allowDecimal={false}
          value={value.abre}
          onChange={(v) => onChange({ ...value, abre: v })}
        />
        <NumberInput
          label="Cierra"
          placeholder="Como el gym"
          rightSection={<Text size="xs" c="dimmed">min antes</Text>}
          rightSectionWidth={70}
          min={1}
          max={1440}
          allowDecimal={false}
          value={value.cierraMin}
          onChange={(v) => onChange({ ...value, cierraMin: v })}
        />
        <TimeInput
          label="O cierra la noche anterior a las"
          value={value.cierraNoche}
          onChange={(e) => onChange({ ...value, cierraNoche: e.currentTarget.value })}
        />
      </SimpleGrid>
    </Stack>
  );
}

/** El modal del límite de UNA clase (la ocurrencia manda sobre su franja). */
export function LimiteReservaClaseModal({
  clase,
  titulo,
  onClose,
  onSave,
  saving,
}: {
  clase: (LimiteDeReserva & { id: string; reservations_open_at?: string | null; reservations_close_at?: string | null }) | null;
  titulo: string;
  onClose: () => void;
  onSave: (body: Required<LimiteDeReserva>) => Promise<void>;
  saving: boolean;
}) {
  const [borrador, setBorrador] = useState<BorradorLimite>(borradorDe(null));
  const [de, setDe] = useState<string | null>(null);
  const [error, setError] = useState("");
  if (clase && de !== clase.id) {
    setDe(clase.id);
    setBorrador(borradorDe(clase));
    setError("");
  }
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError("");
    try {
      await onSave(cuerpoDe(borrador));
    } catch (err) {
      setError(errMsg(err, "No se pudo guardar el límite de reserva."));
    }
  };
  return (
    <Modal opened={!!clase} onClose={onClose} title={titulo} centered size="lg">
      <form onSubmit={enviar}>
        {clase && (
          <Text size="sm" c="dimmed" mb="md">
            Hoy: {textoDeReserva(clase.reservations_open_at, clase.reservations_close_at)}
          </Text>
        )}
        <CamposLimiteReserva value={borrador} onChange={setBorrador} quien="esta clase" />
        <Text size="xs" c="dimmed" mt="sm">
          Solo cambia esta clase. Para todas las de esa hora, edítalo en el Horario. El coach y recepción pueden
          seguir anotando gente después del cierre.
        </Text>
        {error && (
          <Text c="red" size="sm" mt="sm">
            {error}
          </Text>
        )}
        <Group justify="flex-end" mt="lg" gap="xs">
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            Guardar límite
          </Button>
        </Group>
      </form>
    </Modal>
  );
}
