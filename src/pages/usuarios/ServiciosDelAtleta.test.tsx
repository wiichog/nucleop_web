// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";
import type { MembershipDetail } from "../../api/types";

vi.setConfig({ testTimeout: 30000 });

/**
 * «Servicios que puede reservar» en la ficha (punto 2 de Vertikal). El backend
 * decide y filtra; aquí se prueba qué se muestra, quién puede cambiarlo y qué se
 * manda: lo mismo que el plan viaja como `[]` («los del plan»).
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

const enviados = vi.hoisted(() => [] as unknown[]);

vi.mock("../../api/hooks", () => ({
  useServiceTypes: () => ({
    isLoading: false,
    isError: false,
    data: [
      { id: "cf", name: "CrossFit", status: "active" },
      { id: "hy", name: "Hybrid", status: "active" },
      { id: "pi", name: "Pilates", status: "active" },
      { id: "bo", name: "Borrador", status: "draft" },
    ],
  }),
  useSetMembershipServices: () => ({
    isPending: false,
    mutateAsync: async (vars: unknown) => {
      enviados.push(vars);
      return { services_source: "custom", allowed_services: [{ id: "pi", name: "Pilates" }] };
    },
  }),
}));

import { esLoDelPlan, ServiciosDelAtleta } from "./ServiciosDelAtleta";

function detalle(over: Partial<MembershipDetail> = {}): MembershipDetail {
  return {
    id: "m-1",
    athlete_name: "Ana López",
    plan_services: [
      { id: "cf", name: "CrossFit" },
      { id: "hy", name: "Hybrid" },
    ],
    allowed_services: [],
    services_source: "plan",
    bookable_services: [
      { id: "cf", name: "CrossFit" },
      { id: "hy", name: "Hybrid" },
    ],
    ...over,
  } as unknown as MembershipDetail;
}

const pintar = (d: MembershipDetail, esAdmin: boolean) =>
  render(
    <MantineProvider>
      <ServiciosDelAtleta gymId="gym-1" detalle={d} esAdmin={esAdmin} zIndex={400} />
    </MantineProvider>,
  );

describe("Servicios que puede reservar", () => {
  it("muestra los del plan y solo el admin los cambia", () => {
    const { unmount } = pintar(detalle(), false);
    expect(screen.getByText("CrossFit")).toBeTruthy();
    expect(screen.getByText("Hybrid")).toBeTruthy();
    expect(screen.queryByText("Pilates")).toBeNull();
    expect(screen.queryByRole("button", { name: "Elegir servicios" })).toBeNull();
    unmount();
    pintar(detalle(), true);
    expect(screen.getByRole("button", { name: "Elegir servicios" })).toBeTruthy();
  });

  it("un plan sin servicios dice que ve todos", () => {
    pintar(detalle({ services_source: "all", plan_services: [], bookable_services: [] }), false);
    expect(screen.getByText("Todos los servicios")).toBeTruthy();
  });

  it("elegir a mano manda la lista; los borradores no se ofrecen", async () => {
    pintar(detalle(), true);
    fireEvent.click(screen.getByRole("button", { name: "Elegir servicios" }));
    expect(screen.queryByLabelText("Borrador")).toBeNull();
    fireEvent.click(await screen.findByLabelText("CrossFit (incluido en su plan)"));
    fireEvent.click(screen.getByLabelText("Hybrid (incluido en su plan)"));
    fireEvent.click(screen.getByLabelText("Pilates"));
    fireEvent.click(screen.getByRole("button", { name: "Guardar servicios" }));
    await vi.waitFor(() => expect(enviados.length).toBe(1));
    expect(enviados[0]).toEqual({ membershipId: "m-1", serviceTypeIds: ["pi"] });
  });

  it("lo mismo que el plan viaja como «los del plan»", () => {
    expect(esLoDelPlan(["hy", "cf"], ["cf", "hy"])).toBe(true);
    expect(esLoDelPlan(["cf"], ["cf", "hy"])).toBe(false);
    expect(esLoDelPlan([], [])).toBe(false);
  });
});
