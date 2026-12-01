import { useState, type FormEvent } from "react";
import { Alert, Anchor, Button, Divider, Group, Modal, Select, SimpleGrid, Switch, Text, Textarea, TextInput } from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import { useCreateWod, useWods } from "../../api/hooks";
import type { ScoreType, Wod } from "../../api/types";
import { errDeCampo, errMsg } from "../../lib/errors";
import { enFrase } from "../../lib/rutina";
import { deIso, fechaLarga, wodDelDia } from "../../lib/semanaWod";
import { tituloAutomaticoWod } from "../../lib/tituloWod";
import { errorDePartes, partesParaGuardar, type ParteBorrador } from "../../lib/wodPartes";
import { ArmarBloquesDesdeTexto } from "./ArmarBloquesDesdeTexto";
import { WodPartsEditor } from "./WodPartsEditor";

/** Un programa (servicio con rutina) que se puede elegir; `rutina` = cómo se llama su rutina. */
export type OpcionPrograma = { value: string; label: string; rutina: string };

const iso = (d: Date | null) => (d ? d.toLocaleDateString("en-CA") : "");

// Guardar: el backend responde `{"detail": {"parts": ["…"]}}`; se muestra el texto limpio.
const failWod = (error: unknown, porDefecto: string) =>
  notifications.show({
    color: "red",
    message:
      errDeCampo(error, "parts") ??
      errDeCampo(error, "service_type") ??
      errDeCampo(error, "title") ??
      errDeCampo(error, "date") ??
      errMsg(error, porDefecto),
  });

/**
 * Programar la rutina de un día (el WOD en CrossFit): se arma por bloques, a mano
 * o pegando el texto.
 *
 * La fecha va con `DatePickerInput` y NO con `DateInput` (bug de Vertikal,
 * 30-nov-2026: «al entrar ahí no funciona ningún botón», desde Safari del iPhone).
 * El calendario de `DateInput` (Mantine 7.17) sólo se cierra cuando su campo
 * pierde el foco: en iOS tocar un botón no le quita el foco a nadie y su cierre
 * «al tocar fuera» nunca se arma (compara contra un nodo que todavía es null).
 * Una vez abierto, el calendario se quedaba encima del formulario —por arriba
 * del modal— y se tragaba los toques de Programa, Título, el texto y «Armar
 * bloques». El de `DatePickerInput` es un botón cuyo calendario sí se cierra al
 * tocar fuera, y en el celular no saca teclado.
 */
