"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  LayoutDashboard,
  LogOut,
  X,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  FilePen,
  ClipboardCheck,
  Megaphone,
  Building2,
  CalendarCheck,
  FileSpreadsheet,
  FolderOpen,
  GraduationCap,
  DoorOpen,
  TrendingUp,
  Home,
  Sparkles,
  UserCheck,
  Gift,
  BadgeCheck,
  Flag,
  MessageSquareWarning,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/actions/auth";
import { resetTeacherScope } from "@/hooks/use-teacher-scope";
import { activeHref, groupLinks, visibleLinks } from "@/lib/nav-rules";
import { seesInstitutionRooms, type Role } from "@/lib/roles";
import { isManagerPublicPage } from "@/lib/public-pages";
import { UserDisplay } from "./user-display";
import { KixiLogo } from "./kixi-logo";
import { guardGlobalUnsavedChanges } from "./crud/use-unsaved-changes";

import { ENTITIES, NAV_KEYS } from "@/lib/crud/entities";

type NavLink = { href: string; label: string; icon: LucideIcon };

const allNavLinks: NavLink[] = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/exam-rooms", label: "Salas de Prova", icon: DoorOpen },
  { href: "/avisos", label: "Avisos", icon: Megaphone },
  { href: "/tarefas", label: "Tarefas das pautas", icon: ClipboardCheck },
  { href: "/planos", label: "Plano do trimestre", icon: CalendarCheck },
  { href: "/coordenacao", label: "Salas da instituição", icon: Building2 },
  { href: "/pautas", label: "Pautas", icon: FileSpreadsheet },
  { href: "/materiais", label: "Materiais", icon: FolderOpen },
  { href: "/notas", label: "Notas das turmas", icon: GraduationCap },
  { href: "/desempenho", label: "Desempenho", icon: TrendingUp },
  { href: "/exam-builder", label: "Montar prova", icon: FilePen },
  { href: "/assign", label: "Atribuir", icon: UserCheck },
  { href: "/donations", label: "Doações", icon: Gift },
  { href: "/verification", label: "Verificação", icon: BadgeCheck },
  { href: "/moderacao", label: "Moderação", icon: Flag },
  { href: "/moderacao/publicacoes", label: "Publicações denunciadas", icon: MessageSquareWarning },
  { href: "/moderacao/auditoria", label: "Auditoria", icon: ScrollText },
  ...NAV_KEYS.map((k) => {
    const e = ENTITIES[k];
    return { href: `/${e.path}`, label: e.plural, icon: e.icon };
  }),
];

// Tem de bater com `teacherMayOpen` em lib/roles.ts: um link aqui fora dessa
// lista mandava o professor de volta ao início.
// O coordenador só vê o plano, as pautas e as salas da instituição (o proxy fecha o resto: `coordinatorMayOpen`).
const COORDINATOR_HREFS = ["/avisos", "/planos", "/pautas", "/materiais", "/notas", "/coordenacao", "/tarefas"];
const TEACHER_HREFS = ["/avisos", "/desempenho", "/tarefas", "/planos", "/pautas", "/materiais", "/notas", "/exam-rooms", "/statements", "/exam-builder", "/simulations", "/classes", "/moderacao/publicacoes"];

const teacherHomeLink: NavLink = { href: "/professor", label: "Início", icon: Home };

// FE-18 (#29): só do professor. O ADMIN não dá aulas; muda o estilo nas atribuições.
const teacherTutorLink: NavLink = { href: "/professor/tutor", label: "Estilo do tutor", icon: Sparkles };

/** Abaixo disto o menu é uma gaveta; daqui para cima é a barra lateral (`lg` no Tailwind). */
const DESKTOP_QUERY = "(min-width: 1024px)";

/** A barra lateral recolhida lembra-se entre visitas. O `<html>` leva o estado (data-nav) para o conteúdo se afastar da largura certa. */
const COLLAPSE_KEY = "kixi.manager.nav.collapsed";
const COLLAPSE_EVENT = "kixi:nav-collapse";

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSE_EVENT, onChange);
  };
}

