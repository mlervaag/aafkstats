import React, { type ReactNode } from "react";
import { ImageResponse } from "next/og";
import { ogFonts } from "./fonts";

/**
 * Byggeklossene i delingsbildene.
 *
 * Et delingsbilde er det første mange ser av arkivet: et kort i en feed eller en
 * chat, ofte på størrelse med et frimerke. Det skal derfor si én ting tydelig
 * (hvem, hvilken sesong, hvilken kamp) og vise ekte innhold fra siden, ikke en
 * generell plakat. Uttrykket følger nettstedet: papirflate, seriff i
 * overskriften, hårstreker i stedet for bokser, oransje som aksent.
 *
 * ## Ukjent er ikke null
 *
 * Arkivet vet mye om noen år og lite om andre. Lagoppstillinger finnes fra
 * rundt 1982, kort fra 2010 og målgivende fra 2013. Et bilde som viser «0 mål»
 * for en spiller fra 1965, sier noe arkivet ikke vet. Klossene her tar derfor
 * `null` som «vis ikke», og et nøkkeltall som er ukjent, faller bort i stedet
 * for å stå som null.
 */

export const OG_SIZE = { width: 1200, height: 630 };

export const OG = {
  paper: "#f7f2e9",
  surface: "#fffcf8",
  ink: "#16130f",
  muted: "#6b6259",
  faint: "#a59c90",
  line: "#ddd5c9",
  accent: "#bf4300",
  accentBright: "#e2570f",
  accentSoft: "#fbe8dc",
  win: "#1f7a4d",
  draw: "#8a7c66",
  loss: "#b3341f",
};

export const SERIF = "Serif";
export const SANS = "Sans";

/**
 * Tegner et bilde med arkivets skrifter.
 *
 * Next sender bildene som uforanderlige i et år. Det holder her, fordi arkivet
 * bygges inn i hver utrulling: tallene endres bare med en ny utrulling, og
 * Vercels mellomlager gjelder én utrulling om gangen.
 */
export function renderOg(element: React.ReactElement): ImageResponse {
  return new ImageResponse(element, { ...OG_SIZE, fonts: ogFonts() });
}

/** Volutten fra navnetrekket på nettstedet, i samme strek. */
function JugendMark({ size = 34, color = OG.accent }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <g fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round">
        <path d="M4 21C4 12 9 5 17 5" />
        <path d="M17 5a5.5 5.5 0 1 1-5.5 5.5a3 3 0 1 0 3-3" />
      </g>
    </svg>
  );
}

/**
 * Rammen rundt hvert bilde: navnetrekk og sidetype øverst, adressen nederst,
 * og en oransje kant som gjør kortet gjenkjennelig i en feed.
 */
export function OgFrame({
  kind,
  path,
  children,
}: {
  /** Sidetypen, med versaler: «SPILLER», «SESONG». */
  kind: string;
  /** Stien til siden, f.eks. `/sesong/2007`. Vises som adresse nederst. */
  path?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: OG.paper,
        color: OG.ink,
        fontFamily: SANS,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "44px 72px 0" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <JugendMark />
            <span style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 30, letterSpacing: "-0.01em" }}>
              AaFK
              <span style={{ color: OG.accent }}>-arkivet</span>
            </span>
          </div>
          <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "0.14em", color: OG.muted }}>{kind}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, marginTop: 30 }}>{children}</div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: `1px solid ${OG.line}`,
            padding: "18px 0 20px",
            fontSize: 21,
            fontWeight: 500,
            color: OG.muted,
          }}
        >
          <span>{`aafkarkivet.no${path && path !== "/" ? path : ""}`}</span>
          <span>Uoffisielt og åpent supporterarkiv</span>
        </div>
      </div>
      <div style={{ display: "flex", height: 12, background: OG.accentBright }} />
    </div>
  );
}

/**
 * Skriftstørrelse til en overskrift, ut fra lengden.
 *
 * Bildegeneratoren bryter linjer, men krymper ikke tekst. Et langt navn i full
 * størrelse går over tre linjer og skyver tallene ut av bildet.
 */
export function headlineSize(text: string, max = 104): number {
  const n = text.length;
  if (n <= 12) return max;
  if (n <= 18) return Math.round(max * 0.86);
  if (n <= 24) return Math.round(max * 0.74);
  if (n <= 32) return Math.round(max * 0.62);
  if (n <= 44) return Math.round(max * 0.52);
  return Math.round(max * 0.44);
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 26, fontWeight: 500, color: OG.muted }}>
      <div style={{ width: 36, height: 4, background: OG.accent }} />
      <span>{children}</span>
    </div>
  );
}

export function Headline({ children, size }: { children: ReactNode; size: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "baseline",
        marginTop: 10,
        fontFamily: SERIF,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1.02,
        letterSpacing: "-0.02em",
      }}
    >
      {children}
    </div>
  );
}

export interface OgStat {
  label: string;
  value: string | number;
  /** Liten tekst under tallet, f.eks. «fra 1982». */
  note?: string | null;
}

