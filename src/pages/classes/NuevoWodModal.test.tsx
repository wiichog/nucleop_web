// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Bug de Vertikal (30-nov-2026), desde Safari del iPhone: «al entrar ahí no
 * funciona ningún botón; le doy clic a crear WOD o crear rutina y no se mueve
 * nada». El calendario de la Fecha (`DateInput`) sólo se cerraba al perder el
 * foco su campo, y en iOS tocar un botón no le quita el foco a nadie: quedaba
 * abierto, por encima del modal, tragándose los toques. Estos tests tocan como
 * el iPhone (sin mover el foco) y exigen que el calendario se cierre y que los
 * botones respondan. También fijan el lenguaje por disciplina (Pilates) y que el
 * formulario no se frene en silencio por la validación nativa del navegador.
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

const crear = vi.fn();
vi.mock("../../api/hooks", () => ({
  useCreateWod: () => ({ mutateAsync: crear, isPending: false }),
  useWods: () => ({ data: [], isLoading: false }),
  useWodPartsFromText: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { NuevoWodModal, type OpcionPrograma } from "./NuevoWodModal";

const OPCIONES: OpcionPrograma[] = [
  { value: "cf", label: "CrossFit", rutina: "WOD" },
  { value: "pil", label: "Pilates", rutina: "Rutina del día" },
];
const SCORES = [
  { value: "none" as const, label: "Sin score" },
  { value: "for_time" as const, label: "Por tiempo" },
];

const esperar = (ms = 30) => act(async () => new Promise((r) => setTimeout(r, ms)));

/** El calendario de la fecha (no los menús de los Select, que viven montados y ocultos). */
const calendario = () => document.querySelector(".mantine-Popover-dropdown:not(.mantine-Select-dropdown)");

/** Un toque de iPhone: mousedown/mouseup/click sin mover el foco al botón. */
const tocar = (el: Element) => {
  fireEvent.mouseDown(el);
  fireEvent.mouseUp(el);
  fireEvent.click(el);
};

function abrir(programa = "cf") {
  return render(
    <MantineProvider>
      <NuevoWodModal
        gymId="g1"
        fecha="2026-11-30"
        programa={programa}
        opcionesPrograma={OPCIONES}
        scoreTypes={SCORES}
        onClose={() => {}}
        onCreado={() => {}}
        onEditar={() => {}}
      />
    </MantineProvider>,
  );
}

beforeEach(() => {
  crear.mockReset();
  crear.mockResolvedValue({});
});
afterEach(cleanup);

describe("NuevoWodModal", () => {
  it("el calendario de la fecha se cierra al tocar otro botón y el botón responde", async () => {
    abrir();
    await esperar();
    tocar(screen.getByRole("button", { name: "Fecha" }));
    await esperar();
    expect(calendario()).not.toBeNull();

    tocar(screen.getByRole("button", { name: "Agregar bloque" }));
    await esperar(300);
    expect(calendario()).toBeNull();
    // El bloque nuevo apareció: el toque llegó al botón.
    expect(screen.getByText("Bloque 1")).toBeTruthy();
  });

  it("publica con los bloques armados aunque un campo nativo esté marcado como obligatorio", async () => {
    abrir();
    await esperar();
    tocar(screen.getByRole("button", { name: "Agregar bloque" }));
    await esperar();
    fireEvent.change(screen.getByPlaceholderText("Fuerza A (Back squat)"), { target: { value: "Metcon" } });
    tocar(screen.getByRole("button", { name: "Publicar WOD" }));
    await esperar();
    expect(crear).toHaveBeenCalledTimes(1);
    expect(crear.mock.calls[0][0]).toMatchObject({ service_type: "cf", date: "2026-11-30", published: true });
    expect(crear.mock.calls[0][0].parts).toHaveLength(1);
  });

  it("sin título en un bloque avisa en vez de quedarse quieto", async () => {
    const aviso = vi.spyOn(notifications, "show");
    abrir();
    await esperar();
    tocar(screen.getByRole("button", { name: "Agregar bloque" }));
    await esperar();
    tocar(screen.getByRole("button", { name: "Publicar WOD" }));
    await esperar();
    expect(crear).not.toHaveBeenCalled();
    expect(aviso).toHaveBeenCalledWith(expect.objectContaining({ message: "El bloque 1 necesita un título." }));
    aviso.mockRestore();
  });

  it("en Pilates habla de «rutina del día», no de WOD, y dice dónde activar una disciplina", async () => {
    abrir("pil");
    await esperar();
    expect(screen.getByText(/^Rutina del día · /)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Publicar rutina del día" })).toBeTruthy();
    expect(screen.getByText(/Actívale «Publica rutina del día» en Servicios/)).toBeTruthy();
  });
});