function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(next: boolean) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
  } catch {
    // Sem armazenamento (modo privado): a barra recolhe na mesma, só não se lembra.
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

function logout() {
  guardGlobalUnsavedChanges(() => {
    resetTeacherScope();
    logoutAction();
  });
}

function NavList({
  links,
  pathname,
  collapsed = false,
  onNavigate,
}: {
  links: NavLink[];
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { top, groups } = groupLinks(links);
  const current = activeHref(pathname, links.map((l) => l.href));

  const renderLink = ({ href, label, icon: Icon }: NavLink) => {
    const active = href === current;
    return (
      <li key={href}>
        <Link
          href={href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          title={collapsed ? label : undefined}
          className={cn(
            "flex min-h-[46px] items-center gap-3.5 rounded-xl px-3.5 text-[15px] font-semibold outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
            collapsed && "justify-center px-0",
            active ? "bg-accent font-bold text-primary" : "text-foreground/80 hover:bg-secondary hover:text-foreground",
          )}
        >
          <Icon size={22} aria-hidden="true" className="shrink-0" strokeWidth={active ? 2.4 : 1.9} />
          <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
        </Link>
      </li>
    );
  };

  return (
    <div className="space-y-6">
      {top.length > 0 && <ul className="space-y-0.5">{top.map(renderLink)}</ul>}
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`nav-group-${group.id}`}>
          <h2
            id={`nav-group-${group.id}`}
            className={cn(
              "mb-1.5 px-3.5 text-xs font-bold uppercase tracking-[0.06em] text-muted-foreground",
              collapsed && "sr-only",
            )}
          >
            {group.label}
          </h2>
          {collapsed && <hr className="mx-3 mb-2 border-border" aria-hidden="true" />}
          <ul className="space-y-0.5">{group.items.map(renderLink)}</ul>
        </section>
      ))}
    </div>
  );
}

