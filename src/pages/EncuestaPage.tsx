import { useState } from "react";
import { Badge, Button, Group, Progress, Select, SimpleGrid, Stack, Text } from "@mantine/core";
import { Download, Star } from "lucide-react";
import { useEncuestas, useResultadosEncuesta, type Encuesta } from "../api/hooks";
import { NoGymAssigned, PageError, PageLoading } from "../components/PageStatus";
import { GlassCard } from "../components/aurora";
import { PageHeader } from "../components/ui";
import { Encabezado } from "../components/Tarjeta";
import { useAuth } from "../lib/auth";
import { downloadCsv } from "../lib/csv";

/**
 * Resultados de la encuesta de satisfacción de Nucleo (apps.encuestas).
 *
 * La ven el admin del gimnasio y el superadmin. Las respuestas son ANÓNIMAS: el
 * backend no manda nombre ni correo, y esta pantalla no tiene de dónde sacarlos.
 * La encuesta se manda por correo con el comando `enviar_encuesta`; aquí no hay
 * botón de enviar a propósito (mandar correos masivos se confirma antes).
 */

export const LE_GUSTA: Record<string, string> = {
  si: "Sí",
  mas_o_menos: "Más o menos",
  no: "No",
};

function fechaCorta(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function Cifra({ valor, etiqueta }: { valor: string; etiqueta: string }) {
  return (
    <GlassCard padding={18}>
      <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
        {etiqueta}
      </Text>
      <Text fw={700} style={{ fontSize: 30, lineHeight: 1.2 }}>
        {valor}
      </Text>
    </GlassCard>
  );
}

function Barras({ titulo, filas }: { titulo: string; filas: { label: string; n: number }[] }) {
  const total = filas.reduce((a, f) => a + f.n, 0);
  return (
    <GlassCard padding={18}>
      <Encabezado titulo={titulo} />
      <Stack gap="sm">
        {filas.map((f) => {
          const pct = total ? Math.round((f.n * 100) / total) : 0;
          return (
            <div key={f.label}>
              <Group justify="space-between" mb={4}>
                <Text size="sm">{f.label}</Text>
                <Text size="sm" c="dimmed">
                  {f.n} · {pct}%
                </Text>
              </Group>
              <Progress value={pct} color="orange" size="md" />
            </div>
          );
        })}
      </Stack>
    </GlassCard>
  );
}

function Resultados({ gymId, encuesta }: { gymId: string; encuesta: Encuesta }) {
  const { data, isLoading, isError, refetch } = useResultadosEncuesta(gymId, encuesta.id);
  const r = encuesta.resumen;

  if (isLoading) return <PageLoading />;
  if (isError || !data) return <PageError onRetry={() => refetch()} />;

  const comentarios = data.respuestas.filter((x) => x.que_cambiarias.trim());

  const exportar = () =>
    downloadCsv(
      `encuesta-${encuesta.gym_name}-${encuesta.created_at.slice(0, 10)}.csv`,
      ["Fecha", "¿Le ha gustado?", "Calificación (1-5)", "¿Qué cambiaría?"],
      data.respuestas.map((x) => [
        fechaCorta(x.fecha),
        LE_GUSTA[x.le_gusta] ?? x.le_gusta,
        x.calificacion,
        x.que_cambiarias,
      ]),
    );

  return (
    <Stack gap="lg">
      <SimpleGrid cols={{ base: 2, md: 4 }}>
        <Cifra
          etiqueta="Calificación promedio"
          valor={r.promedio === null ? "—" : `${r.promedio.toFixed(1)} ★`}
        />
        <Cifra etiqueta="Respuestas" valor={String(r.respuestas)} />
        <Cifra etiqueta="Invitados" valor={String(r.invitados)} />
        <Cifra etiqueta="Respondió" valor={`${r.tasa_respuesta}%`} />
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Barras
          titulo="¿Te ha gustado Nucleo?"
          filas={["si", "mas_o_menos", "no"].map((k) => ({
            label: LE_GUSTA[k],
            n: r.le_gusta[k] ?? 0,
          }))}
        />
        <Barras
          titulo="Calificación"
          filas={[5, 4, 3, 2, 1].map((n) => ({
            label: `${n} ${n === 1 ? "estrella" : "estrellas"}`,
            n: r.estrellas[String(n)] ?? 0,
          }))}
        />
      </SimpleGrid>

      <GlassCard padding={18}>
        <Encabezado titulo="¿Qué cambiarías?" avisos={<Badge variant="light">{comentarios.length}</Badge>}>
          <Button
            variant="default"
            leftSection={<Download size={16} />}
            onClick={exportar}
            disabled={!data.respuestas.length}
          >
            Descargar CSV
          </Button>
        </Encabezado>
        {comentarios.length === 0 ? (
          <Text c="dimmed" size="sm">
            Todavía nadie ha escrito qué cambiaría.
          </Text>
        ) : (
          <Stack gap="sm">
            {comentarios.map((x) => (
              <div
                key={x.id}
                style={{
                  borderLeft: "2px solid var(--mantine-color-orange-6)",
                  paddingLeft: 12,
                }}
              >
                <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                  {x.que_cambiarias}
                </Text>
                <Group gap={6} mt={4}>
                  <Group gap={2}>
                    {Array.from({ length: x.calificacion }).map((_, i) => (
                      <Star key={i} size={12} fill="currentColor" color="var(--mantine-color-orange-6)" />
                    ))}
                  </Group>
                  <Text size="xs" c="dimmed">
                    {LE_GUSTA[x.le_gusta]} · {fechaCorta(x.fecha)}
                  </Text>
                </Group>
              </div>
            ))}
          </Stack>
        )}
      </GlassCard>
    </Stack>
  );
}

export function EncuestaPage() {
  const { primaryGymId } = useAuth();
  const gymId = primaryGymId ?? "";
  const { data: encuestas, isLoading, isError, refetch } = useEncuestas(gymId);
  const [elegida, setElegida] = useState<string | null>(null);

  if (!gymId) return <NoGymAssigned />;

  const header = (
    <PageHeader
      kicker="Comunidad · Encuesta"
      title="Encuesta de satisfacción"
      subtitle="Lo que tu gente opina de Nucleo. Las respuestas son anónimas."
    />
  );

  if (isLoading)
    return (
      <div>
        {header}
        <PageLoading />
      </div>
    );
  if (isError || !encuestas)
    return (
      <div>
        {header}
        <PageError onRetry={() => refetch()} />
      </div>
    );

  if (encuestas.length === 0)
    return (
      <div>
        {header}
        <GlassCard padding={18}>
          <Text c="dimmed">
            Tu gimnasio todavía no tiene encuestas. Cuando Nucleo mande una, aquí vas a ver los
            resultados.
          </Text>
        </GlassCard>
      </div>
    );

  const actual = encuestas.find((e) => e.id === elegida) ?? encuestas[0];

  return (
    <div>
      {header}
      {encuestas.length > 1 && (
        <Group mb="md">
          <Select
            label="Encuesta"
            w={{ base: "100%", sm: 320 }}
            value={actual.id}
            onChange={setElegida}
            allowDeselect={false}
            data={encuestas.map((e) => ({
              value: e.id,
              label: `${e.titulo} · ${fechaCorta(e.created_at)}${e.abierta ? "" : " (cerrada)"}`,
            }))}
          />
        </Group>
      )}
      <Group gap="xs" mb="md">
        <Badge color={actual.abierta ? "teal" : "gray"} variant="light">
          {actual.abierta ? "Abierta" : "Cerrada"}
        </Badge>
        <Text size="sm" c="dimmed">
          Enviada el {fechaCorta(actual.created_at)}
        </Text>
      </Group>
      <Resultados gymId={gymId} encuesta={actual} />
    </div>
  );
}
