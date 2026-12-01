// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Coach, CoachSummary } from "../api/types";

/**
 * Resumen del coach (Vertikal, punto 6 y pregunta 19): la vista solo pinta lo que
 * calcula el backend. Se prueba que estén las cifras que pidió el dueño
 * (liquidado y pendiente), la respuesta a «¿cómo se confirma que la clase se dio?»,
 * el porqué de las clases que no cuentan, y el CSV de la pestaña visible.
 */

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

const estado = vi.hoisted(() => ({
  data: undefined as unknown,
  llamadas: [] as unknown[][],
  csv: vi.fn(),
}));

vi.mock("../api/hooks", () => ({
  useCoachSummary: (...args: unknown[]) => {
    estado.llamadas.push(args);
    return { data: estado.data, isError: false, refetch: vi.fn() };
  },
}));
vi.mock("../lib/csv", () => ({ downloadCsv: estado.csv }));

import { CoachResumenSheet, csvDe, dia, mes, rangoDePreset } from "./CoachResumen";

const coach = {
  id: "sr-1",
  staff_role: "sr-1",
  name: "Coco Coach",
  email: "coco@ejemplo.com",
  pay_type: "per_class",
  per_class_rate: "75.00",
} as Coach;

const cubeta = (inicio: string, fin: string, extra = {}) => ({
  inicio,
  fin,
  parcial: false,
  programadas: 5,
  dadas: 3,
  canceladas: 2,
  sin_asistencia: 1,
  por_dar: 0,
  monto_clases: "225.00",
  comision_pt: "0.00",
  sesiones_pt: 0,
  devengado: "225.00",
  ...extra,
});

const resumen = {
  coach: {
    staff_role: "sr-1",
    name: "Coco Coach",
    email: "coco@ejemplo.com",
    is_active: true,
    pay_type: "per_class",
    per_class_rate: "75.00",
    fixed_amount: "0.00",
  },
  desde: "2026-06-01",
  hasta: "2026-11-30",
  totales: { programadas: 5, dadas: 3, canceladas: 2, sin_asistencia: 1, por_dar: 0, dadas_sin_pago: 0 },
  dinero: {
    devengado: "225.00",
    liquidado: "150.00",
    pendiente: "75.00",
    en_liquidacion: "0.00",
    registrado_sin_liquidacion: "0.00",
    por_registrar: "75.00",
    comision_pt_liquidada: "0.00",
    comision_pt_pendiente: "0.00",
    pendiente_total: "75.00",
  },
  semanas: [cubeta("2026-11-23", "2026-11-29")],
  meses: [cubeta("2026-11-01", "2026-11-30")],
  personal_training: {
    programadas: 0,
    completadas: 0,
    canceladas: 0,
    no_show: 0,
    pendientes_de_pago: 0,
    sesiones: [],
  },
  liquidaciones: [],
  clases: [
    {
      id: "c-1",
      starts_at: "2026-11-24T13:00:00Z",
      class_type: "CrossFit",
      estado: "dada",
      asistencias: 8,
      cuenta_para_pago: true,
      motivo: "Se dio con 8 con asistencia.",
      monto: "75.00",
      estado_pago: "por_registrar",
    },
    {
      id: "c-2",
      starts_at: "2026-11-25T13:00:00Z",
      class_type: "CrossFit",
      estado: "sin_asistencia",
      asistencias: 0,
      cuenta_para_pago: false,
      motivo: "Nadie quedó con asistencia (sin check-in) y ya cerró la lista: no se dio.",
      monto: null,
      estado_pago: null,
    },
  ],
  ayuda_confirmacion: "Una clase cuenta como dada cuando al menos un atleta quedó con asistencia.",
} as unknown as CoachSummary;

const pinta = () =>
  render(
    <MantineProvider>
      <CoachResumenSheet gymId="gym-1" coach={coach} onClose={() => {}} />
    </MantineProvider>,
  );

afterEach(() => {
  estado.data = undefined;
  estado.llamadas = [];
  estado.csv.mockReset();
});

describe("CoachResumenSheet", () => {
  it("muestra liquidado, pendiente y cómo se confirma que la clase se dio", async () => {
    estado.data = resumen;
    pinta();
    expect(await screen.findByText("Liquidado")).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();
    expect(screen.getByText("¿Cómo se confirma que una clase se dio?")).toBeTruthy();
    expect(screen.getByText(resumen.ayuda_confirmacion)).toBeTruthy();
    // Pide el resumen del coach abierto con el rango de 6 meses por defecto.
    const [gym, staff, rango] = estado.llamadas[estado.llamadas.length - 1];
    expect([gym, staff]).toEqual(["gym-1", "sr-1"]);
    expect(rango).toEqual(rangoDePreset("6m"));
  });

  it("en «Clases» dice por qué una clase no cuenta y filtra las que no cuentan", async () => {
    estado.data = resumen;
    pinta();
    fireEvent.click(await screen.findByRole("tab", { name: "Clases" }));
    expect(screen.getByText(/sin check-in/)).toBeTruthy();
    fireEvent.click(screen.getByText("No cuentan"));
    expect(screen.queryByText("Se dio con 8 con asistencia.")).toBeNull();
    expect(screen.getByText(/sin check-in/)).toBeTruthy();
  });

  it("«Exportar CSV» baja la pestaña que se está viendo", async () => {
    estado.data = resumen;
    pinta();
    fireEvent.click(await screen.findByRole("button", { name: "Exportar CSV" }));
    expect(estado.csv).toHaveBeenCalledTimes(1);
    const [nombre, headers] = estado.csv.mock.calls[0];
    expect(nombre).toBe("resumen-coco-coach-semanas-2026-06-01-a-2026-11-30.csv");
    expect(headers[0]).toBe("Semana (desde)");
  });

  it("sin datos todavía muestra que está calculando", () => {
    pinta();
    expect(screen.getByText("Calculando…")).toBeTruthy();
  });
});

describe("utilidades", () => {
  it("los atajos de periodo dan fechas locales", () => {
    const jueves = new Date(2026, 10, 12); // jueves 12-nov-2026
    expect(rangoDePreset("6m", jueves)).toEqual({ desde: "2026-06-01", hasta: "2026-11-12" });
    expect(rangoDePreset("3m", jueves)).toEqual({ desde: "2026-09-01", hasta: "2026-11-12" });
    expect(rangoDePreset("anio", jueves)).toEqual({ desde: "2026-01-01", hasta: "2026-11-12" });
    // 8 semanas: desde el lunes de hace 7 semanas (la actual cuenta).
    expect(rangoDePreset("8s", jueves)).toEqual({ desde: "2026-09-21", hasta: "2026-11-12" });
  });

  it("formatea días y meses sin correrse por la zona horaria", () => {
    expect(dia("2026-11-01")).toBe(new Date(2026, 10, 1).toLocaleDateString("es-GT"));
    expect(mes("2026-11-01")).toBe("nov 2026");
  });

  it("el CSV de clases lleva el motivo y si cuenta", () => {
    const { headers, rows } = csvDe("clases", resumen);
    expect(headers).toContain("Motivo");
    expect(rows[1][4]).toBe("No");
    expect(String(rows[1][7])).toMatch(/sin check-in/);
  });

  it("el CSV de clases baja solo las del filtro que se ve", () => {
    const noCuentan = resumen.clases.filter((c) => !c.cuenta_para_pago);
    const { rows } = csvDe("clases", resumen, noCuentan);
    expect(rows).toHaveLength(noCuentan.length);
    expect(rows.every((r) => r[4] === "No")).toBe(true);
  });
});
