import { lazy, Suspense, useState } from "react";
import { Navigate, NavLink as RouterNavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Box,
  Burger,
  Drawer,
  Group,
  Indicator,
  Menu,
  ScrollArea,
  Stack,
  Text,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import {
  BarChart3,
  Bell,
  BookOpen,
  BellRing,
  Bug,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  ChevronDown,
  CreditCard,
  Dumbbell,
  Gavel,
  Globe,
  Handshake,
  History,
  LayoutDashboard,
  LogOut,
  type LucideIcon,
  Mail,
  MessageSquare,
  MessageSquareHeart,
  LifeBuoy,
  Package,
  Receipt,
  Scale,
  ScanLine,
  ShieldAlert,
  Tag,
  TrendingDown,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { usePendingSummary } from "../api/hooks";
import type { PendingSummary } from "../api/types";
import { PENDING_ITEMS, navBadgeCount } from "../lib/pending";
import { useAuth } from "../lib/auth";
import { inicioDe, perfilEnGym, rutaPermitida, type PerfilPanel } from "../lib/perfilPanel";
import { AtomLogo } from "../landing/AtomLogo";
import { ReportIssueButton } from "./ReportIssueModal";
import { CountBadge } from "./ui";
import { GlassChip, ToolButton } from "./aurora";

// Diferido: el contenido de los manuales crece con cada pantalla y sólo hace
// falta la primera vez que alguien abre uno.
const ManualDrawer = lazy(() => import("./ManualDrawer").then((m) => ({ default: m.ManualDrawer })));

/**
 * Shell del panel en el lenguaje **Aurora**.
 *
 * Tres piezas, calcadas de `design/aurora-reference.html`:
 *  1. **Backdrop** fijo (carbón + blooms flame + grano + viñeta). El vidrio
 *     necesita algo luminoso debajo: sobre un negro plano se leería como gris.
 *  2. **Rail** de 72u con solo íconos que se expande a 264u al hover/focus.
 *     El contenido reserva siempre los 72u, así que expandirlo no reflowea
 *     nada. Colapsado, los pendientes se anuncian con un punto flame.
 *  3. **Header** con saludo + herramientas circulares de vidrio.
 */

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}
interface NavGroup {
  title: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    title: "Operación",
    items: [
      { to: "/panel", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/panel/clases", label: "Clases", icon: CalendarDays },
      // La puerta y el mostrador en una pantalla: pasar lista, escanear el carnet
      // y vender un pase. Es la de la recepción, y al admin también le sirve.
      { to: "/panel/recepcion", label: "Recepción", icon: ScanLine },
      { to: "/panel/coaches", label: "Coaches", icon: UserCog },
      // El plan de entrenamiento de UN atleta (personal training): sesiones por
      // fecha con sus bloques, sus marcas y la conversación con su trainer.
      { to: "/panel/rutinas-personales", label: "Rutinas personales", icon: ClipboardList },
      { to: "/panel/tickets", label: "Reportes / tickets", icon: LifeBuoy },
      // La bitácora estaba construida y funcionando pero SIN un solo enlace en
      // todo el panel: sólo se llegaba escribiendo la URL a mano. Es la prueba de
      // quién cobró, quién dio de baja a quién y quién exportó datos; sin entrada
      // en el menú, para el gimnasio simplemente no existía.
      { to: "/panel/actividad", label: "Bitácora de actividad", icon: History },
      // Nombre, logo, descripción y ubicación: lo que el atleta ve del gimnasio.
      // Se editaba SOLO en el Django admin, al que el staff del gym no entra.
      { to: "/panel/gimnasio", label: "Ficha del gimnasio", icon: Building2 },
    ],
  },
  {
    title: "Usuarios",
    items: [
      { to: "/panel/atletas", label: "Atletas", icon: Dumbbell },
      { to: "/panel/solicitudes", label: "Solicitudes", icon: Mail },
      { to: "/panel/planes", label: "Planes y cuotas", icon: Tag },
      // Familias y convenios con empresas: un titular paga por varios miembros.
      { to: "/panel/planes-grupales", label: "Planes grupales", icon: Users },
    ],
  },
  {
    title: "Comunidad",
    items: [
      { to: "/panel/comunidad", label: "Feed y atleta del mes", icon: MessageSquare },
      { to: "/panel/clubes", label: "Clubes", icon: Handshake },
      // Lo que se publica DENTRO de un club (anuncios, actividades, retos y
      // publicaciones de miembros). Va aparte de "Clubes" —que decide altas— porque
      // es una cola de moderación, no un padrón.
      { to: "/panel/contenido-clubes", label: "Contenido de clubes", icon: ShieldAlert },
      // Lo que la gente del box opina de Nucleo (apps.encuestas). Anónima.
      { to: "/panel/encuesta", label: "Encuesta de satisfacción", icon: MessageSquareHeart },
    ],
  },
  {
    title: "Negocio (ERP)",
    items: [
      { to: "/panel/pagos", label: "Membresías", icon: CreditCard },
      { to: "/panel/coaches-pagos", label: "Pagos a coaches", icon: Wallet },
      { to: "/panel/inventario", label: "Inventario", icon: Package },
      { to: "/panel/pos", label: "Punto de venta", icon: Receipt },
      { to: "/panel/gastos", label: "Gastos", icon: TrendingDown },
      { to: "/panel/reportes", label: "Reportes de negocio", icon: BarChart3 },
    ],
  },
];

/**
 * Menú de la RECEPCIÓN (`front_desk`): solo lo que el backend le deja hacer
 * (`ROLES_MOSTRADOR` y `ROLES_OPERAN_CLASES`). Ni dashboard, ni configuración,
 * ni liquidaciones, ni gastos, ni inventario, ni reportes.
 */
const GRUPOS_RECEPCION: NavGroup[] = [
  {
    title: "Mostrador",
    items: [
      { to: "/panel/recepcion", label: "Recepción", icon: ScanLine },
      { to: "/panel/atletas", label: "Atletas", icon: Dumbbell },
      { to: "/panel/solicitudes", label: "Solicitudes", icon: Mail },
      { to: "/panel/pagos", label: "Membresías", icon: CreditCard },
      { to: "/panel/pos", label: "Punto de venta", icon: Receipt },
    ],
  },
];

/**
 * Menú del COACH en el panel: sus clases. Antes veía el menú completo del admin y
 * la mitad de las pantallas le contestaban 403 (y el resto le enseñaba los ingresos
 * del gimnasio, cosa que el backend ya no hace).
 */
const GRUPOS_COACH: NavGroup[] = [
  {
    title: "Operación",
    items: [
      { to: "/panel/clases", label: "Clases", icon: CalendarDays },
      // Sólo los programas que tiene asignados (lo filtra el backend).
      { to: "/panel/rutinas-personales", label: "Rutinas personales", icon: ClipboardList },
    ],
  },
];

function RailItem({
  item,
  active,
  badge,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  badge: number;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <RouterNavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className="a-nav-item"
      data-active={active ? "true" : "false"}
      title={item.label}
    >
      {active && <span className="a-pip" aria-hidden />}
      <span className="a-nav-item__icon">
        <Icon size={19} strokeWidth={1.8} />
      </span>
      <span className="a-nav-item__label">{item.label}</span>
      {badge > 0 && (
        <>
          <span className="a-nav-item__end">
            <CountBadge count={badge} />
          </span>
          <span className="a-nav-dot" aria-hidden />
        </>
      )}
    </RouterNavLink>
  );
}

function NavTree({
  groups,
  counts,
  isActive,
  onNavigate,
}: {
  groups: NavGroup[];
  counts?: PendingSummary;
  isActive: (item: NavItem) => boolean;
  onNavigate?: () => void;
}) {
  return (
    <>
      {groups.map((group) => (
        <div key={group.title}>
          <div className="a-nav-group">
            <span className="a-kicker">{group.title}</span>
          </div>
          {group.items.map((item) => (
            <RailItem
              key={item.to}
              item={item}
              active={isActive(item)}
              badge={navBadgeCount(item.to, counts)}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      ))}
    </>
  );
}

function NotificationsBell({
  summary,
  perfil,
}: {
  summary?: PendingSummary;
  perfil: PerfilPanel;
}) {
  const navigate = useNavigate();
  // Solo los pendientes que este perfil puede atender: a la recepción no se le
  // ofrece «Coaches por aprobar» para mandarla a una pantalla que no es suya.
  const pendientes = PENDING_ITEMS.filter(
    (i) => (summary?.[i.key] ?? 0) > 0 && rutaPermitida(perfil, i.to.split("?")[0]),
  );
  const total =
    perfil === "admin"
      ? summary?.total ?? 0
      : pendientes.reduce((n, i) => n + (summary?.[i.key] ?? 0), 0);

  return (
    <Menu shadow="md" width={300} position="bottom-end" withinPortal>
      <Menu.Target>
        <Indicator
          color="flame"
          size={16}
          label={total > 99 ? "99+" : total}
          disabled={total === 0}
          offset={8}
          styles={{ indicator: { fontSize: 10, fontWeight: 700, padding: "0 4px" } }}
        >
          <ToolButton label={`Pendientes${total ? ` (${total})` : ""}`}>
            {total > 0 ? <BellRing size={19} strokeWidth={1.8} /> : <Bell size={19} strokeWidth={1.8} />}
          </ToolButton>
        </Indicator>
      </Menu.Target>

      <Menu.Dropdown>
        <Menu.Label>{total > 0 ? `Pendientes (${total})` : "Pendientes"}</Menu.Label>
        {pendientes.length === 0 ? (
          <Stack align="center" gap={4} py="md" px="sm">
            <CheckCircle2 size={22} color="var(--mantine-color-teal-5)" />
            <Text size="sm" c="dimmed" ta="center">
              Todo al día. No hay nada por aprobar.
            </Text>
          </Stack>
        ) : (
          pendientes.map((item) => (
            <Menu.Item
              key={item.key}
              onClick={() => navigate(item.to)}
              rightSection={<CountBadge count={summary?.[item.key] ?? 0} />}
            >
              {item.label}
            </Menu.Item>
          ))
        )}
      </Menu.Dropdown>
    </Menu>
  );
}

/**
 * Texto y etiqueta de la pastilla del selector. Si lo que se cambia son clubes
 * (sin gimnasio activo o con un solo gimnasio), la pastilla habla de club y
 * muestra el club activo: decir «Elegir gimnasio» a quien solo administra clubes
 * lo confunde.
 */
export function textosSelectorContexto(opts: {
  gymName?: string;
  clubName?: string;
  multiGym: boolean;
  multiClub: boolean;
}): { texto: string; etiqueta: string } {
  const { gymName, clubName, multiGym, multiClub } = opts;
  const etiqueta =
    multiGym && multiClub
      ? "Cambiar de gimnasio o club"
      : multiGym
        ? "Cambiar de gimnasio"
        : "Cambiar de club";
  // Con un solo gimnasio y varios clubes, lo que se elige es el club: se muestra
  // el club activo, no el gimnasio (que no cambia desde aquí).
  const texto = multiGym
    ? (gymName ?? clubName ?? "Elegir gimnasio")
    : (clubName ?? "Elegir club");
  return { texto, etiqueta };
}

/** Selector de contexto (gimnasio/club) como pastilla de vidrio del header. */
function ContextSwitcher() {
  const { gyms, primaryGymId, setPrimaryGymId, clubs, primaryClubId, setPrimaryClubId } =
    useAuth();
  const activeGym = gyms.find((g) => g.id === primaryGymId);
  const multiGym = gyms.length > 1;
  const multiClub = clubs.length > 1;
  const activeClub = clubs.find((c) => c.id === primaryClubId);
  const { texto, etiqueta } = textosSelectorContexto({
    gymName: activeGym?.name,
    clubName: activeClub?.name,
    multiGym,
    multiClub,
  });

  if (!activeGym && !multiClub) return null;
  if (!multiGym && !multiClub) {
    return (
      <GlassChip className="a-pop" style={{ maxWidth: "calc(230 * var(--u))" }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{activeGym?.name}</span>
      </GlassChip>
    );
  }

  return (
    <Menu shadow="md" width={260} position="bottom-end" withinPortal>
      <Menu.Target>
        <button
          type="button"
          className="a-chip a-pop"
          style={{ maxWidth: "calc(260 * var(--u))", cursor: "pointer" }}
          aria-label={etiqueta}
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            {texto}
          </span>
          <ChevronDown size={14} style={{ flex: "none", opacity: 0.7 }} />
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        {multiGym && <Menu.Label>Gimnasio activo</Menu.Label>}
        {multiGym &&
          gyms.map((gym) => (
            <Menu.Item
              key={gym.id}
              onClick={() => setPrimaryGymId(gym.id)}
              rightSection={gym.id === primaryGymId ? <Check size={15} /> : undefined}
            >
              {gym.name}
            </Menu.Item>
          ))}
        {multiClub && <Menu.Label>Club activo</Menu.Label>}
        {multiClub &&
          clubs.map((club) => (
            <Menu.Item
              key={club.id}
              onClick={() => setPrimaryClubId(club.id)}
              rightSection={club.id === primaryClubId ? <Check size={15} /> : undefined}
            >
              {club.name}
            </Menu.Item>
          ))}
      </Menu.Dropdown>
    </Menu>
  );
}

export function Layout() {
  const { gyms, clubIds, isSuperuser, email, primaryGymId, roles, logout } = useAuth();
  const [opened, { toggle, close }] = useDisclosure();
  const location = useLocation();
  const navigate = useNavigate();
  const pending = usePendingSummary(primaryGymId ?? "");
  const counts = pending.data;
  const [manualOpen, setManualOpen] = useState(false);
  // Se monta al primer clic y se queda montado, para que el cierre se anime.
  const [manualUsado, setManualUsado] = useState(false);

  // El perfil es POR GIMNASIO: quien es admin de un box y recepción de otro ve el
  // menú del gimnasio que tiene elegido arriba.
  const perfil = perfilEnGym(roles, isSuperuser, primaryGymId);
  const groups: NavGroup[] = [];
  if (clubIds.length) {
    groups.push({
      title: "Mi club",
      items: [{ to: "/panel/club", label: "Administrar club", icon: Handshake }],
    });
  }
  if (perfil === "admin") groups.push(...GROUPS);
  else if (perfil === "recepcion") groups.push(...GRUPOS_RECEPCION);
  else if (perfil === "coach") groups.push(...GRUPOS_COACH);
  // Mientras se elige el gimnasio (primer render tras cargar los roles) no se
  // decide nada: si no, la recepción alcanzaba a pedir el dashboard y veía su 403.
  const decidiendoGym = !isSuperuser && !primaryGymId && roles.some((r) => !!r.gym_id);
  if (isSuperuser) {
    groups.push({
      title: "Plataforma",
      items: [
        { to: "/panel/plataforma/gyms", label: "Gimnasios", icon: Globe },
        { to: "/panel/plataforma/apelaciones", label: "Apelaciones", icon: Scale },
        // Con la custodia puente el contracargo se lo cobran a Nucleo, no al gym:
        // la bandeja de la pérdida vive en plataforma.
        { to: "/panel/plataforma/contracargos", label: "Contracargos", icon: Gavel },
        // Fallas del software reportadas desde el app y el panel (apps.bugreports).
        // No es la bandeja de soporte del gym: esa es /panel/tickets (GymTicket).
        { to: "/panel/plataforma/reportes", label: "Reportes del app", icon: Bug },
      ],
    });
  }

  const isActive = (item: NavItem) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to);

  const activeGym = gyms.find((g) => g.id === primaryGymId);

  return (
    <div className="aurora-stage">
      {/* Atmósfera: lo que el vidrio refracta. */}
      <div className="aurora-backdrop" />
      <div className="aurora-bloom aurora-bloom--flame animate-drift-1" />
      <div className="aurora-bloom aurora-bloom--cold animate-drift-2" />
      <div className="aurora-grain" />
      <div className="aurora-vignette" />

      {/* Rail: 72u colapsado, 264u al hover/focus. */}
      <aside className="a-rail a-glass-rail a-slide-l" aria-label="Navegación principal">
        <div className="a-rail__brand">
          {/* `glow={false}`: la marca va limpia. El halo naranja se retiró del
              sistema — el acento es relleno/borde/texto, nunca resplandor. */}
          <AtomLogo size={34} glow={false} />
          <span className="a-rail__wordmark">Nucleo</span>
        </div>

        <nav className="a-rail__scroll">
          <NavTree groups={groups} counts={counts} isActive={isActive} />
        </nav>

        <div style={{ flex: "none", paddingTop: "calc(8 * var(--u))" }}>
          <div className="a-nav-group">
            <span className="a-kicker">Sesión</span>
          </div>
          <RailItem
            item={{ to: "/panel/perfil", label: "Mi perfil", icon: UserCog }}
            active={location.pathname === "/panel/perfil"}
            badge={0}
          />
          <button
            type="button"
            className="a-nav-item"
            onClick={logout}
            style={{ width: "100%", background: "none", border: 0, cursor: "pointer" }}
            title="Cerrar sesión"
          >
            <span className="a-nav-item__icon">
              <LogOut size={19} strokeWidth={1.8} />
            </span>
            <span className="a-nav-item__label">Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenido */}
      <div className="a-shell">
        <header className="a-header">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" color="#fff" />
            {/* En celular no cabe junto a los botones de la derecha (que no se
                encogen) y quedaba encimado al selector del gimnasio, que ya dice
                dónde estás. */}
            <Box visibleFrom="sm" style={{ minWidth: 0 }}>
              <div className="a-hello a-rise" style={{ animationDelay: ".14s" }}>
                Bienvenido
              </div>
              <div
                className="a-who a-rise"
                style={{
                  animationDelay: ".22s",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  maxWidth: "calc(420 * var(--u))",
                }}
              >
                {email || activeGym?.name || "Panel del gimnasio"}
              </div>
            </Box>
          </Group>

          {/* Encoge solo la pastilla del gimnasio (con «…»); los botones redondos no.
              Con `flex: none` el grupo medía 425px en un celular de 390 y TODA la
              página quedaba con scroll horizontal. */}
          <Group gap="sm" wrap="nowrap" className="a-header__tools" style={{ flex: "0 1 auto", minWidth: 0 }}>
            <ContextSwitcher />
            <ToolButton
              label="Cómo usar esta pantalla"
              className="a-pop"
              onClick={() => {
                setManualUsado(true);
                setManualOpen(true);
              }}
            >
              <BookOpen size={19} strokeWidth={1.8} />
            </ToolButton>
            <ReportIssueButton />
            {perfil !== "otro" && <NotificationsBell summary={counts} perfil={perfil} />}
            {/* En celular «Mi perfil» ya está en el menú lateral: no cabe un 5.º botón. */}
            <ToolButton
              label="Mi perfil"
              className="a-pop a-solo-escritorio"
              onClick={() => navigate("/panel/perfil")}
            >
              <span
                style={{
                  fontWeight: 700,
                  fontSize: "calc(17 * var(--u))",
                  fontFamily: 'var(--a-font-display)',
                }}
              >
                {(email[0] ?? "?").toUpperCase()}
              </span>
            </ToolButton>
          </Group>
        </header>

        <main>
          {decidiendoGym ? null : rutaPermitida(perfil, location.pathname) ? (
            <Outlet />
          ) : (
            <Navigate to={inicioDe(perfil)} replace />
          )}
        </main>
      </div>

      {manualUsado && (
        <Suspense fallback={null}>
          <ManualDrawer
            opened={manualOpen}
            onClose={() => setManualOpen(false)}
            pathname={location.pathname}
          />
        </Suspense>
      )}

      {/* Navegación en móvil: el rail se convierte en drawer de vidrio. */}
      <Drawer
        opened={opened}
        onClose={close}
        size={280}
        padding="md"
        title="Nucleo"
        hiddenFrom="sm"
        scrollAreaComponent={ScrollArea.Autosize}
        classNames={{ body: "a-nav-drawer" }}
      >
        <NavTree groups={groups} counts={counts} isActive={isActive} onNavigate={close} />
        <div className="a-nav-group">
          <span className="a-kicker">Sesión</span>
        </div>
        <RailItem
          item={{ to: "/panel/perfil", label: "Mi perfil", icon: UserCog }}
          active={location.pathname === "/panel/perfil"}
          badge={0}
          onNavigate={close}
        />
        <button
          type="button"
          className="a-nav-item"
          onClick={logout}
          style={{ width: "100%", background: "none", border: 0, cursor: "pointer" }}
        >
          <span className="a-nav-item__icon">
            <LogOut size={19} strokeWidth={1.8} />
          </span>
          <span className="a-nav-item__label">Cerrar sesión</span>
        </button>
      </Drawer>
    </div>
  );
}