export function NuevoWodModal({
  gymId,
  fecha,
  programa: programaInicial,
  opcionesPrograma,
  scoreTypes,
  onClose,
  onCreado,
  onEditar,
}: {
  gymId: string;
  /** La fecha que se programa (abre el modal); null = cerrado. */
  fecha: string | null;
  programa: string;
  opcionesPrograma: OpcionPrograma[];
  scoreTypes: { value: ScoreType; label: string }[];
  onClose: () => void;
  onCreado: (fecha: string) => void;
  onEditar: (w: Wod) => void;
}) {
  const create = useCreateWod(gymId);
  const [date, setDate] = useState<Date | null>(null);
  const [programa, setPrograma] = useState("");
  const [texto, setTexto] = useState("");
  const [partes, setPartes] = useState<ParteBorrador[]>([]);
  const [published, setPublished] = useState(true);
  // Título (ronda 6): automático («CrossFit - Lun, 16 Nov») y se recalcula con la
  // fecha y el programa HASTA que se escribe a mano.
  const [titulo, setTitulo] = useState("");
  const [tituloManual, setTituloManual] = useState(false);
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);
  const dateStr = iso(date);
  const opcion = opcionesPrograma.find((o) => o.value === programa);
  const nombrePrograma = programa ? (opcion?.label ?? null) : null;
  // «WOD» en CrossFit, «Rutina del día» en Pilates (lenguaje por disciplina).
  const rutina = opcion?.rutina ?? "WOD";
  const tituloAuto = tituloAutomaticoWod(dateStr, nombrePrograma);
  // El del día elegido, para no ofrecer crear uno que ya existe.
  const delDia = useWods(gymId, dateStr);

  if (fecha && hydratedFor !== fecha) {
    setHydratedFor(fecha);
    setDate(deIso(fecha));
    setPrograma(programaInicial);
    setTexto("");
    setPartes([]);
    setPublished(true);
    setTitulo("");
    setTituloManual(false);
  }
  if (!fecha && hydratedFor) setHydratedFor(null);

  const existente = date && dateStr ? wodDelDia((delDia.data ?? []) as Wod[], dateStr, programa) : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!date) {
      notifications.show({ color: "red", message: "Elige la fecha." });
      return;
    }
    // Solo bloques (ronda 6): la rutina ya no se guarda como texto suelto.
    const errorBloques = errorDePartes(partes, { exigirBloque: true });
    if (errorBloques) {
      notifications.show({ color: "red", message: errorBloques });
      return;
    }
    const tituloEscrito = tituloManual ? titulo.trim() : "";
    try {
      // Sin descripción: el texto pegado es solo ayuda para armar los bloques. Sin
      // título escrito a mano no se manda: el backend pone el automático (la misma
      // regla que se ve en el campo). El score lo da el bloque principal.
      await create.mutateAsync({
        service_type: programa || null,
        date: dateStr,
        published,
        ...(tituloEscrito ? { title: tituloEscrito } : {}),
        parts: partesParaGuardar(partes, false),
      });
      notifications.show({
        color: "teal",
        message: published ? "Publicado: ya lo ven los atletas." : "Guardado como borrador.",
      });
      onCreado(dateStr);
      onClose();
    } catch (error) {
      failWod(error, "No se pudo guardar.");
    }
  };

  return (
    <Modal opened={!!fecha} onClose={onClose} title={date ? `${rutina} · ${fechaLarga(date)}` : rutina} size="xl" centered>
      <form onSubmit={submit} noValidate>
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          <DatePickerInput
            label="Fecha"
            value={date}
            onChange={(d) => setDate(d)}
            valueFormat="DD/MM/YYYY"
            popoverProps={{ withinPortal: true }}
          />
          <Select
            label="Programa"
            data={opcionesPrograma.map(({ value, label }) => ({ value, label }))}
            value={programa}
            onChange={(v) => setPrograma(v ?? "")}
            allowDeselect={false}
            // Pilates no salía (Dixon, 30-nov-2026): aquí solo van los servicios
            // que publican rutina. Se dice dónde se activa.
            description="¿Falta una disciplina? Actívale «Publica rutina del día» en Servicios."
          />
        </SimpleGrid>

        {existente ? (
          <Alert color="blue" variant="light" mt="md">
            <Group justify="space-between" wrap="wrap" gap="sm">
              <Text size="sm">Este día ya tiene {enFrase(rutina)}.</Text>
              <Button size="xs" onClick={() => onEditar(existente)}>
                Editar
              </Button>
            </Group>
          </Alert>
        ) : (
          <>
            <TextInput
              label="Título"
              value={tituloManual ? titulo : tituloAuto}
              placeholder={tituloAuto}
              onChange={(e) => {
                setTitulo(e.currentTarget.value);
                setTituloManual(true);
              }}
              description={
                tituloManual ? (
                  <>
                    Escrito a mano: ya no cambia con la fecha ni el programa.{" "}
                    <Anchor component="button" type="button" size="xs" onClick={() => setTituloManual(false)}>
                      Volver al automático
                    </Anchor>
                  </>
                ) : (
                  "Se arma solo con el programa y la fecha. Puedes cambiarlo."
                )
              }
              mt="md"
              maxLength={120}
            />
            <Textarea
              label="Pega el texto de la rutina (opcional)"
              description="Solo es ayuda para armar los bloques: este texto no se guarda."
              placeholder={"Warmup\n3 Sets\n200M Jog\n\nCustom Metcon (Tiempo)\nFor Time\n100 Ring Rows"}
              value={texto}
              onChange={(e) => setTexto(e.currentTarget.value)}
              mt="md"
              autosize
              minRows={3}
              maxRows={12}
            />
            <ArmarBloquesDesdeTexto
              gymId={gymId}
              description={texto}
              partes={partes}
              onAplicar={(d, p) => {
                setTexto(d);
                setPartes(p);
              }}
            />
            <Divider my="md" label="Bloques" labelPosition="left" />
            <WodPartsEditor partes={partes} onChange={setPartes} scoreTypes={scoreTypes} />
            <Group justify="space-between" mt="md" wrap="wrap" gap="sm">
              <Switch label="Publicar ya" checked={published} onChange={(e) => setPublished(e.currentTarget.checked)} />
              <Group gap="sm">
                <Button variant="default" onClick={onClose}>
                  Cancelar
                </Button>
                <Button type="submit" loading={create.isPending}>
                  {published ? `Publicar ${enFrase(rutina)}` : "Guardar borrador"}
                </Button>
              </Group>
            </Group>
          </>
        )}
      </form>
    </Modal>
  );
}
