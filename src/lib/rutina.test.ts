import { describe, expect, it } from "vitest";
import { enFrase, ETIQUETA_NEUTRA, etiquetaComun, etiquetaDe } from "./rutina";

describe("lenguaje de la rutina por disciplina", () => {
  it("usa la etiqueta del servicio y cae a WOD sin dato", () => {
    expect(etiquetaDe({ routine_label: "Rutina del día" })).toBe("Rutina del día");
    expect(etiquetaDe({ routine_label: "  " })).toBe("WOD");
    expect(etiquetaDe(null)).toBe("WOD");
  });
  it("en una frase la sigla se queda y lo demás va en minúscula", () => {
    expect(enFrase("WOD")).toBe("WOD");
    expect(enFrase("Rutina del día")).toBe("rutina del día");
  });
  it("con disciplinas mezcladas el nombre es neutro", () => {
    expect(etiquetaComun(["WOD", "WOD"])).toBe("WOD");
    expect(etiquetaComun(["WOD", "Rutina del día"])).toBe(ETIQUETA_NEUTRA);
    expect(etiquetaComun([])).toBe(ETIQUETA_NEUTRA);
  });
});
