// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GymStatement, Membership, Payment, Payout, Plan } from "../api/types";
import { fmtQ } from "../lib/money";
import {
  CeldaFactura,
  coincidePago,
  CatalogoDePlanes,
  ENCABEZADOS_CSV_PAGOS,
  EstadoDeCuenta,
  EstadoDePago,
  FacturaCorta,
  filaCsvDePago,
  opcionesDePlanes,
  PorCobrar,
} from "./PaymentsPage";

/** Lo que contesta `useGymStatement` en las pruebas del estado de cuenta. */
const cuenta = vi.hoisted(() => ({ data: null as GymStatement | null }));
/** El padrón que contesta `useMemberships` y lo que recibe el pago manual. */
const padron = vi.hoisted(() => ({
  data: [] as Membership[],
  registrados: [] as Record<string, unknown>[],
  falla: false,
  planes: [] as Plan[],
}));

// Se reemplazan el estado de cuenta, el padrón y el pago manual; el resto del
// módulo queda real.
vi.mock("../api/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/hooks")>()),
  useGymStatement: () => ({
    data: cuenta.data,
    error: null,
    isError: false,
    isLoading: false,
    refetch: () => {},
  }),
  useMemberships: () => ({
    data: padron.data,
    error: null,
    isError: false,
    isLoading: false,
    refetch: () => {},
  }),
  usePlans: () => ({
    data: padron.planes,
    error: null,
    isError: false,
    isLoading: false,
    refetch: () => {},
  }),
  useRegisterManualPayment: () => ({
    isPending: false,
    mutateAsync: async (body: Record<string, unknown>) => {
      padron.registrados.push(body);
      if (padron.falla) throw new Error("rechazado");
      return {};
    },
  }),
}));

const avisos = vi.hoisted(() => ({ show: [] as { color?: string; message?: string }[] }));
vi.mock("@mantine/notifications", () => ({
  notifications: { show: (n: { color?: string; message?: string }) => avisos.show.push(n) },
}));

/**
 * La celda de factura del historial de pagos. Se prueba lo único cuyo fallo es
 * caro de verdad: que los datos con los que se concilia ante la SAT (serie,
 * número y referencia) estén A LA VISTA con su documento, y que una factura
 * fallida se pueda reintentar desde el panel — antes eso solo existía en el
 * Django admin, que el staff del gimnasio no tiene.
 *
 * Se prueba la celda suelta y no la página: `mantine-datatable` no pinta las
 * celdas bajo jsdom (renderiza `<tr>` vacíos), así que a través de la tabla no
 * se puede afirmar nada.
 */

// jsdom no implementa matchMedia y MantineProvider lo usa para el color scheme.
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
// El Select del periodo monta un ScrollArea que observa su tamaño; jsdom no trae
// ResizeObserver.
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}
// El Select del plan lleva la opción elegida a la vista con `scrollIntoView` (en un
// timeout): jsdom no lo trae y el error suelto hacía salir a vitest con código 1.
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};

// Abrir una ventana de Mantine bajo jsdom es lento; con la máquina cargada
// (varias suites a la vez) estas pruebas rozaban el límite de 5 s.
vi.setConfig({ testTimeout: 20_000 });

/**
 * El botón de una ventana por su texto. `getByRole` recorre el árbol de
 * accesibilidad entero y, con la máquina cargada, estas pruebas pasaban de los
 * 5 s; el texto exacto basta para saber de qué botón se trata.
 */
function boton(ventana: HTMLElement, texto: string): HTMLButtonElement {
  // El título de la ventana puede decir lo mismo que su botón («Registrar pago»).
  const el = within(ventana)
    .getAllByText(texto)
    .map((t) => t.closest("button"))
    .find(Boolean);
  if (!el) throw new Error(`No hay botón «${texto}»`);
  return el as HTMLButtonElement;
}

function pago(over: Partial<Payment> = {}): Payment {
  return {
    id: "p1",
    athlete: "at-1",
    athlete_name: "Ana López",
    gym: "gym-1",
    concept: "membership",
    amount: "350.00",
    method: "card",
    status: "succeeded",
    gateway: "pagalo",
    fel_status: "issued",
    fel_reference: "SAT-REF-9911",
    fel_document_url: "https://facturas.example/p1.pdf",
    fel_serie: "A",
    fel_number: "1234",
    fel_message: "",
    can_retry_fel: false,
    created_at: "2026-08-01T15:00:00Z",
    ...over,
  } as Payment;
}

