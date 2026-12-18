import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, MessageSquareHeart, Star } from "lucide-react";
import { AtomLogo } from "./AtomLogo";
import { CtaButton } from "./ui";
// `publicApi`: aquí no hay sesión (ver publicClient.ts). Además, que la petición
// no lleve el token de nadie es parte de que la encuesta sea anónima.
import { publicApi } from "../api/publicClient";

// Encuesta de satisfacción de Nucleo (apps.encuestas). Se llega por el enlace
// personal del correo (`/encuesta?t=…`). El token solo sirve para que nadie
// responda dos veces: la respuesta se guarda sin nombre.

type Estado = { titulo: string; gym_name: string; abierta: boolean; respondida: boolean };
type LeGusta = "si" | "mas_o_menos" | "no";

const OPCIONES: { valor: LeGusta; label: string }[] = [
  { valor: "si", label: "Sí" },
  { valor: "mas_o_menos", label: "Más o menos" },
  { valor: "no", label: "No" },
];

const ETIQUETA_ESTRELLAS = ["", "Muy malo", "Malo", "Regular", "Bueno", "Excelente"];

function Pregunta({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-3">
      <legend className="font-display text-lg font-semibold text-white">
        <span className="mr-2 font-mono text-sm text-nucleo-flame">{n}.</span>
        {titulo}
      </legend>
      {children}
    </fieldset>
  );
}

function Mensaje({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="mt-10 flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.02] px-6 py-12 text-center">
      <CheckCircle2 className="text-nucleo-flame" size={40} />
      <p className="font-display text-xl text-white">{titulo}</p>
      <p className="max-w-md text-sm leading-relaxed text-white/60">{texto}</p>
    </div>
  );
}

