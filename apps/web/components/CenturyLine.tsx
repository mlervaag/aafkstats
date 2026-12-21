import type { ClubHistory, HistoryYear } from "@/lib/club-history";
import styles from "./CenturyLine.module.css";

/**
 * Hundreårslinja: hele klubbhistorien på én flate.
 *
 * ## Hva den viser som grafen på /sesonger ikke gjør
 *
 * «Opp og ned i seriesystemet» følger plasseringen sesong for sesong fra 1950.
 * Her er målestokken hele klubbens levetid, fra stiftelsen i 1914, og
 * plasseringen innenfor nivået er tatt bort med vilje: på 113 år er det
 * nivåskiftene, kapitlene, cupløpene og banene som er historien. Det som
 * skjedde før seriesystemet, står også her: kretsmesterskapene fra NFFs
 * årbøker, der linja ellers ville begynt med et tomrom.
 *
 * ## To tegninger, ikke én som skaleres
 *
 * 113 år på 360 piksler gir tre piksler per år og tekst ingen kan lese. På
 * smal skjerm snus derfor aksen: årene går nedover, som resten av siden, og
 * hvert år får seks piksler i høyden. Begge tegnes fra de samme feltene
 * («lanes»), så de kan ikke vise forskjellige ting.
 *
 * Hvert år er en lenke til sesongsiden, med en tittel som sier hva året var. År
 * uten sesongside har tittelen, men ingen lenke.
 */

type Orientation = "horizontal" | "vertical";

interface Lane { key: string; label: string; from: number; to: number }

interface Geometry {
  width: number;
  height: number;
  /** Start og slutt på tidsaksen, i piksler. */
  t0: number;
  t1: number;
  lanes: Record<string, Lane>;
}

const TIER_LABEL: Record<number, string> = { 1: "Øverste nivå", 2: "Nivå 2", 3: "Nivå 3" };
const CUP_LABEL: Record<NonNullable<HistoryYear["cup"]>, string> = {
  won: "vant NM",
  final: "NM-finale",
  semi_final: "semifinale i NM",
  quarter_final: "kvartfinale i NM",
};

function geometry(orientation: Orientation, years: number): Geometry {
  if (orientation === "horizontal") {
    const lanes: Lane[] = [
      { key: "era", label: "", from: 0, to: 24 },
      { key: "cup", label: "NM", from: 30, to: 54 },
      { key: "t1", label: "Øverste nivå", from: 58, to: 92 },
      { key: "t2", label: "Nivå 2", from: 92, to: 126 },
      { key: "t3", label: "Nivå 3", from: 126, to: 160 },
      { key: "krets", label: "Kretsmester", from: 166, to: 188 },
      { key: "ground", label: "Hjemmebane", from: 196, to: 222 },
    ];
    return { width: 1100, height: 246, t0: 104, t1: 1096, lanes: Object.fromEntries(lanes.map((l) => [l.key, l])) };
  }
  const lanes: Lane[] = [
    { key: "era", label: "", from: 0, to: 40 },
    { key: "cup", label: "NM", from: 44, to: 70 },
    { key: "t1", label: "Øverst", from: 74, to: 128 },
    { key: "t2", label: "Nivå 2", from: 128, to: 182 },
    { key: "t3", label: "Nivå 3", from: 182, to: 236 },
    { key: "krets", label: "Krets", from: 240, to: 272 },
    { key: "ground", label: "Bane", from: 278, to: 358 },
  ];
  const t0 = 34;
  return { width: 360, height: t0 + years * 6 + 4, t0, t1: t0 + years * 6, lanes: Object.fromEntries(lanes.map((l) => [l.key, l])) };
}

export function CenturyLine({ history }: { history: ClubHistory }) {
  return (
    <figure className={styles.figure}>
      <Drawing history={history} orientation="horizontal" />
      <Drawing history={history} orientation="vertical" />
      <figcaption className={styles.legend}>
        <span><Leaf filled /> Vant NM</span>
        <span><Leaf /> Semifinale</span>
        <span><i className={styles.dot} /> Kvartfinale</span>
        <span><i className={styles.square} /> Kretsmester</span>
        <span className={styles.legendNote}>
          Linja er serienivået. Arkivet har serieplassering fra 1947–48; før det var krets og NM det som gjaldt. Trykk på et år for å åpne sesongen.
        </span>
      </figcaption>
    </figure>
  );
}

function Leaf({ filled = false }: { filled?: boolean }) {
  return (
    <svg className={styles.legendLeaf} viewBox="-6 -8 12 16" aria-hidden="true">
      <path d={LEAF} className={filled ? styles.leafFilled : styles.leafOpen} />
    </svg>
  );
}

/** Bladet fra jugendlinja i bunnteksten, brukt som merke for cupløpene. */
const LEAF = "M0 -7c4.2 3.6 4.2 10.4 0 14c-4.2 -3.6 -4.2 -10.4 0 -14Z";

