"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

type NavigationLink = {
  href: string;
  label: string;
  active: (pathname: string) => boolean;
  className?: string;
};

const primary: NavigationLink[] = [
  { href: "/sesonger", label: "Sesonger", active: (path) => path === "/sesonger" || path.startsWith("/sesong/") },
  // Spillerne sto bare under «Klubben», bak en fane. De er det folk leter
  // mest etter i et klubbarkiv, så de har fått sin egen plass i menyen.
  // Personsidene hører hit: nesten alle er spillere.
  { href: "/spillere", label: "Spillere", active: (path) => path === "/spillere" || path.startsWith("/personer/") },
  { href: "/motstandere", label: "Motstandere", active: (path) => path === "/motstandere" || path.startsWith("/motstander/") },
  { href: "/rekorder", label: "Rekorder", active: (path) => path === "/rekorder" },
  { href: "/klubben", label: "Klubben", active: (path) => path === "/personer" || ["/klubben", "/historie", "/historier", "/trenere", "/organisasjon", "/hjemmebaner"].some((root) => path === root || path.startsWith(`${root}/`)) },
  { href: "/kilder", label: "Kilder", active: (path) => path === "/kilder" || path.startsWith("/kilder/") },
  // Én vei inn. Etterlyst, avissakene og mangellista er faner under Bidra.
  { href: "/bidra", label: "Bidra", active: (path) => ["/bidra", "/etterlyst", "/mangler"].some((root) => path === root || path.startsWith(`${root}/`)), className: "nav-cta" },
];

/** Det leseren gjør selv. Hører verken til arkivets innhold eller til prosjektet. */
const personal: NavigationLink[] = [
  { href: "/quiz", label: "Dagens quiz", active: (path) => path === "/quiz" },
  { href: "/mine-kamper", label: "Mine kamper", active: (path) => path === "/mine-kamper" },
];

const project: NavigationLink[] = [
  { href: "/nytt", label: "Nytt i arkivet", active: (path) => path === "/nytt" },
  { href: "/redaksjon", label: "For redaksjoner", active: (path) => path === "/redaksjon" },
  { href: "/data", label: "Datasettet", active: (path) => path === "/data" },
  { href: "/utviklere", label: "For utviklere", active: (path) => path === "/utviklere" },
  { href: "/om", label: "Om arkivet", active: (path) => path === "/om" },
];

function NavigationLinks({ links, pathname }: { links: NavigationLink[]; pathname: string }) {
  return links.map((link) => (
    <a
      className={link.className}
      href={link.href}
      key={link.href}
      aria-current={link.active(pathname) ? "page" : undefined}
    >
      {link.label}
    </a>
  ));
}

/**
 * Menyen på store skjermer.
 *
 * Prosjektsidene (Nytt, Hva mangler?, Datasettet, For utviklere, Om) sto bare i
 * mobilmenyen og bunnteksten. På stor skjerm fantes de ikke i toppen i det hele
 * tatt, og den som sto på /mangler, så ingen menylenke markert. De ligger nå
 * under «Mer», foran Bidra, så hovedlenkene fortsatt får plassen. Quizen og
 * «Mine kamper» står først der, av samme grunn.
 */
export function PrimaryNavigation() {
  const pathname = usePathname();
  const ref = useDismissableDetails();
  const projectActive = [...personal, ...project].some((link) => link.active(pathname));
  const cta = primary.filter((link) => link.className === "nav-cta");
  const main = primary.filter((link) => link.className !== "nav-cta");
  return (
    <nav className="primary-nav" aria-label="Hovedmeny">
      <NavigationLinks links={main} pathname={pathname} />
      <details className="project-menu" ref={ref}>
        <summary aria-current={projectActive ? "page" : undefined}>Mer</summary>
        <div className="project-menu-list">
          <NavigationLinks links={personal} pathname={pathname} />
          <NavigationLinks links={project} pathname={pathname} />
        </div>
      </details>
      <NavigationLinks links={cta} pathname={pathname} />
    </nav>
  );
}

/**
 * `<details>` åpner og lukker seg selv uten skript, men lukker seg ikke når
 * leseren trykker Escape eller et sted utenfor. Det legges på her, for både
 * mobilmenyen og «Mer».
 */
function useDismissableDetails() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const menu = ref.current;
      if (event.key !== "Escape" || !menu?.open) return;
      menu.open = false;
      // Fokus tilbake til knappen, så tastaturbrukeren ikke står igjen inne i
      // en meny som er borte.
      menu.querySelector("summary")?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      const menu = ref.current;
      if (!menu?.open || !(event.target instanceof Node) || menu.contains(event.target)) return;
      menu.open = false;
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);
  return ref;
}

function MobileNavigation() {
  const pathname = usePathname();
  return (
    <nav aria-label="Mobilmeny">
      <NavigationLinks links={primary} pathname={pathname} />
      <NavigationLinks links={personal} pathname={pathname} />
      <span className="mobile-menu-divider">Prosjektet</span>
      <NavigationLinks links={project} pathname={pathname} />
    </nav>
  );
}

/** Menyen på smale skjermer. */
export function MobileMenu() {
  const ref = useDismissableDetails();

  return (
    <details className="mobile-menu" ref={ref}>
      <summary className="header-control" role="button">Meny</summary>
      <MobileNavigation />
    </details>
  );
}