function pintar(payment: Payment, onRetry = vi.fn()) {
  render(
    <MantineProvider>
      <CeldaFactura payment={payment} onRetry={onRetry} retrying={false} />
    </MantineProvider>,
  );
  return onRetry;
}

describe("PaymentsPage · celda de factura (FEL)", () => {
  it("una emitida muestra serie-número enlazado al documento y su referencia", () => {
    pintar(pago());

    const enlace = screen.getByRole("link", { name: /A-1234/ });
    expect(enlace.getAttribute("href")).toBe("https://facturas.example/p1.pdf");
    expect(screen.getByText(/SAT-REF-9911/)).toBeTruthy();
    // Sin nada que reintentar, el botón no aparece.
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("una fallida dice POR QUÉ falló y ofrece reintentar la emisión", () => {
    const onRetry = pintar(
      pago({
        fel_status: "failed",
        fel_serie: "",
        fel_number: "",
        fel_reference: "",
        fel_document_url: "",
        fel_message: "NIT del receptor inválido",
        can_retry_fel: true,
      }),
    );

    expect(screen.getByText("NIT del receptor inválido")).toBeTruthy();
    // El estado sigue legible cuando todavía no hay folio.
    expect(screen.getByText("Fallida")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Reintentar factura/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("una emitida sin documento ofrece recuperarlo, no volver a certificar", () => {
    pintar(pago({ fel_document_url: "", can_retry_fel: true }));

    expect(screen.getByRole("button", { name: /Recuperar documento/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Reintentar factura/ })).toBeNull();
    // El folio sigue legible aunque no haya enlace al PDF.
    expect(screen.getByText("A-1234")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("una pendiente se EMITE (nunca llegó a la SAT), no se 'reintenta'", () => {
    pintar(
      pago({
        fel_status: "pending",
        fel_serie: "",
        fel_number: "",
        fel_reference: "",
        fel_document_url: "",
        can_retry_fel: true,
      }),
    );

    expect(screen.getByRole("button", { name: /Emitir factura/ })).toBeTruthy();
    expect(screen.getByText("Pendiente")).toBeTruthy();
  });
});

/**
 * Contracargo vs. reembolso. Los dos llegan como un `Payment` NEGATIVO en estado
 * `refunded`, así que sin `is_chargeback` el panel le decía "Reembolsado" al gym
 * sobre plata que él nunca devolvió: se la quitó el banco del atleta. Para el
 * gimnasio no son lo mismo — uno lo decidió él y el otro se lo impusieron y
 * todavía puede pelearlo con evidencia dentro de una ventana.
 */
describe("PaymentsPage · un contracargo no se pinta como reembolso", () => {
  it("la fila de una disputa dice Contracargo, nunca Reembolsado", () => {
    render(
      <MantineProvider>
        <EstadoDePago payment={pago({ status: "refunded", is_chargeback: true })} />
      </MantineProvider>,
    );

    expect(screen.getByText("Contracargo")).toBeTruthy();
    expect(screen.queryByText("Reembolsado")).toBeNull();
  });

  it("un reembolso de verdad (el gym lo decidió) sigue diciendo Reembolsado", () => {
    render(
      <MantineProvider>
        <EstadoDePago payment={pago({ status: "refunded", is_chargeback: false })} />
      </MantineProvider>,
    );

    expect(screen.getByText("Reembolsado")).toBeTruthy();
    expect(screen.queryByText("Contracargo")).toBeNull();
  });

  it("un cobro normal no se confunde con ninguno de los dos", () => {
    render(
      <MantineProvider>
        <EstadoDePago payment={pago()} />
      </MantineProvider>,
    );

    expect(screen.getByText("Exitoso")).toBeTruthy();
    expect(screen.queryByText("Contracargo")).toBeNull();
  });
});

/**
 * El estado de cuenta pintaba el Badge del depósito (un <div> de Mantine) dentro
 * de un <Text>, que es un <p>: HTML inválido y, en el navegador, «validateDOMNesting:
 * <div> cannot appear as a descendant of <p>» en cada visita a Membresías.
 *
 * React avisa UNA sola vez por par de etiquetas y por módulo, así que el aviso de
 * consola solo lo daría el primer caso; la consulta al DOM cubre los tres.
 */
describe("PaymentsPage · el estado de cuenta no anida bloques dentro de un <p>", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function deposito(over: Partial<Payout> = {}): Payout {
    return {
      id: "po-1",
      gym: "gym-1",
      gym_name: "Box Zona 10",
      period: "2026-08",
      period_start: "2026-08-01",
      period_end: "2026-08-31",
      amount: "1000.00",
      gross_charged: "1050.00",
      platform_surcharge: "50.00",
      refunds_total: "0.00",
      payments_count: 3,
      refunds_count: 0,
      status: "pending",
      reference: "",
      notes: "",
      executed_at: null,
      created_at: "2026-09-01T12:00:00Z",
      ...over,
    };
  }

  function estadoDeCuenta(payout: Payout | null): GymStatement {
    return {
      gym_id: "gym-1",
      gym_name: "Box Zona 10",
      period: "2026-08",
      period_start: "2026-08-01",
      period_end: "2026-08-31",
      currency: "GTQ",
      gross_charged: "1050.00",
      gym_revenue: "1000.00",
      platform_surcharge: "50.00",
      refunds_total: "0.00",
      refunds_surcharge: "0.00",
      chargebacks_total: "0.00",
      chargebacks_surcharge: "0.00",
      chargebacks_count: 0,
      net_to_deposit: "1000.00",
      platform_earned: "50.00",
      payments_count: 3,
      refunds_count: 0,
      payout,
    };
  }

  it.each([
    { caso: "sin depósito aún", payout: null, insignia: "Sin depósito aún" },
    { caso: "con el depósito generado", payout: deposito(), insignia: "Depósito generado" },
    {
      caso: "ya depositado",
      payout: deposito({
        status: "executed",
        executed_at: "2026-09-05T15:00:00Z",
        reference: "TRX-77",
      }),
      insignia: "Depositado",
    },
  ])("$caso: ni aviso de validateDOMNesting ni un <div> dentro de un <p>", ({ payout, insignia }) => {
    const errores = vi.spyOn(console, "error");
    cuenta.data = estadoDeCuenta(payout);

    const { container } = render(
      <MantineProvider>
        <EstadoDeCuenta gymId="gym-1" />
      </MantineProvider>,
    );

    // Se pintó la rama del depósito que toca, no el «Calculando…».
    expect(screen.getAllByText(insignia).length).toBeGreaterThan(0);
    const avisosDeAnidado = errores.mock.calls
      .map((args) => args.map(String).join(" "))
      .filter((texto) => texto.includes("validateDOMNesting"));
    expect(avisosDeAnidado).toEqual([]);
    expect(container.querySelector("p div")).toBeNull();
  });
});

/**
 * El CSV del historial. Un contracargo llega como `refunded`, y con la etiqueta
 * cruda la columna «estado» decía «Reembolsado»: para la contabilidad del gym es
 * lo contrario de lo que pasó.
 */
describe("PaymentsPage · el CSV etiqueta bien los contracargos", () => {
  const col = (nombre: string) => ENCABEZADOS_CSV_PAGOS.indexOf(nombre);

  it("un contracargo sale como Contracargo en estado y en tipo", () => {
    const fila = filaCsvDePago(pago({ status: "refunded", is_chargeback: true }));
    expect(fila[col("estado")]).toBe("Contracargo");
    expect(fila[col("tipo")]).toBe("Contracargo");
  });

  it("un reembolso de verdad sigue saliendo Reembolsado", () => {
    const fila = filaCsvDePago(
      pago({ status: "refunded", is_chargeback: false, refund_of: "p0" } as Partial<Payment>),
    );
    expect(fila[col("estado")]).toBe("Reembolsado");
    expect(fila[col("tipo")]).toBe("Reembolso");
  });

  it("cada fila trae una celda por encabezado", () => {
    expect(filaCsvDePago(pago())).toHaveLength(ENCABEZADOS_CSV_PAGOS.length);
  });
});

/** La factura en la fila de la tabla: lo que falta hacer se ve en amarillo/rojo. */
describe("PaymentsPage · la factura en la tabla", () => {
  const pintarCorta = (p: Payment) =>
    render(
      <MantineProvider>
        <FacturaCorta payment={p} />
      </MantineProvider>,
    );

  it("una emitida con documento muestra su folio", () => {
    pintarCorta(pago());
    expect(screen.getByText("A-1234")).toBeTruthy();
  });

  it("una emitida que perdió el documento dice «Sin documento», no el folio", () => {
    pintarCorta(pago({ fel_document_url: "", can_retry_fel: true }));
    expect(screen.getByText("Sin documento")).toBeTruthy();
    expect(screen.queryByText("A-1234")).toBeNull();
  });

  it("una fallida lo dice", () => {
    pintarCorta(pago({ fel_status: "failed", fel_serie: "", fel_number: "", can_retry_fel: true }));
    expect(screen.getByText("Fallida")).toBeTruthy();
  });
});

/** El buscador del historial ahora también encuentra por atleta. */
describe("PaymentsPage · buscador del historial", () => {
  it("encuentra por nombre del atleta, concepto, método y contracargo", () => {
    expect(coincidePago(pago(), "ana")).toBe(true);
    expect(coincidePago(pago(), "membres")).toBe(true);
    expect(coincidePago(pago(), "tarjeta")).toBe(true);
    expect(coincidePago(pago({ status: "refunded", is_chargeback: true }), "contracargo")).toBe(true);
    expect(coincidePago(pago(), "pedro")).toBe(false);
  });
});

/**
 * «Por cobrar»: quién debe, el más atrasado primero, y tocarlo abre «Registrar
 * pago» con el atleta y su cuota puestos. El pago viaja igual que antes.
 */
describe("PaymentsPage · por cobrar", () => {
  function membresia(over: Partial<Membership>): Membership {
    return {
      id: "m1",
      athlete_name: "Ana López",
      status: "active",
      payment_status: "overdue",
      plan_name: "Mensual",
      renewal_date: "2026-10-01",
      effective_fee: "350.00",
      ...over,
    } as Membership;
  }

  function pintarPorCobrar() {
    return render(
      <MantineProvider>
        <PorCobrar gymId="gym-1" />
      </MantineProvider>,
    );
  }

  afterEach(() => {
    padron.data = [];
    padron.registrados = [];
    padron.falla = false;
    padron.planes = [];
    avisos.show = [];
  });

  it("lista solo a los morosos, el más atrasado primero, con su total", () => {
    padron.data = [
      membresia({ id: "m1", athlete_name: "Ana López", renewal_date: "2026-10-01" }),
      membresia({ id: "m2", athlete_name: "Beto Paz", renewal_date: "2026-09-15", effective_fee: "200.00" }),
      membresia({ id: "m3", athlete_name: "Carla al día", payment_status: "up_to_date" }),
    ];
    pintarPorCobrar();

    const filas = screen.getAllByLabelText(/^Registrar pago de /);
    expect(filas.map((f) => f.getAttribute("aria-label"))).toEqual([
      "Registrar pago de Beto Paz",
      "Registrar pago de Ana López",
    ]);
    expect(screen.queryByText(/Carla/)).toBeNull();
    expect(screen.getByText(/2 vencidos/)).toBeTruthy();
    // Una fecha sin hora no se corre al día anterior por la zona horaria.
    expect(screen.getByText("Venció el 1/10/2026")).toBeTruthy();
  });

  it("sin morosos lo dice y el botón de registrar sigue ahí", () => {
    padron.data = [membresia({ payment_status: "up_to_date" })];
    pintarPorCobrar();
    expect(screen.getByText(/Nadie debe/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Registrar pago" })).toBeTruthy();
  });

  it("tocar a un moroso abre el pago con su cuota y lo registra igual que antes", async () => {
    padron.data = [membresia({})];
    pintarPorCobrar();

    fireEvent.click(screen.getByLabelText("Registrar pago de Ana López"));
    const ventana = await screen.findByRole("dialog");
    expect((within(ventana).getByLabelText("Monto") as HTMLInputElement).value).toBe("Q350");
    fireEvent.click(boton(ventana, "Registrar pago"));

    await waitFor(() =>
      expect(padron.registrados).toEqual([
        { membership_id: "m1", plan_id: null, amount: "350", method: "cash", proof_file: undefined },
      ]),
    );
    expect(avisos.show[0]?.color).toBe("teal");
  });

  it("si el registro falla, la ventana sigue abierta y dice por qué", async () => {
    padron.data = [membresia({})];
    padron.falla = true;
    pintarPorCobrar();

    fireEvent.click(screen.getByLabelText("Registrar pago de Ana López"));
    const ventana = await screen.findByRole("dialog");
    fireEvent.click(boton(ventana, "Registrar pago"));

    await waitFor(() => expect(avisos.show[0]?.color).toBe("red"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("PaymentsPage · cobrar con el plan del cliente (Vertikal 30-nov)", () => {
  const plan = (over: Partial<Plan>): Plan =>
    ({ id: "p", name: "Plan", price: "100.00", class_limit: null, is_active: true, group_kind: "",
      service_type_names: [], duration_days: 30, ...over }) as Plan;
  const PLANES = [
    plan({ id: "p-cf", name: "CrossFit ilimitado", price: "600.00", service_type_names: ["CrossFit"] }),
    plan({ id: "p-pil", name: "Pilates 8 clases", price: "840.00", class_limit: 8, service_type_names: ["Pilates"] }),
    plan({ id: "p-viejo", name: "Viejo", is_active: false, service_type_names: ["CrossFit"] }),
    plan({ id: "p-fam", name: "Familiar", group_kind: "family", service_type_names: ["CrossFit"] }),
  ];
  const ana = {
    id: "m1", athlete_name: "Ana López", status: "active", payment_status: "overdue",
    plan: "p-cf", plan_name: "CrossFit ilimitado", plan_services: [{ id: "s1", name: "CrossFit" }],
    renewal_date: "2026-10-01", effective_fee: "500.00",
  } as unknown as Membership;

  afterEach(() => {
    padron.data = [];
    padron.registrados = [];
    padron.planes = [];
    avisos.show = [];
  });

  it("agrupa por disciplina, con clases y precio, sin inactivos ni grupales", () => {
    const grupos = opcionesDePlanes(PLANES.filter((p) => p.is_active && !p.group_kind));
    expect(grupos.map((g) => g.group)).toEqual(["CrossFit", "Pilates"]);
    expect(grupos[1].items[0].label).toBe(`Pilates 8 clases · 8 clases · ${fmtQ(840, { decimals: 2 })}`);
    expect(grupos[0].items[0].label).toBe(`CrossFit ilimitado · Ilimitado · ${fmtQ(600, { decimals: 2 })}`);
  });

  it("por defecto el plan actual y su cuota; otro plan cambia el monto y viaja en el pago", async () => {
    padron.data = [ana];
    padron.planes = PLANES;
    render(
      <MantineProvider>
        <PorCobrar gymId="gym-1" />
      </MantineProvider>,
    );
    // La fila dice el plan y su disciplina.
    expect(screen.getByText(/CrossFit ilimitado \(CrossFit\)/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Registrar pago de Ana López"));
    const ventana = await screen.findByRole("dialog");
    const selectorPlan = within(ventana).getByRole("textbox", { name: "Plan" }) as HTMLInputElement;
    expect(selectorPlan.value).toBe(`CrossFit ilimitado · Ilimitado · ${fmtQ(600, { decimals: 2 })}`);
    expect((within(ventana).getByLabelText("Monto") as HTMLInputElement).value).toBe("Q500");

    fireEvent.click(selectorPlan);
    fireEvent.click(await screen.findByRole("option", { name: `Pilates 8 clases · 8 clases · ${fmtQ(840, { decimals: 2 })}` }));
    expect((within(ventana).getByLabelText("Monto") as HTMLInputElement).value).toBe("Q840");
    expect(within(ventana).getByText(/Cambia su plan de «CrossFit ilimitado» a «Pilates 8 clases»/)).toBeTruthy();
    // Ni el inactivo ni el grupal se ofrecen.
    expect(screen.queryByRole("option", { name: /Viejo/ })).toBeNull();
    expect(screen.queryByRole("option", { name: /Familiar/ })).toBeNull();

    fireEvent.click(boton(ventana, "Registrar pago"));
    await waitFor(() =>
      expect(padron.registrados).toEqual([
        { membership_id: "m1", plan_id: "p-pil", amount: "840", method: "cash", proof_file: undefined },
      ]),
    );
  });

  it("la pestaña Planes lista todos los planes activos por disciplina con sus socios", () => {
    padron.data = [ana];
    padron.planes = PLANES;
    render(
      <MantineProvider>
        <CatalogoDePlanes gymId="gym-1" esAdmin={false} />
      </MantineProvider>,
    );
    expect(screen.getByText("CrossFit")).toBeTruthy();
    expect(screen.getByText("Pilates")).toBeTruthy();
    expect(screen.getByLabelText("Cobrar el plan Pilates 8 clases")).toBeTruthy();
    expect(screen.queryByLabelText("Cobrar el plan Viejo")).toBeNull();
    expect(screen.queryByLabelText("Cobrar el plan Familiar")).toBeNull();
    expect(screen.getByText(/1 socio activo/)).toBeTruthy();
    // La recepción no crea planes.
    expect(screen.queryByText("Crear o editar planes")).toBeNull();
  });
});
