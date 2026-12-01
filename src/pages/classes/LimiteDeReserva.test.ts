import { describe, expect, it } from "vitest";
import { borradorDe, cuerpoDe, fechaHoraCorta, textoDeReserva, tieneLimitePropio } from "./LimiteDeReserva";

describe("límite de reserva por clase", () => {
  it("vacío viaja como null (vuelve a la regla del gym)", () => {
    expect(cuerpoDe(borradorDe(null))).toEqual({
      reservations_open_hours_before: null,
      reservations_close_minutes_before: null,
      reservations_close_previous_day_at: null,
    });
  });

  it("lee y devuelve lo de la clase, con la hora en HH:MM", () => {
    const b = borradorDe({
      reservations_open_hours_before: 12,
      reservations_close_minutes_before: null,
      reservations_close_previous_day_at: "23:00:00",
    });
    expect(b).toEqual({ abre: 12, cierraMin: "", cierraNoche: "23:00" });
    expect(cuerpoDe({ ...b, cierraMin: "60" })).toEqual({
      reservations_open_hours_before: 12,
      reservations_close_minutes_before: 60,
      reservations_close_previous_day_at: "23:00",
    });
  });

  it("sabe si la clase trae algo propio", () => {
    expect(tieneLimitePropio(null)).toBe(false);
    expect(tieneLimitePropio({ reservations_close_previous_day_at: "22:00" })).toBe(true);
  });

  it("escribe la fecha y hora en Guatemala con a. m./p. m.", () => {
    // 2026-11-20 05:00 UTC = 2026-11-19 23:00 en Guatemala (UTC-6), jueves.
    expect(fechaHoraCorta("2026-11-20T05:00:00Z")).toMatch(/^jue 19 nov, 11:00 p\. m\.$/);
    expect(textoDeReserva("2026-11-19T23:00:00Z", "2026-11-20T05:00:00Z")).toBe(
      "Se puede reservar desde el jue 19 nov, 5:00 p. m. · cierra el jue 19 nov, 11:00 p. m.",
    );
    expect(textoDeReserva(null, null)).toBe("Se puede reservar desde ya · no cierra antes de la clase");
  });
});
