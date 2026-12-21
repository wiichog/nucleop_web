import { ReactNode, useEffect } from "react";
import { Link } from "react-router-dom";
import { Smartphone } from "lucide-react";
import { AtomLogo } from "./AtomLogo";
import { CtaButton, Eyebrow } from "./ui";

// Página pública «descarga la app» (`/descargar`, alias `/app`). Es el destino del
// enlace «descárgala» de los correos al ATLETA y al COACH (`APP_DOWNLOAD_URL` del
// backend). Antes ese enlace era la landing para dueños de gym, que no tiene ni un
// botón de tienda: una atleta de Vertikal (18-dic-2026) abrió el correo de alta,
// tocó «descárgala» y no encontró cómo bajar el app.
//
// Las dos tiendas se ven siempre. La plataforma detectada solo decide cuál va
// primero y cuál se marca: si la detección falla (un navegador raro, el iPad que
// se presenta como Mac), la persona igual encuentra la suya.

// Ficha pública de App Store (Nucleo Gym, `app.nucleo.mobile`, ascAppId 6780996437).
export const APP_STORE_URL = "https://apps.apple.com/gt/app/nucleo-gym/id6780996437";

// Android sigue en prueba cerrada de Google Play: la ficha pública da 404, así que
// no hay enlace directo que repartir. La única puerta es apuntarse en
// /probar-android; luego alguien agrega el correo a la lista de Play y le manda
// el enlace de instalación. Cuando Play abra producción, aquí va la ficha.
const ANDROID_RUTA = "/probar-android";

export type Plataforma = "ios" | "android" | "otro";

export function detectarPlataforma(userAgent: string, maxTouchPoints = 0): Plataforma {
  if (/android/i.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  // iPadOS 13+ se presenta como un Mac de escritorio; lo delata la pantalla táctil.
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  return "otro";
}

function Tienda({
  icono,
  titulo,
  marcada,
  children,
}: {
  icono: ReactNode;
  titulo: string;
  marcada: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl border p-6 md:p-8 ${
        marcada ? "border-nucleo-flame/60 bg-white/[0.04]" : "border-white/10 bg-white/[0.02]"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-display text-xl font-semibold tracking-tight text-white">
          {icono}
          {titulo}
        </h2>
        {marcada && (
          <span className="rounded-full border border-nucleo-flame/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-nucleo-flame">
            Tu teléfono
          </span>
        )}
      </div>
      <div className="mt-4 space-y-4 text-sm leading-relaxed text-white/70">{children}</div>
    </section>
  );
}

function Paso({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-nucleo-flame/40 text-xs font-semibold text-nucleo-flame">
        {n}
      </span>
      <span className="flex-1">{children}</span>
    </li>
  );
}

export function DescargarAppPage() {
  useEffect(() => {
    const tituloAntes = document.title;
    document.title = "Descarga la app · Nucleo";
    return () => {
      document.title = tituloAntes;
    };
  }, []);

  const plataforma =
    typeof navigator === "undefined"
      ? "otro"
      : detectarPlataforma(navigator.userAgent, navigator.maxTouchPoints);

  const iphone = (
    <Tienda
      key="ios"
      icono={<Smartphone size={20} className="text-nucleo-flame" />}
      titulo="iPhone"
      marcada={plataforma === "ios"}
    >
      <p>Bájala gratis de la App Store. Búscala como «Nucleo Gym».</p>
      <CtaButton href={APP_STORE_URL} label="Abrir App Store" />
    </Tienda>
  );

  const android = (
    <Tienda
      key="android"
      icono={<Smartphone size={20} className="text-nucleo-flame" />}
      titulo="Android"
      marcada={plataforma === "android"}
    >
      <p>
        La app de Android todavía está en prueba en Google Play y no aparece en la tienda.
        Para instalarla, apúntate con el correo de tu cuenta de Google y te mandamos el
        enlace de instalación.
      </p>
      <CtaButton to={ANDROID_RUTA} label="Quiero la app en Android" />
    </Tienda>
  );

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
        <Eyebrow>App para atletas y coaches</Eyebrow>
        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-white md:text-4xl">
          Descarga la app de Nucleo
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-white/70">
          Ahí reservas tus clases, ves el WOD y registras tus marcas.
        </p>

        <div className="mt-10 space-y-4">
          {plataforma === "android" ? [android, iphone] : [iphone, android]}
        </div>

        <section className="mt-12">
          <h2 className="font-display text-xl font-semibold tracking-tight text-white">
            Para entrar
          </h2>
          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-white/70">
            <Paso n={1}>
              Si tu gimnasio te dio de alta, busca el correo de Nucleo y toca{" "}
              <strong className="text-white/90">«Elegir mi contraseña»</strong>.
            </Paso>
            <Paso n={2}>
              Abre la app, toca <strong className="text-white/90">«Entrar»</strong> y escribe tu
              correo y esa contraseña.
            </Paso>
            <Paso n={3}>
              ¿El enlace se venció o no te llegó el correo? En la app toca{" "}
              <strong className="text-white/90">«Olvidé mi contraseña»</strong> y te mandamos
              otro.
            </Paso>
          </ol>
        </section>

        <p className="mt-14 border-t border-white/10 pt-8 text-xs text-white/40">
          ¿Administras un gimnasio?{" "}
          <Link to="/login" className="text-white/60 underline-offset-2 hover:underline">
            Entra al panel
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