export function ManagerNavbar({ roles, moderation }: { roles: readonly Role[]; moderation: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);

  const isAdmin = roles.includes("ADMIN");
  const isTeacher = roles.includes("TEACHER");
  const coordinatorOnly = roles.includes("COORDINATOR") && !isAdmin && !isTeacher;
  const navLinks = visibleLinks(
    coordinatorOnly
      ? allNavLinks.filter((l) => COORDINATOR_HREFS.includes(l.href))
      : isTeacher && !isAdmin
      ? [teacherHomeLink, ...allNavLinks.filter((l) => TEACHER_HREFS.includes(l.href)), teacherTutorLink]
      : allNavLinks.filter((l) => l.href !== "/coordenacao" || seesInstitutionRooms(roles)),
    { moderation },
  );
  const pathname = usePathname();

  // Sem barra nas páginas públicas (login, 403, recuperar): um anónimo não vê a estrutura do menu autenticado.
  const isPublicPage = isManagerPublicPage(pathname);

  const closeMenu = () => {
    setIsOpen(false);
    menuButton.current?.focus();
  };

  // A largura que o conteúdo reserva à barra lateral (ver `--nav-width` em globals.css).
  useEffect(() => {
    document.documentElement.dataset.nav = collapsed ? "collapsed" : "expanded";
  }, [collapsed]);

  // Close menu when route changes
  useEffect(() => {
    const task = window.setTimeout(() => setIsOpen(false), 0);
    return () => window.clearTimeout(task);
  }, [pathname]);

  // Ao passar para o ecrã largo a gaveta deixa de existir: fecha, para não deixar o conteúdo inerte.
  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => {
      if (desktop.matches) setIsOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  // Com a gaveta aberta: o conteúdo atrás fica inerte (sem foco nem leitor de ecrã), o
  // scroll fica preso, o foco entra na gaveta e o Esc fecha-a e devolve o foco ao botão.
  useEffect(() => {
    if (!isOpen || isPublicPage) return;
    const content = document.getElementById("conteudo");
    content?.setAttribute("inert", "");
    document.body.style.overflow = "hidden";
    drawer.current?.querySelector<HTMLElement>("a, button")?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener("keydown", onKey);

    return () => {
      content?.removeAttribute("inert");
      document.body.style.overflow = "unset";
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, isPublicPage]);

  if (isPublicPage) return null;

  return (
    <MotionConfig reducedMotion="user">
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-card lg:hidden">
        <div className="mx-auto flex h-16 items-center justify-between px-4">
          <div className="relative z-50 flex items-center gap-2">
            <button
              ref={menuButton}
              onClick={() => setIsOpen(!isOpen)}
              aria-label={isOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={isOpen}
              aria-controls="manager-menu"
              className="flex size-11 items-center justify-center rounded-xl transition-colors hover:bg-secondary lg:hidden"
            >
              {isOpen ? <X size={24} aria-hidden="true" /> : <MenuIcon size={24} aria-hidden="true" />}
            </button>
            <Link
              href="/"
              className="text-xl font-bold tracking-tighter z-50 relative flex items-center gap-2"
            >
              <KixiLogo size={28} wordmark />
              <span className="text-xs text-muted-foreground">Manager</span>
            </Link>
          </div>

          <div className="flex items-center gap-4 z-50 relative">
            <div className="hidden md:block">
              <UserDisplay />
            </div>
          </div>
        </div>
      </header>

      {/* Ecrã largo: a barra está sempre à vista, sem clique. */}
      <aside
        className={cn(
          "fixed bottom-0 left-0 top-0 z-30 hidden flex-col border-r border-border bg-card transition-[width] duration-150 lg:flex",
          "w-(--nav-width)",
        )}
      >
        <Link
          href="/"
          aria-label="Kixi Manager, início"
          className={cn("flex h-16 shrink-0 items-center gap-2 px-6 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40", collapsed && "justify-center px-0")}
        >
          <KixiLogo size={collapsed ? 28 : 30} wordmark={!collapsed} />
          {!collapsed && <span className="ml-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-bold text-primary">Manager</span>}
        </Link>
        <nav aria-label="Principal" className="nav-scroll flex-1 overflow-y-auto px-4 pb-4 pt-2">
          <NavList links={navLinks} pathname={pathname} collapsed={collapsed} />
        </nav>
        <div className="border-t border-border p-3">
          <div className={cn("px-2 pb-2 pt-1", collapsed && "flex justify-center px-0")}>
            <UserDisplay showText={!collapsed} />
          </div>
          <div className={cn("flex items-center gap-1", collapsed && "flex-col")}>
            <Button
              variant="ghost"
              className={cn("min-h-11 flex-1 justify-start gap-3 rounded-xl px-3 font-semibold text-destructive hover:bg-danger-soft hover:text-destructive", collapsed && "w-full justify-center px-0")}
              onClick={logout}
              aria-label="Sair do sistema"
              title={collapsed ? "Sair do sistema" : undefined}
            >
              <LogOut size={18} aria-hidden="true" />
              {!collapsed && "Sair"}
            </Button>
            <button
              type="button"
              onClick={() => writeCollapsed(!collapsed)}
              aria-label={collapsed ? "Expandir o menu lateral" : "Recolher o menu lateral"}
              title={collapsed ? "Expandir o menu lateral" : "Recolher"}
              className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Ecrã estreito: gaveta com a mesma navegação. */}
      <AnimatePresence>
        {isOpen && (
          <div className="lg:hidden">
            <motion.button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={closeMenu}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-x-0 bottom-0 top-16 z-40 bg-foreground/40"
            />
            <motion.div
              ref={drawer}
              id="manager-menu"
              role="dialog"
              aria-modal="true"
              aria-label="Menu principal"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="fixed bottom-0 left-0 top-16 z-40 flex w-80 max-w-[85vw] flex-col border-r border-border bg-card"
            >
              <nav aria-label="Principal" className="nav-scroll flex-1 overflow-y-auto p-4">
                <NavList links={navLinks} pathname={pathname} />
              </nav>
              <div className="flex items-center justify-between gap-3 border-t border-border p-3">
                <div className="md:hidden">
                  <UserDisplay />
                </div>
                <Button variant="ghost" className="ml-auto min-h-11 rounded-xl font-semibold text-destructive hover:bg-danger-soft hover:text-destructive" onClick={logout}>
                  <LogOut size={18} aria-hidden="true" />
                  Sair do sistema
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
