import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Badge,
  Box,
  Button,
  Group,
  Modal,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { DateInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import {
  bloquesParaEditar,
  ESTADOS_PROGRAMA,
  fechaLarga,
  lunesDe,
  porSemana,
  sumarDias,
  useAnotarResultado,
  useAtletasCandidatos,
  useBorrarPrograma,
  useBorrarSesion,
  useComentarSesion,
  useCompletarSesion,
  useCopiarSemana,
  useCrearPrograma,
  useDuplicarPrograma,
  useDuplicarSesion,
  useEditarPrograma,
  useGuardarSesion,
  useProgramaPersonal,
  useProgramasPersonales,
  useSesionPersonal,
  useTrainersPersonal,
  type BloquePersonal,
  type EstadoProgramaPersonal,
  type ProgramaPersonal,
  type ProgramaPersonalDetalle,
  type SesionPersonal,
} from "../api/rutinaPersonal";
import type { ScoreType } from "../api/types";
import { NoGymAssigned, PageError, PageLoading } from "../components/PageStatus";
import { PageHeader } from "../components/ui";
import { GlassCard } from "../components/aurora";
import { Encabezado, Tarjeta } from "../components/Tarjeta";
import { useAuth } from "../lib/auth";
import { errMsg } from "../lib/errors";
import { perfilEnGym } from "../lib/perfilPanel";
import type { ParteBorrador } from "../lib/wodPartes";
import { WodPartsEditor } from "./classes/WodPartsEditor";

const SCORE_TYPES: { value: ScoreType; label: string }[] = [
  { value: "none", label: "Sin score" },
  { value: "for_time", label: "Por tiempo" },
  { value: "amrap", label: "AMRAP — reps" },
  { value: "rounds_reps", label: "Rounds + reps" },
  { value: "load", label: "Carga / peso" },
  { value: "emom", label: "EMOM" },
  { value: "points", label: "Puntos" },
];

const FILTROS = [
  { value: "activo", label: "Activos" },
  { value: "borrador", label: "Borradores" },
  { value: "terminado", label: "Terminados" },
  { value: "archivado", label: "Archivados" },
  { value: "", label: "Todos" },
];

const estadoInfo = (e: string) => ESTADOS_PROGRAMA.find((x) => x.value === e) ?? ESTADOS_PROGRAMA[0];

/** `YYYY-MM-DD` ↔ Date local (el DateInput de Mantine trabaja con Date). */
const aFecha = (iso: string | null | undefined) => {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const aIso = (d: Date | null) => (d ? d.toLocaleDateString("en-CA") : null);
const hoyIso = () => new Date().toLocaleDateString("en-CA");

function CampoFecha({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  required?: boolean;
}) {
  return (
    <DateInput
      label={label}
      value={aFecha(value)}
      onChange={(d) => onChange(aIso(d as Date | null))}
      valueFormat="DD/MM/YYYY"
      popoverProps={{ withinPortal: true }}
      clearable={!required}
      required={required}
    />
  );
}

function aviso(e: unknown, porDefecto: string) {
  notifications.show({ color: "red", message: errMsg(e, porDefecto) });
}

/**
 * Rutinas personales: el programa de entrenamiento que el trainer le arma a UN
 * atleta (personal training). El admin ve los de todo el gimnasio; el coach, los
 * que tiene asignados. El atleta lo ve en el app, en «Mi rutina personal».
 */
export function RutinasPersonalesPage() {
  const { primaryGymId, roles, isSuperuser } = useAuth();
  const gymId = primaryGymId ?? "";
  const esAdmin = perfilEnGym(roles, isSuperuser, gymId) === "admin";
  const [params, setParams] = useSearchParams();
  const atletaFiltro = params.get("atleta") ?? "";
  const [estado, setEstado] = useState("activo");
  const programas = useProgramasPersonales(gymId, { athlete: atletaFiltro || undefined, estado: estado || undefined });
  const [abierto, setAbierto] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState(false);

  if (!gymId) return <NoGymAssigned />;

  const lista = programas.data ?? [];
  const nombreFiltrado = atletaFiltro ? lista[0]?.athlete_name : null;

  return (
    <Stack gap="lg">
      <PageHeader
        title="Rutinas personales"
        subtitle="El plan de entrenamiento de cada atleta de personal: sesiones por fecha, sus marcas y sus comentarios."
      />
      <GlassCard>
        <Encabezado
          titulo="Programas"
          avisos={
            atletaFiltro ? (
              <Badge
                variant="light"
                rightSection={
                  <button
                    type="button"
                    aria-label="Quitar filtro de atleta"
                    onClick={() => setParams({})}
                    style={{ border: 0, background: "none", color: "inherit", cursor: "pointer" }}
                  >
                    ✕
                  </button>
                }
              >
                {nombreFiltrado ?? "Un atleta"}
              </Badge>
            ) : null
          }
        >
          <SegmentedControl size="xs" data={FILTROS} value={estado} onChange={setEstado} />
          <Button onClick={() => setNuevo(true)}>Nuevo programa</Button>
        </Encabezado>

        {programas.isLoading ? (
          <PageLoading label="Cargando programas…" />
        ) : programas.isError ? (
          <PageError message={errMsg(programas.error, "No se pudieron cargar los programas.")} onRetry={() => programas.refetch()} />
        ) : lista.length === 0 ? (
          <Text c="dimmed" size="sm">
            {esAdmin
              ? "No hay programas con este filtro. Arma uno con «Nuevo programa»."
              : "No tienes programas con este filtro. Puedes armarle uno a tus atletas de personal con «Nuevo programa»."}
          </Text>
        ) : (
          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="sm">
            {lista.map((p) => (
              <TarjetaPrograma key={p.id} programa={p} onAbrir={() => setAbierto(p.id)} />
            ))}
          </SimpleGrid>
        )}
      </GlassCard>

      <NuevoProgramaModal
        gymId={gymId}
        esAdmin={esAdmin}
        opened={nuevo}
        atletaInicial={atletaFiltro}
        onClose={() => setNuevo(false)}
        onCreado={(id) => {
          setNuevo(false);
          setAbierto(id);
        }}
      />
      <ProgramaModal gymId={gymId} esAdmin={esAdmin} id={abierto} onClose={() => setAbierto(null)} onAbrir={setAbierto} />
    </Stack>
  );
}

function TarjetaPrograma({ programa: p, onAbrir }: { programa: ProgramaPersonal; onAbrir: () => void }) {
  const e = estadoInfo(p.estado);
  return (
    <Tarjeta onClick={onAbrir} etiqueta={`Programa ${p.nombre} de ${p.athlete_name}`} apagada={p.estado === "archivado"}>
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Box style={{ minWidth: 0 }}>
          <Text fw={700} truncate>
            {p.athlete_name}
          </Text>
          <Text size="sm" truncate>
            {p.nombre}
          </Text>
        </Box>
        <Badge color={e.color} variant="light">
          {e.label}
        </Badge>
      </Group>
      <Text size="xs" c="dimmed" mt={6}>
        {p.trainer_name ? `Trainer: ${p.trainer_name}` : "Sin trainer asignado"} · {p.sesiones_completadas}/
        {p.sesiones_total} sesiones hechas
      </Text>
      {p.proxima_sesion ? (
        <Text size="xs" c="dimmed">
          Próxima: {fechaLarga(p.proxima_sesion)}
        </Text>
      ) : null}
    </Tarjeta>
  );
}

// --------------------------------------------------------------------------- //
// Alta
// --------------------------------------------------------------------------- //

function NuevoProgramaModal({
  gymId,
  esAdmin,
  opened,
  atletaInicial,
  onClose,
  onCreado,
}: {
  gymId: string;
  esAdmin: boolean;
  opened: boolean;
  atletaInicial: string;
  onClose: () => void;
  onCreado: (id: string) => void;
}) {
  const [buscar, setBuscar] = useState("");
  const [athlete, setAthlete] = useState<string | null>(atletaInicial || null);
  const [trainer, setTrainer] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [objetivo, setObjetivo] = useState("");
  const [inicio, setInicio] = useState<string | null>(hoyIso());
  const [fin, setFin] = useState<string | null>(null);
  const candidatos = useAtletasCandidatos(gymId, buscar, opened);
  const trainers = useTrainersPersonal(gymId, opened && esAdmin);
  const crear = useCrearPrograma(gymId);

  const opciones = (candidatos.data ?? []).map((a) => ({
    value: a.id,
    label: a.programas_activos ? `${a.nombre} · ${a.programas_activos} activo(s)` : a.nombre,
  }));

  const guardar = () => {
    if (!athlete || !nombre.trim()) return;
    crear.mutate(
      {
        athlete,
        nombre: nombre.trim(),
        objetivo,
        fecha_inicio: inicio,
        fecha_fin: fin,
        ...(esAdmin && trainer ? { trainer } : {}),
      },
      {
        onSuccess: (p) => {
          notifications.show({ color: "teal", message: "Programa creado como borrador." });
          setNombre("");
          setObjetivo("");
          onCreado(p.id);
        },
        onError: (e) => aviso(e, "No se pudo crear el programa."),
      },
    );
  };

  return (
    <Modal opened={opened} onClose={onClose} title="Nuevo programa personal" size="lg" centered>
      <Stack gap="sm">
        <Select
          label="Atleta"
          placeholder={esAdmin ? "Busca por nombre o correo" : "Tus atletas de personal"}
          data={opciones}
          value={athlete}
          onChange={setAthlete}
          searchable
          searchValue={buscar}
          onSearchChange={setBuscar}
          nothingFoundMessage={
            esAdmin ? "Nadie con ese nombre en el gimnasio." : "Sólo aparecen los atletas a los que les das personal."
          }
          filter={({ options }) => options}
          required
        />
        {esAdmin ? (
          <Select
            label="Trainer"
            description="Quién le da el personal. Si lo dejas vacío, quedas tú."
            data={(trainers.data ?? []).map((t) => ({ value: t.id, label: t.nombre }))}
            value={trainer}
            onChange={setTrainer}
            clearable
          />
        ) : null}
        <TextInput
          label="Nombre del programa"
          placeholder="Fuerza 8 semanas"
          value={nombre}
          onChange={(e) => setNombre(e.currentTarget.value)}
          required
        />
        <Textarea
          label="Objetivo"
          placeholder="Subir el back squat a 225 lb"
          value={objetivo}
          onChange={(e) => setObjetivo(e.currentTarget.value)}
          autosize
          minRows={2}
        />
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
          <CampoFecha label="Inicio" value={inicio} onChange={setInicio} />
          <CampoFecha label="Fin (opcional)" value={fin} onChange={setFin} />
        </SimpleGrid>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={guardar} loading={crear.isPending} disabled={!athlete || !nombre.trim()}>
            Crear programa
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

// --------------------------------------------------------------------------- //
// Programa
// --------------------------------------------------------------------------- //

function ProgramaModal({
  gymId,
  esAdmin,
  id,
  onClose,
  onAbrir,
}: {
  gymId: string;
  esAdmin: boolean;
  id: string | null;
  onClose: () => void;
  onAbrir: (id: string) => void;
}) {
  const programa = useProgramaPersonal(gymId, id);
  const [sesion, setSesion] = useState<string | "nueva" | null>(null);
  const [fechaNueva, setFechaNueva] = useState<string | null>(null);
  const p = programa.data;
  return (
    <Modal opened={!!id} onClose={onClose} title={p ? `${p.athlete_name} · ${p.nombre}` : "Programa"} size="xl">
      {programa.isLoading ? (
        <PageLoading />
      ) : programa.isError || !p ? (
        <PageError message={errMsg(programa.error, "No se pudo abrir el programa.")} onRetry={() => programa.refetch()} />
      ) : (
        <Stack gap="md">
          <DatosPrograma key={p.id + p.updated_at} gymId={gymId} esAdmin={esAdmin} programa={p} onCerrar={onClose} onAbrir={onAbrir} />
          <Sesiones
            gymId={gymId}
            programa={p}
            onAbrir={(sid) => setSesion(sid)}
            onNueva={(fecha) => {
              setFechaNueva(fecha);
              setSesion("nueva");
            }}
          />
        </Stack>
      )}
      {p ? (
        <SesionModal
          gymId={gymId}
          programa={p}
          sesionId={sesion === "nueva" ? null : sesion}
          abierta={sesion !== null}
          fechaNueva={fechaNueva}
          onClose={() => setSesion(null)}
          onCreada={(sid) => setSesion(sid)}
        />
      ) : null}
    </Modal>
  );
}

function DatosPrograma({
  gymId,
  esAdmin,
  programa: p,
  onCerrar,
  onAbrir,
}: {
  gymId: string;
  esAdmin: boolean;
  programa: ProgramaPersonalDetalle;
  onCerrar: () => void;
  onAbrir: (id: string) => void;
}) {
  const [nombre, setNombre] = useState(p.nombre);
  const [objetivo, setObjetivo] = useState(p.objetivo ?? "");
  const [notas, setNotas] = useState(p.notas ?? "");
  const [inicio, setInicio] = useState<string | null>(p.fecha_inicio ?? null);
  const [fin, setFin] = useState<string | null>(p.fecha_fin ?? null);
  const [trainer, setTrainer] = useState<string | null>(p.trainer ?? null);
  const [plantilla, setPlantilla] = useState(false);
  const editar = useEditarPrograma(gymId);
  const borrar = useBorrarPrograma(gymId);
  const trainers = useTrainersPersonal(gymId, esAdmin);
  const cambiado =
    nombre !== p.nombre ||
    objetivo !== (p.objetivo ?? "") ||
    notas !== (p.notas ?? "") ||
    inicio !== (p.fecha_inicio ?? null) ||
    fin !== (p.fecha_fin ?? null) ||
    (esAdmin && trainer !== (p.trainer ?? null));

  const guardar = () =>
    editar.mutate(
      {
        id: p.id,
        nombre,
        objetivo,
        notas,
        fecha_inicio: inicio,
        fecha_fin: fin,
        ...(esAdmin && trainer !== (p.trainer ?? null) ? { trainer } : {}),
      },
      {
        onSuccess: () => notifications.show({ color: "teal", message: "Programa guardado." }),
        onError: (e) => aviso(e, "No se pudo guardar el programa."),
      },
    );

  const cambiarEstado = (estado: EstadoProgramaPersonal) =>
    editar.mutate(
      { id: p.id, estado },
      {
        onSuccess: () =>
          notifications.show({
            color: "teal",
            message: estado === "activo" ? "Programa activo: el atleta ya lo ve en su app." : `Programa ${estadoInfo(estado).label.toLowerCase()}.`,
          }),
        onError: (e) => aviso(e, "No se pudo cambiar el estado."),
      },
    );

  const eliminar = () => {
    if (!window.confirm(`¿Borrar el programa «${p.nombre}»? El atleta deja de verlo.`)) return;
    borrar.mutate(p.id, {
      onSuccess: () => {
        notifications.show({ color: "teal", message: "Programa borrado." });
        onCerrar();
      },
      onError: (e) => aviso(e, "No se pudo borrar."),
    });
  };

  return (
    <Stack gap="sm">
      <Group justify="space-between" wrap="wrap">
        <Group gap="xs">
          <Text size="sm" c="dimmed">
            Estado
          </Text>
          <SegmentedControl
            size="xs"
            data={ESTADOS_PROGRAMA.map((e) => ({ value: e.value, label: e.label }))}
            value={p.estado}
            onChange={(v) => cambiarEstado(v as EstadoProgramaPersonal)}
            disabled={editar.isPending}
          />
        </Group>
        <Group gap="xs">
          <Button variant="light" size="xs" onClick={() => setPlantilla(true)}>
            Usar como plantilla
          </Button>
          <Button variant="subtle" color="red" size="xs" onClick={eliminar} loading={borrar.isPending}>
            Borrar programa
          </Button>
        </Group>
      </Group>
      {p.estado === "borrador" ? (
        <Text size="xs" c="yellow">
          Es un borrador: el atleta todavía no lo ve. Cuando esté listo, cambia el estado a «Activo».
        </Text>
      ) : null}
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        <TextInput label="Nombre" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} required />
        {esAdmin ? (
          <Select
            label="Trainer"
            data={(trainers.data ?? []).map((t) => ({ value: t.id, label: t.nombre }))}
            value={trainer}
            onChange={setTrainer}
            clearable
          />
        ) : (
          <TextInput label="Trainer" value={p.trainer_name || "Sin trainer"} readOnly />
        )}
        <CampoFecha label="Inicio" value={inicio} onChange={setInicio} />
        <CampoFecha label="Fin" value={fin} onChange={setFin} />
      </SimpleGrid>
      <Textarea label="Objetivo" value={objetivo} onChange={(e) => setObjetivo(e.currentTarget.value)} autosize minRows={1} />
      <Textarea label="Notas para el atleta" value={notas} onChange={(e) => setNotas(e.currentTarget.value)} autosize minRows={1} />
      {cambiado ? (
        <Group justify="flex-end">
          <Button onClick={guardar} loading={editar.isPending}>
            Guardar cambios
          </Button>
        </Group>
      ) : null}
      <PlantillaModal
        gymId={gymId}
        esAdmin={esAdmin}
        programa={p}
        opened={plantilla}
        onClose={() => setPlantilla(false)}
        onCreado={(id) => {
          setPlantilla(false);
          onAbrir(id);
        }}
      />
    </Stack>
  );
}

function PlantillaModal({
  gymId,
  esAdmin,
  programa: p,
  opened,
  onClose,
  onCreado,
}: {
  gymId: string;
  esAdmin: boolean;
  programa: ProgramaPersonalDetalle;
  opened: boolean;
  onClose: () => void;
  onCreado: (id: string) => void;
}) {
  const [buscar, setBuscar] = useState("");
  const [athlete, setAthlete] = useState<string | null>(p.athlete);
  const [nombre, setNombre] = useState(`${p.nombre} (copia)`);
  const [inicio, setInicio] = useState<string | null>(hoyIso());
  const candidatos = useAtletasCandidatos(gymId, buscar, opened);
  const duplicar = useDuplicarPrograma(gymId);
  const opciones = useMemo(() => {
    const base = (candidatos.data ?? []).map((a) => ({ value: a.id, label: a.nombre }));
    return base.some((o) => o.value === p.athlete) ? base : [{ value: p.athlete, label: p.athlete_name }, ...base];
  }, [candidatos.data, p.athlete, p.athlete_name]);
  return (
    <Modal opened={opened} onClose={onClose} title="Usar como plantilla" centered>
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          Crea un programa nuevo (en borrador) con las mismas sesiones y bloques, corridos para que empiece en la
          fecha que elijas. No copia marcas ni comentarios.
        </Text>
        <Select
          label="Para"
          data={opciones}
          value={athlete}
          onChange={setAthlete}
          searchable
          searchValue={buscar}
          onSearchChange={setBuscar}
          filter={({ options }) => options}
          description={esAdmin ? undefined : "Sólo tus atletas de personal."}
        />
        <TextInput label="Nombre" value={nombre} onChange={(e) => setNombre(e.currentTarget.value)} />
        <CampoFecha label="Empieza" value={inicio} onChange={setInicio} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            loading={duplicar.isPending}
            disabled={!athlete}
            onClick={() =>
              duplicar.mutate(
                { id: p.id, athlete: athlete ?? undefined, nombre, fecha_inicio: inicio },
                {
                  onSuccess: (nuevo) => {
                    notifications.show({ color: "teal", message: "Programa copiado como borrador." });
                    onCreado(nuevo.id);
                  },
                  onError: (e) => aviso(e, "No se pudo copiar el programa."),
                },
              )
            }
          >
            Crear copia
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function resumenBloques(bloques: BloquePersonal[]): string {
  return bloques
    .map((b) => b.title)
    .filter(Boolean)
    .join(" · ");
}

function Sesiones({
  gymId,
  programa: p,
  onAbrir,
  onNueva,
}: {
  gymId: string;
  programa: ProgramaPersonalDetalle;
  onAbrir: (id: string) => void;
  onNueva: (fecha: string) => void;
}) {
  const copiar = useCopiarSemana(gymId);
  const semanas = porSemana(p.sesiones);
  const ultima = p.sesiones.length ? p.sesiones[p.sesiones.length - 1].fecha : null;
  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={4}>Sesiones</Title>
        <Button size="xs" onClick={() => onNueva(ultima ? sumarDias(ultima, 1) : p.fecha_inicio ?? hoyIso())}>
          Agregar sesión
        </Button>
      </Group>
      {semanas.length === 0 ? (
        <Text size="sm" c="dimmed">
          Todavía no hay sesiones. Agrega la primera: una por cada día que el atleta entrena.
        </Text>
      ) : null}
      {semanas.map((semana) => (
        <Box key={semana.lunes}>
          <Group justify="space-between" mb={6}>
            <Text size="xs" fw={700} c="dimmed" tt="uppercase">
              Semana del {fechaLarga(semana.lunes)}
            </Text>
            <Button
              size="compact-xs"
              variant="subtle"
              loading={copiar.isPending && copiar.variables?.desde === semana.lunes}
              onClick={() =>
                copiar.mutate(
                  { id: p.id, desde: semana.lunes },
                  {
                    onSuccess: () =>
                      notifications.show({
                        color: "teal",
                        message: `Semana copiada a la del ${fechaLarga(sumarDias(lunesDe(semana.lunes), 7))}.`,
                      }),
                    onError: (e) => aviso(e, "No se pudo copiar la semana."),
                  },
                )
              }
            >
              Copiar a la semana siguiente
            </Button>
          </Group>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
            {semana.sesiones.map((s) => (
              <Tarjeta key={s.id} onClick={() => onAbrir(s.id)} etiqueta={`Sesión del ${fechaLarga(s.fecha)}`}>
                <Group justify="space-between" wrap="nowrap">
                  <Text fw={600} size="sm">
                    {fechaLarga(s.fecha)}
                    {s.titulo ? ` · ${s.titulo}` : ""}
                  </Text>
                  {s.completada ? (
                    <Badge color="teal" variant="light" size="sm">
                      Hecha
                    </Badge>
                  ) : null}
                </Group>
                <Text size="xs" c="dimmed" lineClamp={2}>
                  {resumenBloques(s.bloques) || "Sin bloques"}
                </Text>
                {s.resultados || s.comentarios_count ? (
                  <Text size="xs" c="dimmed">
                    {s.resultados ? `${s.resultados} marca(s)` : ""}
                    {s.resultados && s.comentarios_count ? " · " : ""}
                    {s.comentarios_count ? `${s.comentarios_count} comentario(s)` : ""}
                  </Text>
                ) : null}
              </Tarjeta>
            ))}
          </SimpleGrid>
        </Box>
      ))}
    </Stack>
  );
}

// --------------------------------------------------------------------------- //
// Sesión
// --------------------------------------------------------------------------- //

function SesionModal({
  gymId,
  programa,
  sesionId,
  abierta,
  fechaNueva,
  onClose,
  onCreada,
}: {
  gymId: string;
  programa: ProgramaPersonalDetalle;
  sesionId: string | null;
  abierta: boolean;
  fechaNueva: string | null;
  onClose: () => void;
  onCreada: (id: string) => void;
}) {
  const sesion = useSesionPersonal(gymId, sesionId);
  const titulo = sesionId ? (sesion.data ? `Sesión del ${fechaLarga(sesion.data.fecha)}` : "Sesión") : "Nueva sesión";
  return (
    <Modal opened={abierta} onClose={onClose} title={titulo} size="xl">
      {sesionId && sesion.isLoading ? (
        <PageLoading />
      ) : sesionId && (sesion.isError || !sesion.data) ? (
        <PageError message={errMsg(sesion.error, "No se pudo abrir la sesión.")} onRetry={() => sesion.refetch()} />
      ) : (
        <Stack gap="lg">
          <EditorSesion
            key={sesion.data ? sesion.data.id + JSON.stringify(sesion.data.bloques.map((b) => b.id)) : "nueva"}
            gymId={gymId}
            programaId={programa.id}
            sesion={sesionId ? sesion.data ?? null : null}
            fechaNueva={fechaNueva}
            onGuardada={(s) => (sesionId ? undefined : onCreada(s.id))}
            onBorrada={onClose}
          />
          {sesionId && sesion.data ? <SeguimientoSesion gymId={gymId} sesion={sesion.data} activo={programa.estado === "activo"} /> : null}
        </Stack>
      )}
    </Modal>
  );
}

function EditorSesion({
  gymId,
  programaId,
  sesion,
  fechaNueva,
  onGuardada,
  onBorrada,
}: {
  gymId: string;
  programaId: string;
  sesion: SesionPersonal | null;
  fechaNueva: string | null;
  onGuardada: (s: SesionPersonal) => void;
  onBorrada: () => void;
}) {
  const [fecha, setFecha] = useState<string | null>(sesion?.fecha ?? fechaNueva ?? hoyIso());
  const [titulo, setTitulo] = useState(sesion?.titulo ?? "");
  const [notas, setNotas] = useState(sesion?.notas ?? "");
  const [bloques, setBloques] = useState<ParteBorrador[]>(
    sesion ? (bloquesParaEditar(sesion.bloques) as ParteBorrador[]) : [],
  );
  const [fechaCopia, setFechaCopia] = useState<string | null>(null);
  const guardar = useGuardarSesion(gymId);
  const duplicar = useDuplicarSesion(gymId);
  const borrar = useBorrarSesion(gymId);

  const enviar = () => {
    if (!fecha) return;
    guardar.mutate(
      {
        programaId,
        sesionId: sesion?.id,
        fecha,
        titulo,
        notas,
        bloques: bloques.map(({ results_count: _r, ...b }) => b) as never,
      },
      {
        onSuccess: (s) => {
          notifications.show({ color: "teal", message: "Sesión guardada." });
          onGuardada(s);
        },
        onError: (e) => aviso(e, "No se pudo guardar la sesión."),
      },
    );
  };

  return (
    <Stack gap="sm">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
        <CampoFecha label="Fecha" value={fecha} onChange={setFecha} required />
        <TextInput label="Título (opcional)" placeholder="Día A · Pierna" value={titulo} onChange={(e) => setTitulo(e.currentTarget.value)} />
      </SimpleGrid>
      <Textarea
        label="Indicaciones"
        placeholder="Tempo 3-1-1 en todas las series. Descansa 2 min entre bloques."
        value={notas}
        onChange={(e) => setNotas(e.currentTarget.value)}
        autosize
        minRows={1}
      />
      <WodPartsEditor partes={bloques} onChange={setBloques} scoreTypes={SCORE_TYPES} personal />
      <Group justify="space-between" wrap="wrap">
        {sesion ? (
          <Group gap="xs">
            <DateInput
              aria-label="Fecha de la copia"
              placeholder="Copiar al…"
              value={aFecha(fechaCopia)}
              onChange={(d) => setFechaCopia(aIso(d as Date | null))}
              valueFormat="DD/MM/YYYY"
              popoverProps={{ withinPortal: true }}
              size="xs"
              clearable
            />
            <Button
              size="xs"
              variant="light"
              disabled={!fechaCopia}
              loading={duplicar.isPending}
              onClick={() =>
                duplicar.mutate(
                  { id: sesion.id, fecha: fechaCopia ?? undefined },
                  {
                    onSuccess: () =>
                      notifications.show({ color: "teal", message: `Sesión duplicada al ${fechaLarga(fechaCopia ?? sesion.fecha)}.` }),
                    onError: (e) => aviso(e, "No se pudo duplicar."),
                  },
                )
              }
            >
              Duplicar sesión
            </Button>
            <Button
              size="xs"
              variant="subtle"
              color="red"
              loading={borrar.isPending}
              onClick={() => {
                if (!window.confirm("¿Borrar esta sesión?")) return;
                borrar.mutate(sesion.id, {
                  onSuccess: () => {
                    notifications.show({ color: "teal", message: "Sesión borrada." });
                    onBorrada();
                  },
                  onError: (e) => aviso(e, "No se pudo borrar la sesión."),
                });
              }}
            >
              Borrar sesión
            </Button>
          </Group>
        ) : (
          <span />
        )}
        <Button onClick={enviar} loading={guardar.isPending} disabled={!fecha}>
          {sesion ? "Guardar sesión" : "Crear sesión"}
        </Button>
      </Group>
    </Stack>
  );
}

/** Marcas del atleta, anotar por él, marcarla hecha y la conversación. */
function SeguimientoSesion({ gymId, sesion, activo }: { gymId: string; sesion: SesionPersonal; activo: boolean }) {
  const anotar = useAnotarResultado(gymId);
  const completar = useCompletarSesion(gymId);
  const comentar = useComentarSesion(gymId);
  const [scores, setScores] = useState<Record<string, string>>({});
  const [texto, setTexto] = useState("");
  const conScore = sesion.bloques.filter((b) => b.score_type !== "none");
  // El backend no deja marcar hecha una sesión futura (cobraría sus puntos por adelantado).
  const futura = sesion.fecha > hoyIso();

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={4}>Seguimiento</Title>
        {sesion.completada ? (
          <Badge color="teal" variant="light">
            Hecha
          </Badge>
        ) : (
          <Button
            size="xs"
            variant="light"
            disabled={!activo || futura}
            title={futura ? "Se marca como hecha el día de la sesión." : undefined}
            loading={completar.isPending}
            onClick={() =>
              completar.mutate(
                { sesionId: sesion.id },
                {
                  onSuccess: () => notifications.show({ color: "teal", message: "Sesión marcada como hecha." }),
                  onError: (e) => aviso(e, "No se pudo marcar."),
                },
              )
            }
          >
            Marcar como hecha
          </Button>
        )}
      </Group>
      {!activo ? (
        <Text size="xs" c="dimmed">
          Las marcas se anotan sólo con el programa activo.
        </Text>
      ) : null}
      {conScore.length === 0 ? (
        <Text size="sm" c="dimmed">
          Ningún bloque lleva score: no hay marcas que anotar.
        </Text>
      ) : (
        conScore.map((b) => (
          <Group key={b.id} justify="space-between" wrap="wrap" gap="xs">
            <Box style={{ minWidth: 0 }}>
              <Text size="sm" fw={600}>
                {b.title}
              </Text>
              <Text size="xs" c="dimmed">
                {b.resultado
                  ? `${b.resultado.raw_score}${b.load_unit && b.score_type === "load" ? ` ${b.load_unit}` : ""}${
                      b.resultado.sets && b.resultado.reps ? ` · ${b.resultado.sets}×${b.resultado.reps}` : ""
                    }${b.resultado.notes ? ` · «${b.resultado.notes}»` : ""}${
                      b.resultado.registrado_por_staff ? " (anotada por el staff)" : ""
                    }`
                  : "Sin marca"}
              </Text>
            </Box>
            {activo ? (
              <Group gap={6} wrap="nowrap">
                <TextInput
                  size="xs"
                  w={110}
                  aria-label={`Marca de ${b.title}`}
                  placeholder={b.score_type === "for_time" ? "m:ss" : b.score_type === "rounds_reps" ? "5+12" : "Marca"}
                  value={scores[b.id ?? ""] ?? ""}
                  onChange={(e) => {
                    const v = e.currentTarget.value;
                    setScores((s) => ({ ...s, [b.id ?? ""]: v }));
                  }}
                />
                <Button
                  size="xs"
                  variant="default"
                  disabled={!(scores[b.id ?? ""] ?? "").trim()}
                  loading={anotar.isPending && anotar.variables?.bloque === b.id}
                  onClick={() =>
                    anotar.mutate(
                      { sesionId: sesion.id, bloque: b.id ?? "", raw_score: (scores[b.id ?? ""] ?? "").trim() },
                      {
                        onSuccess: () => {
                          setScores((s) => ({ ...s, [b.id ?? ""]: "" }));
                          notifications.show({ color: "teal", message: "Marca anotada." });
                        },
                        onError: (e) => aviso(e, "No se pudo anotar la marca."),
                      },
                    )
                  }
                >
                  Anotar
                </Button>
              </Group>
            ) : null}
          </Group>
        ))
      )}

      <Title order={5} mt="sm">
        Comentarios
      </Title>
      {sesion.comentarios.length === 0 ? (
        <Text size="sm" c="dimmed">
          Sin comentarios todavía.
        </Text>
      ) : (
        sesion.comentarios.map((c) => (
          <Box
            key={c.id}
            p="xs"
            style={{
              background: c.del_staff ? "rgba(252,76,2,0.13)" : "rgba(255,255,255,0.06)",
              border: "1px solid var(--a-line)",
              borderRadius: "var(--a-r-control)",
            }}
          >
            <Text size="xs" c="dimmed">
              {c.autor_nombre || (c.del_staff ? "Staff" : "Atleta")} ·{" "}
              {new Date(c.created_at).toLocaleString("es-GT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </Text>
            <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
              {c.texto}
            </Text>
          </Box>
        ))
      )}
      <Group align="flex-end" wrap="nowrap">
        <Textarea
          style={{ flex: 1 }}
          placeholder="Escríbele al atleta…"
          value={texto}
          onChange={(e) => setTexto(e.currentTarget.value)}
          autosize
          minRows={1}
          aria-label="Comentario"
        />
        <Button
          disabled={!texto.trim()}
          loading={comentar.isPending}
          onClick={() =>
            comentar.mutate(
              { sesionId: sesion.id, texto: texto.trim() },
              {
                onSuccess: () => setTexto(""),
                onError: (e) => aviso(e, "No se pudo enviar el comentario."),
              },
            )
          }
        >
          Enviar
        </Button>
      </Group>
    </Stack>
  );
}