/**
 * Nøkkeltall på rad, skilt med hårstreker.
 *
 * Tar bare med tall som finnes. Kallene sender `null` for det arkivet ikke vet,
 * og da står det ingenting, ikke en null.
 */
export function StatRow({ stats }: { stats: Array<OgStat | null | undefined | false> }) {
  const shown = stats.filter((stat): stat is OgStat => Boolean(stat));
  if (shown.length === 0) return null;
  const valueSize = shown.length >= 5 ? 50 : 58;
  return (
    <div style={{ display: "flex", width: "100%" }}>
      {shown.map((stat, index) => (
        <div
          key={stat.label}
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            paddingLeft: index === 0 ? 0 : 26,
            borderLeft: index === 0 ? "none" : `1px solid ${OG.line}`,
          }}
        >
          <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "0.1em", color: OG.muted }}>
            {stat.label.toUpperCase()}
          </span>
          <span style={{ marginTop: 6, fontSize: valueSize, fontWeight: 700, lineHeight: 1, letterSpacing: "-0.02em" }}>
            {String(stat.value)}
          </span>
          {stat.note ? (
            <span style={{ marginTop: 8, fontSize: 16, fontWeight: 500, color: OG.muted }}>{stat.note}</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** «S-str»/«T-str»: uavgjort, avgjort på straffer. Tegnes som åpen rute i vinnerens farge, som merket på sidene. */
export type ResultMark = "S" | "U" | "T" | "S-str" | "T-str" | "upcoming";

const RESULT_COLOR: Record<ResultMark, string> = {
  S: OG.win,
  U: OG.draw,
  T: OG.loss,
  "S-str": "transparent",
  "T-str": "transparent",
  upcoming: "transparent",
};

const RESULT_BORDER: Partial<Record<ResultMark, string>> = {
  "S-str": OG.win,
  "T-str": OG.loss,
  upcoming: OG.line,
};

/**
 * Kampene i rekkefølge, én rute per kamp: grønn seier, grå uavgjort, rød tap.
 *
 * Det er sesongens forløp på ett blikk, og det er noe en tabell ikke viser: en
 * sterk høst etter en svak vår, eller en rekke uten seier. Kamper som ikke er
 * spilt ennå står som tomme ruter, så en sesong som pågår ser uferdig ut.
 */
export function ResultStrip({ results, width = 1056 }: { results: ResultMark[]; width?: number }) {
  if (results.length === 0) return null;
  const gap = results.length > 40 ? 3 : 5;
  const cell = Math.max(8, Math.min(34, Math.floor((width - gap * (results.length - 1)) / results.length)));
  return (
    <div style={{ display: "flex", gap }}>
      {results.map((mark, index) => (
        <div
          key={index}
          style={{
            width: cell,
            height: Math.max(cell, 26),
            borderRadius: 3,
            background: RESULT_COLOR[mark],
            border: RESULT_BORDER[mark] ? `${mark === "upcoming" ? 2 : 3}px solid ${RESULT_BORDER[mark]}` : "none",
          }}
        />
      ))}
    </div>
  );
}

export interface CareerBar {
  season: number;
  /** Kamper den sesongen. `null` når arkivet ikke har lagoppstillinger for året. */
  value: number | null;
}

/**
 * Karrieren som søyler, én per sesong fra første til siste.
 *
 * Et år uten kamper står som en strek ved grunnlinja, så et opphold synes. Et år
 * arkivet ikke har lagoppstillinger for, står ikke som null: det får en
 * stiplet ramme, fordi null kamper og ukjent er to forskjellige svar.
 */
export function CareerStrip({ bars, height = 96, width = 1056 }: { bars: CareerBar[]; height?: number; width?: number }) {
  if (bars.length === 0) return null;
  const max = Math.max(1, ...bars.map((bar) => bar.value ?? 0));
  const gap = bars.length > 24 ? 4 : 6;
  const barWidth = Math.max(6, Math.min(56, Math.floor((width - gap * (bars.length - 1)) / bars.length)));
  const first = bars[0]!.season;
  const last = bars.at(-1)!.season;
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap, height }}>
        {bars.map((bar) => {
          if (bar.value === null) {
            return (
              <div
                key={bar.season}
                style={{ width: barWidth, height: Math.round(height * 0.5), border: `2px dashed ${OG.line}`, borderRadius: 2 }}
              />
            );
          }
          const h = bar.value === 0 ? 3 : Math.max(8, Math.round((bar.value / max) * height));
          return (
            <div
              key={bar.season}
              style={{ width: barWidth, height: h, background: bar.value === 0 ? OG.line : OG.accentBright, borderRadius: 2 }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 18, fontWeight: 500, color: OG.muted }}>
        <span>{first}</span>
        {last !== first ? <span>{last}</span> : null}
      </div>
    </div>
  );
}

/** Et merke med tekst, til plassering eller resultat. Kantet, ikke en pille. */
export function Badge({ children, color = OG.accent }: { children: ReactNode; color?: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        padding: "8px 18px",
        borderRadius: 6,
        border: `2px solid ${color}`,
        color,
        fontSize: 28,
        fontWeight: 700,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {children}
    </div>
  );
}
