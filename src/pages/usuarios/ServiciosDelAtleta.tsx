import { useState } from "react";
import { Alert, Badge, Button, Checkbox, Group, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useServiceTypes, useSetMembershipServices } from "../../api/hooks";
import type { MembershipDetail } from "../../api/types";
import { errMsg } from "../../lib/errors";
import { etiquetaServicio, paraElegir } from "../../lib/programas";

/**
 * «Servicios que puede reservar» (punto 2 de Vertikal): qué disciplinas ve y
 * reserva este atleta en el app. Por defecto, las de su plan; el admin puede
 * elegirlas a mano. Quien decide y filtra es el backend
 * (`memberships/services.py:servicios_permitidos`); aquí solo se muestra y se
 * manda la elección.
 */

type Origen = "custom" | "plan" | "all";

const ORIGEN: Record<Origen, string> = {
  custom: "Elegidos a mano para este atleta.",
  plan: "Los que incluye su plan.",
  all: "Su plan no define servicios: ve y reserva todos.",
};

const ok = (m: string) => notifications.show({ color: "teal", message: m });
const fail = (m: string) => notifications.show({ color: "red", message: m });

/** Los IDs de los servicios del plan, en el orden en que vienen. */
export function idsDelPlan(detalle: Pick<MembershipDetail, "plan_services">): string[] {
  return (detalle.plan_services ?? []).map((s) => String(s.id));
}

/** ¿Lo elegido es justo lo del plan? Entonces se guarda como «los del plan» (`[]`). */
export function esLoDelPlan(elegidos: string[], delPlan: string[]): boolean {
  if (delPlan.length === 0 || elegidos.length !== delPlan.length) return false;
  const plan = new Set(delPlan);
  return elegidos.every((id) => plan.has(id));
}

export function ServiciosDelAtleta({
  gymId,
  detalle,
  esAdmin,
  zIndex,
}: {
  gymId: string;
  detalle: MembershipDetail;
  esAdmin: boolean;
  zIndex: number;
}) {
  const [abierto, setAbierto] = useState(false);
  const origen = (detalle.services_source ?? "all") as Origen;
  const puede = detalle.bookable_services ?? [];

  return (
    <div>
      <Group justify="space-between" align="center" gap="xs" wrap="wrap">
        <Text size="xs" c="dimmed" tt="uppercase" fw={600}>
          Servicios que puede reservar
        </Text>
        {esAdmin && (
          <Button size="compact-sm" variant="light" onClick={() => setAbierto(true)}>
            Elegir servicios
          </Button>
        )}
      </Group>
      {origen === "all" ? (
        <Text size="sm">Todos los servicios</Text>
      ) : (
        <Group gap={6} mt={4} wrap="wrap">
          {puede.map((s) => (
            <Badge key={String(s.id)} variant="light" color="gray" size="sm">
              {s.name}
            </Badge>
          ))}
        </Group>
      )}
      <Text size="xs" c="dimmed" mt={4}>
        {ORIGEN[origen]}
        {origen !== "all" && " Incluye los servicios extra que pagó aparte."}
      </Text>
      {esAdmin && (
        <ServiciosModal
          gymId={gymId}
          detalle={detalle}
          opened={abierto}
          onClose={() => setAbierto(false)}
          zIndex={zIndex}
        />
      )}
    </div>
  );
}

function ServiciosModal({
  gymId,
  detalle,
  opened,
  onClose,
  zIndex,
}: {
  gymId: string;
  detalle: MembershipDetail;
  opened: boolean;
  onClose: () => void;
  zIndex: number;
}) {
  const catalogo = useServiceTypes(gymId);
  const guardar = useSetMembershipServices(gymId);
  const delPlan = idsDelPlan(detalle);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [abiertoAntes, setAbiertoAntes] = useState(false);
  if (opened && !abiertoAntes) {
    setAbiertoAntes(true);
    const propios = (detalle.allowed_services ?? []).map((s) => String(s.id));
    setElegidos(propios.length ? propios : delPlan);
  } else if (!opened && abiertoAntes) {
    setAbiertoAntes(false);
  }

  // Sólo programas (y lo que ya tenga elegido): Hybrid entra con CrossFit (lib/programas).
  const servicios = paraElegir(
    (catalogo.data ?? []).filter((s) => s.status === "active"),
    [...elegidos, ...delPlan],
  );
  const nombre = detalle.athlete_name;

  const enviar = async (ids: string[]) => {
    try {
      const saved = await guardar.mutateAsync({ membershipId: detalle.id, serviceTypeIds: ids });
      ok(
        saved.services_source === "custom"
          ? `${nombre} ahora solo ve y reserva: ${(saved.allowed_services ?? []).map((s) => s.name).join(", ")}.`
          : `${nombre} vuelve a los servicios de su plan.`,
      );
      onClose();
    } catch (error) {
      fail(errMsg(error, "No se pudieron guardar los servicios."));
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={`Servicios que puede reservar · ${nombre}`}
      centered
      zIndex={zIndex}
    >
      <Stack gap="sm">
        <Text size="sm" c="dimmed">
          En su app solo verá las clases y la rutina del día de los servicios marcados, y solo
          podrá reservar esos. Los servicios extra que pague aparte se suman solos.
        </Text>
        {catalogo.isError ? (
          <Alert color="red" variant="light">
            No se pudieron cargar los servicios del gimnasio.
          </Alert>
        ) : catalogo.isLoading ? (
          <Text size="sm">Cargando servicios…</Text>
        ) : servicios.length === 0 ? (
          <Text size="sm">Tu gimnasio aún no tiene servicios activos.</Text>
        ) : (
          <Checkbox.Group value={elegidos} onChange={setElegidos}>
            <Stack gap={8}>
              {servicios.map((s) => (
                <Checkbox
                  key={s.id}
                  value={s.id}
                  label={
                    delPlan.includes(s.id) ? `${etiquetaServicio(s)} (incluido en su plan)` : etiquetaServicio(s)
                  }
                />
              ))}
            </Stack>
          </Checkbox.Group>
        )}
        {delPlan.length === 0 && (
          <Text size="xs" c="dimmed">
            Su plan no define servicios: si no marcas ninguno, ve y reserva todos.
          </Text>
        )}
        <Group justify="space-between" mt="sm" gap="xs" wrap="wrap">
          <Button
            variant="subtle"
            onClick={() => enviar([])}
            loading={guardar.isPending}
            disabled={detalle.services_source !== "custom"}
          >
            Usar los del plan
          </Button>
          <Group gap="xs">
            <Button variant="default" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              disabled={elegidos.length === 0}
              loading={guardar.isPending}
              onClick={() => enviar(esLoDelPlan(elegidos, delPlan) ? [] : elegidos)}
            >
              Guardar servicios
            </Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
