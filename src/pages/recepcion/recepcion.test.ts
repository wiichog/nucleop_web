import { describe, expect, it } from "vitest";
import type { GymClass, TrainingSession } from "../../api/types";
import { instanteDe, sesionesPorDia } from "./AgendaPt";
import { clasesDelDia, cupoDe, diasDeLaSemana, lunesDe } from "./HorarioSemanal";

describe("horario de la semana", () => {
  it("la semana va de lunes a domingo, también si hoy es domingo", () => {
    const domingo = new Date(2026, 10, 29, 18); // dom 29-nov-2026
    const lunes = lunesDe(domingo);
    expect(lunes.getDay()).toBe(1);
    expect(lunes.getDate()).toBe(23);
    const dias = diasDeLaSemana(lunes);
    expect(dias).toHaveLength(7);
    expect(dias[6].getDate()).toBe(29);
    expect(lunesDe(domingo, 1).getDate()).toBe(30); // lunes 30-nov
    expect(lunesDe(new Date(2026, 10, 30, 6)).getDate()).toBe(30); // un lunes es su propio lunes
  });

  it("las clases de un día salen por hora (canceladas incluidas, se pintan tachadas)", () => {
    const c = (id: string, d: Date, extra: Partial<GymClass> = {}) =>
      ({ id, starts_at: d.toISOString(), status: "scheduled", ...extra }) as GymClass;
    const lista = [
      c("tarde", new Date(2026, 11, 1, 18)),
      c("manana", new Date(2026, 11, 1, 6)),
      c("cancelada", new Date(2026, 11, 1, 7), { status: "cancelled" }),
      c("otro", new Date(2026, 11, 2, 6)),
    ];
    expect(clasesDelDia(lista, "2026-12-01").map((x) => x.id)).toEqual(["manana", "cancelada", "tarde"]);
  });

  it("el cupo dice inscritos contra capacidad", () => {
    expect(cupoDe({ reserved_count: 8, capacity: 12 } as GymClass)).toBe("8/12 inscritos");
    expect(cupoDe({ reserved_count: 1, capacity: null } as unknown as GymClass)).toBe("1 inscrito");
  });
});

describe("agenda de personal trainer", () => {
  it("fecha + hora local se vuelven un instante; una hora mal escrita no", () => {
    const iso = instanteDe(new Date(2026, 11, 2), "07:30");
    expect(iso).not.toBeNull();
    const d = new Date(iso!);
    expect([d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2, 7, 30]);
    expect(instanteDe(new Date(2026, 11, 2), "")).toBeNull();
    expect(instanteDe(new Date(2026, 11, 2), "7 am")).toBeNull();
  });

  it("agrupa las sesiones por día y las ordena por hora", () => {
    const s = (id: string, d: Date) => ({ id, scheduled_at: d.toISOString() }) as TrainingSession;
    const grupos = sesionesPorDia([
      s("b", new Date(2026, 11, 2, 9)),
      s("a", new Date(2026, 11, 1, 18)),
      s("c", new Date(2026, 11, 2, 7)),
    ]);
    expect(grupos.map(([dia, l]) => [dia, l.map((x) => x.id)])).toEqual([
      ["2026-12-01", ["a"]],
      ["2026-12-02", ["c", "b"]],
    ]);
  });
});
