// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { bloquesParaEditar, lunesDe, porSemana, sumarDias } from "../api/rutinaPersonal";

/**
 * Rutinas personales: la lista de programas por estado, el detalle con sus
 * sesiones por semana y las utilidades de fechas que lo agrupan (sin correrse de
 * día por zona horaria, que es donde se equivoca un `new Date("2026-12-07")`).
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

const estado = vi.hoisted(() => ({ filtros: [] as unknown[] }));

const PROGRAMA = {
  id: "p-1",
  gym: "gym-1",
  gym_name: "Vertikal",
  athlete: "a-1",
  athlete_name: "Ana Personal",
  athlete_photo: null,
  trainer: "r-1",
  trainer_name: "Joshua Coach",
  nombre: "Fuerza 8 semanas",
  objetivo: "",
  notas: "",
  fecha_inicio: "2026-12-07",
  fecha_fin: null,
  estado: "activo",
  estado_display: "Activo",
  copiado_de: null,
  sesiones_total: 2,
  sesiones_completadas: 1,
  proxima_sesion: "2026-12-09",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

vi.mock("../api/rutinaPersonal", async (original) => {
  const real = await original<typeof import("../api/rutinaPersonal")>();
  const consulta = (data: unknown) => ({ data, isLoading: false, isError: false, refetch: vi.fn() });
  const mutacion = () => ({ mutate: vi.fn(), isPending: false, variables: undefined });
  return {
    ...real,
    useProgramasPersonales: (_g: string, f: unknown) => {
      estado.filtros.push(f);
      return consulta([PROGRAMA]);
    },
    useProgramaPersonal: (_g: string, id: string | null) =>
      consulta(
        id
          ? {
              ...PROGRAMA,
              sesiones: [
                { id: "s-1", fecha: "2026-12-07", orden: 0, titulo: "Día A", notas: "", completada: true,
                  completada_at: null, bloques: [{ id: "b-1", title: "Back squat", score_type: "load" }],
                  resultados: 1, comentarios_count: 1 },
                { id: "s-2", fecha: "2026-12-09", orden: 0, titulo: "", notas: "", completada: false,
                  completada_at: null, bloques: [], resultados: 0, comentarios_count: 0 },
              ],
            }
          : undefined,
      ),
    useSesionPersonal: () => consulta(undefined),
    useAtletasCandidatos: () => consulta([]),
    useTrainersPersonal: () => consulta([]),
    useCrearPrograma: mutacion,
    useEditarPrograma: mutacion,
    useBorrarPrograma: mutacion,
    useDuplicarPrograma: mutacion,
    useCopiarSemana: mutacion,
    useGuardarSesion: mutacion,
    useDuplicarSesion: mutacion,
    useBorrarSesion: mutacion,
    useAnotarResultado: mutacion,
    useCompletarSesion: mutacion,
    useComentarSesion: mutacion,
  };
});

vi.mock("../lib/auth", () => ({
  useAuth: () => ({ primaryGymId: "gym-1", roles: [{ role: "gym_admin", gym_id: "gym-1" }], isSuperuser: false }),
}));

async function pintar() {
  const { RutinasPersonalesPage } = await import("./RutinasPersonalesPage");
  return render(
    <MantineProvider>
      <MemoryRouter>
        <RutinasPersonalesPage />
      </MemoryRouter>
    </MantineProvider>,
  );
}

describe("RutinasPersonalesPage", () => {
  it("lista los programas activos por defecto y abre el detalle con sus sesiones por semana", async () => {
    await pintar();
    expect(estado.filtros[0]).toEqual({ athlete: undefined, estado: "activo" });
    expect(screen.getByText("Ana Personal")).toBeTruthy();
    expect(screen.getByText(/1\/\s*2 sesiones hechas/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Programa Fuerza 8 semanas de Ana Personal/ }));
    expect(await screen.findByText(/Semana del/)).toBeTruthy();
    expect(screen.getByText("Hecha")).toBeTruthy();
    expect(screen.getByText("Copiar a la semana siguiente")).toBeTruthy();
    expect(screen.getByText("Usar como plantilla")).toBeTruthy();
  });
});

describe("utilidades de fechas", () => {
  it("lunesDe no se corre de día", () => {
    expect(lunesDe("2026-12-09")).toBe("2026-12-07"); // miércoles → lunes
    expect(lunesDe("2026-12-07")).toBe("2026-12-07");
    expect(lunesDe("2026-12-13")).toBe("2026-12-07"); // domingo
  });

  it("sumarDias cruza meses", () => {
    expect(sumarDias("2026-12-28", 7)).toBe("2027-01-04");
  });

  it("porSemana agrupa y ordena", () => {
    const g = porSemana([{ fecha: "2026-12-15" }, { fecha: "2026-12-07" }, { fecha: "2026-12-09" }]);
    expect(g.map((s) => s.lunes)).toEqual(["2026-12-07", "2026-12-14"]);
    expect(g[0].sesiones.map((s) => s.fecha)).toEqual(["2026-12-07", "2026-12-09"]);
  });

  it("bloquesParaEditar ordena y quita lo calculado", () => {
    const b = bloquesParaEditar([
      { id: "2", order: 1, title: "B", kind_display: "x", resultado: null, results_count: 0 } as never,
      { id: "1", order: 0, title: "A", kind_display: "x", resultado: null, results_count: 1, description: null } as never,
    ]);
    expect(b.map((x) => x.title)).toEqual(["A", "B"]);
    expect(b[0]).not.toHaveProperty("resultado");
    expect(b[0].description).toBe("");
    expect(b[0].results_count).toBe(1);
  });
});