export function EncuestaPage() {
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const [estado, setEstado] = useState<Estado | null>(null);
  const [carga, setCarga] = useState<"cargando" | "lista" | "invalido" | "error">("cargando");

  const [leGusta, setLeGusta] = useState<LeGusta | null>(null);
  const [estrellas, setEstrellas] = useState(0);
  const [hover, setHover] = useState(0);
  const [cambiarias, setCambiarias] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [envio, setEnvio] = useState<"idle" | "sending" | "sent">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    document.title = "Encuesta · Nucleo";
    if (!token) {
      setCarga("invalido");
      return;
    }
    let vivo = true;
    publicApi
      .get<Estado>("/encuesta", { params: { t: token } })
      .then((r) => {
        if (!vivo) return;
        setEstado(r.data);
        setCarga("lista");
      })
      .catch((err: unknown) => {
        if (!vivo) return;
        const st = (err as { response?: { status?: number } }).response?.status;
        setCarga(st === 404 ? "invalido" : "error");
      });
    return () => {
      vivo = false;
    };
  }, [token]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!leGusta) return setErrorMsg("Dinos si te ha gustado Nucleo (pregunta 1).");
    if (!estrellas) return setErrorMsg("Elige de 1 a 5 estrellas (pregunta 2).");
    setEnvio("sending");
    try {
      await publicApi.post("/encuesta", {
        t: token,
        le_gusta: leGusta,
        calificacion: estrellas,
        que_cambiarias: cambiarias,
        website: honeypot,
      });
      setEnvio("sent");
    } catch (err: unknown) {
      setEnvio("idle");
      const res = (err as { response?: { status?: number; data?: { detail?: unknown; code?: string } } })
        .response;
      // Respondió en otra pestaña, o la encuesta cerró mientras llenaba.
      const code = res?.data?.code;
      if (code === "already_answered") {
        setEstado((s) => (s ? { ...s, respondida: true } : s));
        return;
      }
      if (code === "survey_closed") {
        setEstado((s) => (s ? { ...s, abierta: false } : s));
        return;
      }
      setErrorMsg(
        typeof res?.data?.detail === "string"
          ? res.data.detail
          : "No se pudo enviar. Revisa tu conexión e intenta de nuevo.",
      );
    }
  };

  const activas = hover || estrellas;

  let contenido: React.ReactNode;
  if (carga === "cargando") {
    contenido = (
      <div className="mt-16 flex justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-nucleo-flame" />
      </div>
    );
  } else if (carga === "invalido") {
    contenido = (
      <Mensaje
        titulo="Este enlace no es válido"
        texto="Abre la encuesta desde el botón del correo que te mandamos. Si lo copiaste a mano, revisa que esté completo."
      />
    );
  } else if (carga === "error") {
    contenido = (
      <Mensaje titulo="No pudimos cargar la encuesta" texto="Revisa tu conexión y vuelve a abrir el enlace." />
    );
  } else if (envio === "sent") {
    contenido = (
      <Mensaje
        titulo="¡Gracias por tu respuesta!"
        texto="La leemos con atención. Nos ayuda a decidir qué mejorar primero en Nucleo."
      />
    );
  } else if (estado?.respondida) {
    contenido = (
      <Mensaje titulo="Ya respondiste esta encuesta" texto="Tu respuesta ya está guardada. ¡Gracias!" />
    );
  } else if (estado && !estado.abierta) {
    contenido = (
      <Mensaje titulo="Esta encuesta ya cerró" texto="Gracias de todos modos por tomarte el tiempo." />
    );
  } else {
    contenido = (
      <form
        onSubmit={submit}
        className="mt-10 space-y-8 rounded-2xl border border-white/10 bg-white/[0.02] p-6 md:p-8"
      >
        <Pregunta n={1} titulo="¿Te ha gustado Nucleo?">
          <div className="grid grid-cols-3 gap-2">
            {OPCIONES.map((o) => (
              <button
                key={o.valor}
                type="button"
                aria-pressed={leGusta === o.valor}
                onClick={() => {
                  setLeGusta(o.valor);
                  setErrorMsg("");
                }}
                className={
                  "min-h-12 rounded-xl border px-3 py-3 text-sm font-medium transition-colors " +
                  (leGusta === o.valor
                    ? "border-nucleo-flame bg-nucleo-flame font-semibold text-black"
                    : "border-white/10 bg-white/5 text-white/70 hover:border-white/30")
                }
              >
                {o.label}
              </button>
            ))}
          </div>
        </Pregunta>

        <Pregunta n={2} titulo="¿Cómo lo calificarías?">
          <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} de 5 estrellas`}
                aria-pressed={estrellas === n}
                onClick={() => {
                  setEstrellas(n);
                  setErrorMsg("");
                }}
                onMouseEnter={() => setHover(n)}
                className="flex h-12 w-12 items-center justify-center rounded-lg"
              >
                <Star
                  size={34}
                  className={n <= activas ? "fill-nucleo-flame text-nucleo-flame" : "text-white/25"}
                />
              </button>
            ))}
          </div>
          <p className="h-5 font-mono text-xs text-white/50">
            {activas ? `${activas} de 5 · ${ETIQUETA_ESTRELLAS[activas]}` : "Toca una estrella"}
          </p>
        </Pregunta>

        <Pregunta n={3} titulo="¿Qué cambiarías?">
          <textarea
            className="min-h-32 w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-white placeholder-white/40 outline-none transition-colors focus:border-nucleo-flame/60"
            placeholder="Lo que te estorba, lo que te falta, lo que harías distinto… (opcional)"
            value={cambiarias}
            onChange={(e) => setCambiarias(e.currentTarget.value)}
            maxLength={2000}
          />
        </Pregunta>

        {/* Honeypot: fuera de pantalla; una persona nunca lo llena. */}
        <div className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden" aria-hidden>
          <label>
            No llenes esto
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.currentTarget.value)}
            />
          </label>
        </div>

        {errorMsg && (
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {errorMsg}
          </p>
        )}

        <CtaButton
          type="submit"
          disabled={envio === "sending"}
          label={envio === "sending" ? "Enviando…" : "Enviar respuesta"}
        />

        <p className="text-xs leading-relaxed text-white/40">
          Es anónima: tu respuesta se guarda sin tu nombre ni tu correo. Ni Nucleo ni tu gimnasio
          pueden saber quién escribió qué.
        </p>
      </form>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="border-b border-white/10 px-6 py-5">
        <div className="mx-auto flex max-w-3xl items-center">
          <Link to="/" className="flex items-center gap-2">
            <AtomLogo size={26} pulse={false} glow={false} />
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              nucleo
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 pb-24 pt-12">
        <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-nucleo-flame">
          <MessageSquareHeart size={14} />
          Encuesta{estado?.gym_name ? ` · ${estado.gym_name}` : ""}
        </p>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-white md:text-4xl">
          {estado?.titulo ?? "¿Qué te ha parecido Nucleo?"}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/70">
          Son tres preguntas y te toma menos de un minuto. Lo que nos digas decide qué mejoramos
          primero.
        </p>

        {contenido}

        <p className="mt-14 border-t border-white/10 pt-8 text-xs text-white/40">
          © {new Date().getFullYear()} Nucleo · Devpack Group. Hecho en Guatemala 🇬🇹
        </p>
      </main>
    </div>
  );
}
