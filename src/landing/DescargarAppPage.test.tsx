// @vitest-environment jsdom
/**
 * `/descargar` es a donde mandan los correos al atleta y al coach para bajar el app.
 * Lo que no se puede romper: las dos tiendas siempre visibles (por si la detección
 * falla), la del teléfono detectado primero, y el iPad que se presenta como Mac
 * contado como iPhone.
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_STORE_URL, DescargarAppPage, detectarPlataforma } from "./DescargarAppPage";

const UA = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectarPlataforma", () => {
  it("reconoce iPhone y Android", () => {
    expect(detectarPlataforma(UA.iphone)).toBe("ios");
    expect(detectarPlataforma(UA.android)).toBe("android");
  });

  it("cuenta como iPhone al iPad que se presenta como Mac (pantalla táctil)", () => {
    expect(detectarPlataforma(UA.mac, 5)).toBe("ios");
    expect(detectarPlataforma(UA.mac, 0)).toBe("otro");
  });

  it("deja en «otro» a la computadora", () => {
    expect(detectarPlataforma(UA.windows)).toBe("otro");
  });
});

function pintarCon(userAgent: string) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  render(
    <MemoryRouter>
      <DescargarAppPage />
    </MemoryRouter>,
  );
  return screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
}

describe("DescargarAppPage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("en Android pone Android primero y sigue mostrando la App Store", () => {
    expect(pintarCon(UA.android).slice(0, 2)).toEqual(["Android", "iPhone"]);
    expect(screen.getByText("Tu teléfono").closest("section")?.textContent).toContain("Android");
    expect(screen.getByRole("link", { name: /App Store/ }).getAttribute("href")).toBe(
      APP_STORE_URL,
    );
    expect(screen.getByRole("link", { name: /Android/ }).getAttribute("href")).toBe(
      "/probar-android",
    );
  });

  it("en iPhone pone iPhone primero", () => {
    expect(pintarCon(UA.iphone).slice(0, 2)).toEqual(["iPhone", "Android"]);
    expect(screen.getByText("Tu teléfono").closest("section")?.textContent).toContain("iPhone");
  });

  it("en computadora muestra las dos sin marcar ninguna", () => {
    expect(pintarCon(UA.windows).slice(0, 2)).toEqual(["iPhone", "Android"]);
    expect(screen.queryByText("Tu teléfono")).toBeNull();
  });
});
