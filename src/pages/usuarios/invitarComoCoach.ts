import { notifications } from "@mantine/notifications";
import { useInviteCoachFromMembership } from "../../api/hooks";
import { errMsg } from "../../lib/errors";

/**
 * «Invitar como coach» desde la ficha del atleta o desde «Falta plan».
 *
 * Vertikal (8-dic-2026): dos personas que dan clases pidieron entrar como atletas
 * y se quedaron en «Falta plan»; el admin no encontraba cómo hacerlas coach,
 * porque «Invitar coach» vive en Coaches y pide teclear el correo. Esto usa la
 * MISMA invitación (`/coach-invitations` → `coaches.services.invitar_coach`), con
 * el correo que el gym ya tiene en la ficha: no se nombra a nadie sin que acepte.
 * Al aceptar queda coach, sale de «Falta plan» y del padrón (si no tiene plan).
 */
export function useInvitarComoCoach(gymId: string) {
  const invite = useInviteCoachFromMembership(gymId);

  /** `true` si salió la invitación (para cerrar la ventana de donde se llamó). */
  const invitar = async (membershipId: string, nombre: string): Promise<boolean> => {
    if (
      !window.confirm(
        `¿Invitar a ${nombre} como coach? Le llega la invitación al app y al correo. ` +
          "Cuando la acepte aparece en Coaches y ya no te pide plan.",
      )
    )
      return false;
    try {
      const enviada = await invite.mutateAsync(membershipId);
      if (!enviada) {
        notifications.show({
          color: "red",
          message: `${nombre} no tiene correo registrado: invítalo desde Coaches con su correo.`,
        });
        return false;
      }
      notifications.show({
        color: "teal",
        message: `Invitación enviada a ${nombre}. Cuando la acepte en el app, queda como coach.`,
      });
      return true;
    } catch (error) {
      notifications.show({
        color: "red",
        message: errMsg(error, "No se pudo enviar la invitación de coach."),
      });
      return false;
    }
  };

  return { invitar, enviando: invite.isPending };
}