function Drawing({ history, orientation }: { history: ClubHistory; orientation: Orientation }) {
  const { years, firstYear, lastYear } = history;
  const n = lastYear - firstYear + 1;
  const g = geometry(orientation, n);
  const step = (g.t1 - g.t0) / n;
  const horizontal = orientation === "horizontal";
  const at = (year: number) => g.t0 + (year - firstYear) * step;
  /** Rektangel fra år til år (eksklusivt) i et felt, uansett retning. */
  const box = (from: number, to: number, lane: Lane) => horizontal
    ? { x: at(from), y: lane.from, width: at(to) - at(from), height: lane.to - lane.from }
    : { x: lane.from, y: at(from), width: lane.to - lane.from, height: at(to) - at(from) };
  const point = (year: number, lane: Lane) => {
    const t = at(year) + step / 2;
    const c = (lane.from + lane.to) / 2;
    return horizontal ? { x: t, y: c } : { x: c, y: t };
  };
  const tierLane = (tier: number) => g.lanes[`t${tier}`]!;

  // Serielinja som trapp: en strek gjennom hvert år på nivåets midtlinje, og
  // loddrette sprang der nivået skifter. Brudd der arkivet mangler nivå.
  const path: string[] = [];
  let previous: HistoryYear | null = null;
  for (const y of years) {
    if (y.tier === null) { previous = null; continue; }
    const lane = tierLane(y.tier);
    const c = (lane.from + lane.to) / 2;
    const a = at(y.year);
    const b = at(y.year + 1);
    if (horizontal) {
      path.push(previous ? `L${a.toFixed(1)} ${c}` : `M${a.toFixed(1)} ${c}`, `L${b.toFixed(1)} ${c}`);
    } else {
      path.push(previous ? `L${c} ${a.toFixed(1)}` : `M${c} ${a.toFixed(1)}`, `L${c} ${b.toFixed(1)}`);
    }
    previous = y;
  }

  const firstTier = years.find((y) => y.tier !== null)?.year ?? lastYear;
  const kretsYears = new Set(history.kretsmester.map((k) => k.year));
  const tiers = [1, 2, 3];
  const ticks = years.filter((y) => y.year % (horizontal ? 10 : 10) === 0).map((y) => y.year);
  const title = `AaFK ${firstYear}–${lastYear}: serienivå, NM, kretsmesterskap og hjemmebaner år for år`;

  return (
    <svg
      className={horizontal ? styles.horizontal : styles.vertical}
      viewBox={`0 0 ${g.width} ${g.height}`}
      role="img"
      aria-label={title}
    >
      {/* Nivåbåndene. Øverste nivå har aksentfargen svakt, som på /sesonger. */}
      {tiers.map((tier) => (
        <rect key={tier} {...box(firstYear, lastYear + 1, tierLane(tier))} className={tier === 1 ? styles.bandTop : tier === 2 ? styles.band : styles.bandAlt} />
      ))}
      {/* Før seriesystemet: båndene er tomme, og det sies med ord. */}
      {(() => {
        const r = box(firstYear, firstTier, { key: "", label: "", from: tierLane(1).from, to: tierLane(3).to });
        return (
          <g>
            <rect {...r} className={styles.before} />
            {horizontal ? (
              <text x={r.x + r.width / 2} y={r.y + r.height / 2} className={styles.beforeText} textAnchor="middle" dominantBaseline="middle">
                Ingen nasjonal serie i arkivet før 1947–48
              </text>
            ) : (
              <text x={r.x + r.width / 2} y={r.y + r.height / 2} className={styles.beforeText} textAnchor="middle" dominantBaseline="middle">
                Ingen nasjonal serie før 1947–48
              </text>
            )}
          </g>
        );
      })()}

      {/* Kapitlene: en hårstrek ved hvert skille, årstall som lenke til kapitlet. */}
      {history.eras.map((era, i) => {
        const r = box(era.from, era.to + 1, g.lanes.era!);
        const full = box(era.from, era.from, { key: "", label: "", from: g.lanes.era!.from, to: g.lanes.ground!.to });
        const label = era.to >= lastYear ? `${era.from}–` : `${era.from}–${String(era.to).slice(2)}`;
        return (
          <a key={era.id} href={`#${era.id}`} className={styles.eraLink}>
            {i > 0 && (horizontal
              ? <line x1={full.x} x2={full.x} y1={g.lanes.era!.from} y2={g.lanes.ground!.to} className={styles.eraRule} />
              : <line y1={full.y} y2={full.y} x1={g.lanes.era!.from} x2={g.lanes.ground!.to} className={styles.eraRule} />)}
            <rect {...r} className={styles.hit} />
            {horizontal
              ? <text x={r.x + 6} y={r.y + 16} className={styles.eraText}>{label}</text>
              : <text x={r.x + 2} y={r.y + 12} className={styles.eraText}>{label}</text>}
          </a>
        );
      })}

      {/* Hjemmebanene som en linjal langs bunnen (eller siden). */}
      {history.grounds.map((ground, i) => {
        const to = (ground.to ?? lastYear) + 1;
        const r = box(ground.from, to, g.lanes.ground!);
        const short = ground.name.replace(/ (Stadion|stadion)$/, "");
        return (
          <a key={`${ground.id}-${ground.from}`} href={`/hjemmebaner#${ground.id}`}>
            <rect {...r} className={i % 2 === 0 ? styles.ground : styles.groundAlt} />
            {horizontal
              ? <text x={r.x + 6} y={r.y + r.height / 2} dominantBaseline="middle" className={styles.groundText}>{short}</text>
              : <text x={r.x + r.width / 2} y={r.y + r.height / 2} textAnchor="middle" dominantBaseline="middle" className={styles.groundText} transform={`rotate(-90 ${r.x + r.width / 2} ${r.y + r.height / 2})`}>{short}</text>}
          </a>
        );
      })}

      {/* Feltnavn. */}
      {Object.values(g.lanes).filter((l) => l.label).map((lane) => horizontal
        ? <text key={lane.key} x={0} y={(lane.from + lane.to) / 2} dominantBaseline="middle" className={styles.laneText}>{lane.label}</text>
        : <text key={lane.key} x={(lane.from + lane.to) / 2} y={g.t0 - 10} textAnchor="middle" className={styles.laneText}>{lane.label}</text>)}

      {/* Tiår. */}
      {ticks.map((year) => horizontal ? (
        <g key={year}>
          <line x1={at(year)} x2={at(year)} y1={g.lanes.ground!.to} y2={g.lanes.ground!.to + 5} className={styles.tick} />
          <text x={at(year)} y={g.lanes.ground!.to + 18} textAnchor="middle" className={styles.tickText}>{year}</text>
        </g>
      ) : (
        <line key={year} x1={g.lanes.cup!.from} x2={g.lanes.krets!.to} y1={at(year)} y2={at(year)} className={styles.decade} />
      ))}

      <path d={path.join("")} className={styles.line} />

      {/* Cupløpene og kretsmesterskapene. */}
      {years.map((y) => {
        const marks = [];
        if (y.cup) {
          const p = point(y.year, g.lanes.cup!);
          marks.push(y.cup === "quarter_final"
            ? <circle key="c" cx={p.x} cy={p.y} r={2.2} className={styles.qf} />
            : <path key="c" d={LEAF} transform={`translate(${p.x} ${p.y}) scale(${horizontal ? 1.25 : 1.1})`} className={y.cup === "won" ? styles.leafFilled : styles.leafOpen} />);
        }
        if (kretsYears.has(y.year)) {
          const p = point(y.year, g.lanes.krets!);
          const s = Math.min(step - 1.5, 5);
          marks.push(<rect key="k" x={p.x - s / 2} y={p.y - s / 2} width={s} height={s} className={styles.krets} />);
        }
        return marks.length ? <g key={y.year}>{marks}</g> : null;
      })}

      {/* Ett treffområde per år, over alt annet, med en tittel som sier hva året var. */}
      {years.map((y) => {
        const r = box(y.year, y.year + 1, { key: "", label: "", from: g.lanes.cup!.from, to: g.lanes.krets!.to });
        const area = (
          <>
            <title>{describe(y, kretsYears.has(y.year))}</title>
            <rect {...r} />
          </>
        );
        return y.hasPage
          ? <a key={y.year} href={`/sesong/${y.year}`} className={styles.year}>{area}</a>
          : <g key={y.year} className={styles.year}>{area}</g>;
      })}

      {/* Smal skjerm: tiårene står i kapittelkolonnen, så lenge de ikke kolliderer med et kapittelskille. */}
      {!horizontal && ticks
        .filter((year) => !history.eras.some((era) => Math.abs(era.from - year) < 4))
        .map((year) => (
          <text key={`l${year}`} x={2} y={at(year) + 3} className={styles.tickText}>{year}</text>
        ))}
    </svg>
  );
}

function describe(y: HistoryYear, krets: boolean): string {
  const parts: string[] = [];
  if (y.tier !== null && y.league) {
    const place = y.position ? `${y.position}. plass${y.inProgress ? " så langt" : ""}` : "";
    parts.push(`${y.league} (${TIER_LABEL[y.tier] ?? `nivå ${y.tier}`})${place ? `, ${place}` : ""}`);
  }
  if (y.promoted) parts.push("opprykk");
  if (y.relegated) parts.push("nedrykk");
  if (y.cup) parts.push(CUP_LABEL[y.cup]);
  if (krets) parts.push("kretsmester");
  if (parts.length === 0) parts.push(y.matches ? `${y.matches} kamper i arkivet` : "ingen kamper i arkivet");
  return `${y.year}: ${parts.join(", ")}`;
}
