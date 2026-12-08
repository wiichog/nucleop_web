import { describe, expect, it } from "vitest";
import { etiquetaServicio, paraElegir } from "./programas";

// Vertikal, 8-dic-2026: Hybrid y Functional son parte de CrossFit, no programas.
const crossfit = { id: "cf", name: "CrossFit", parent: null, parent_name: null };
const hybrid = { id: "hy", name: "Hybrid", parent: "cf", parent_name: "CrossFit" };
const pilates = { id: "pi", name: "Pilates" };

describe("programas para elegir", () => {
  it("solo ofrece programas", () => {
    expect(paraElegir([crossfit, hybrid, pilates]).map((s) => s.id)).toEqual(["cf", "pi"]);
  });

  it("un subprograma ya elegido no se esconde (si no, nadie podría quitarlo)", () => {
    expect(paraElegir([crossfit, hybrid, pilates], ["hy"]).map((s) => s.id)).toEqual(["cf", "hy", "pi"]);
  });

  it("la etiqueta del subprograma dice de qué programa es parte", () => {
    expect(etiquetaServicio(hybrid)).toBe("Hybrid (parte de CrossFit)");
    expect(etiquetaServicio(crossfit)).toBe("CrossFit");
  });
});
