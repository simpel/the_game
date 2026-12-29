// The public tuning page (/engine): the live tuning sets and how verified runs went under each. No sign-in.
import { createFileRoute } from "@tanstack/react-router";
import css from "../balance/balance.css?url";
import { page } from "../app/seo";
import { MIN_RUNS, seasonEnd, WORTH_BAND } from "../server/tuner";
import { Chart, type ChartSpec } from "../balance/Chart";
import { fetchQueue, fetchTuning, type SetRow } from "../balance/data";
import { Figures, figures } from "../balance/Figures";

const C = {
  gold: "#d9a531",
  red: "#e05a47",
  blue: "#4a90b8",
  ink: "#3a3a40",
  green: "#5aa469",
};
// fixed locale and zone: the server and the browser must print the same date
const date = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const x2 = (v: number): string => `×${Number(v).toFixed(2)}`;
const n = (v: number): string => v.toLocaleString("en-GB");
const one = (v: number | null): string =>
  v == null ? "–" : (Math.round(v * 10) / 10).toString();
const seo = page(
  "/engine",
  "Road tuning",
  "How Road tunes itself: the live coin, enemy health, house hit and missile numbers, and how far verified runs get in each week.",
);
const NONE: ChartSpec = { labels: [], series: [], empty: "No data yet" };

export const Route = createFileRoute("/engine")({
  head: () => ({
    meta: [
      ...seo.meta,
      {
        name: "viewport",
        content: "width=device-width,initial-scale=1,viewport-fit=cover",
      },
    ],
    links: [...seo.links, { rel: "stylesheet", href: css }],
  }),
  loader: async () => {
    const [tuning, queue] = await Promise.all([fetchTuning(), fetchQueue()]);
    return { tuning, queue };
  },
  staleTime: 60_000,
  component: Tuning,
});

function Tile({
  color,
  value,
  label,
}: {
  color: string;
  value: string;
  label: string;
}) {
  return (
    <div className="tile">
      <b>{value}</b>
      <span>
        <i style={{ background: color }} />
        {label}
      </span>
    </div>
  );
}

function Tuning() {
  const { tuning: data, queue } = Route.useLoaderData();
  const sets = data?.sets ?? [];
  const live: SetRow | undefined =
    sets.find((s) => !s.retired_at) ?? sets[sets.length - 1];
  const labels = sets.map((s) => `#${s.id}`);
  const left = live ? Math.max(0, MIN_RUNS - live.runs) : 0;
  const top = Math.max(10, ...(data?.deaths ?? []).map((r) => r.wave));
  const count = new Map((data?.deaths ?? []).map((r) => [r.wave, r.runs]));
  return (
    <main>
      <header>
        <a className="back" href="/">
          ← Road
        </a>
        <h1>How Road tunes itself</h1>
        <p className="lede">
          A new weekly challenge starts every Monday. During the week the
          numbers are frozen, so everyone on its leaderboard plays the same
          game. When the week ends, the game looks at how far its verified runs
          got and nudges a few numbers for the next one, by at most 5%. It also
          measures what a coin spent on the house’s missiles did next to a coin
          spent on towers, and makes missiles weaker or stronger (by at most 30%)
          when that leaves {WORTH_BAND.join("–")}×. Towers, enemies and upgrades
          are sometimes changed by hand, also from one week to the next: the
          list of weeks says what. The target isn’t fixed: as players get more practised it rises, so getting
          better shows up as longer runs, until it levels off.
        </p>
      </header>

      <section className="card" id="now">
        <span className="lbl">live now</span>
        {live && (
          <div className="tiles four">
            <Tile
              color={C.gold}
              value={x2(live.coins)}
              label="coins per wave"
            />
            <Tile color={C.red} value={x2(live.hp)} label="enemy health" />
            <Tile color={C.blue} value={x2(live.hit)} label="house hits" />
            <Tile color={C.ink} value={x2(live.guard)} label="missile power" />
          </div>
        )}
        <p className="note">
          {live
            ? `Week ${live.id}, since ${date(live.created_at)}, ends ${date(seasonEnd(new Date(live.created_at)).toISOString())}. ` +
              `${live.runs} verified run${live.runs === 1 ? "" : "s"} so far; the typical run ends at wave ${one(live.median_wave)}, the best tenth reaches ${one(live.p90_wave)}. ` +
              `Its players have ${one(data?.practice ?? 0)} verified runs each (median), so the target is a typical run ending at wave ${live.target.median.join("–")} and a best tenth reaching ${live.target.top.join("–")}.` +
              (left ? ` The numbers change only with ${MIN_RUNS} runs or more in a week: ${left} to go.` : "")
            : "The live numbers show here once the tuning service is up."}
        </p>
      </section>

      {sets.length > 0 && (
        <section className="card">
          <span className="lbl">every figure</span>
          <h2>What moves, and how</h2>
          <p className="note">
            Each number in the live week, with the change since the week
            before. Tap one to see it over time.
          </p>
          <Figures
            sets={sets}
            groups={figures(sets, C)}
          />
        </section>
      )}

      <section className="card">
        <span className="lbl">games played</span>
        {queue ? (
          <>
            <div className="tiles">
              <Tile color={C.ink} value={n(queue.total)} label="all time" />
              <Tile color={C.green} value={n(queue.ok)} label="verified" />
              <Tile
                color={C.gold}
                value={n(queue.pending)}
                label="not yet checked"
              />
            </div>
            <p className="note">
              {`Every posted run is replayed on the server before it counts. ${queue.rejected ? `${n(queue.rejected)} didn't replay and stay off the board.` : "None have failed the replay."}`}
            </p>
          </>
        ) : (
          <p className="note">Couldn't load the run counts just now.</p>
        )}
      </section>

      <section className="card">
        <span className="lbl">the numbers</span>
        <h2>Knobs over time</h2>
        <p className="note">
          Multipliers on the hand-tuned game. 1 is the original; each step is
          one week.
        </p>
        <Chart
          spec={
            data
              ? {
                  labels,
                  series: [
                    {
                      name: "Coins per wave",
                      color: C.gold,
                      values: sets.map((s) => s.coins),
                      step: true,
                    },
                    {
                      name: "Enemy health",
                      color: C.red,
                      values: sets.map((s) => s.hp),
                      step: true,
                    },
                    {
                      name: "House hits",
                      color: C.blue,
                      values: sets.map((s) => s.hit),
                      step: true,
                    },
                    {
                      name: "Missile power",
                      color: C.ink,
                      values: sets.map((s) => s.guard),
                      step: true,
                    },
                  ],
                  bands: [
                    { lo: 0.995, hi: 1.005, color: "rgba(58,58,64,.18)" },
                  ],
                  yFrom: 0.8,
                  yTo: 1.2,
                  format: (v) => v.toFixed(2),
                }
              : NONE
          }
        />
      </section>

      <section className="card">
        <span className="lbl">the result</span>
        <h2>How far runs get</h2>
        <p className="note">
          The wave verified runs ended on, per week. The shaded bands are what
          the tuner aimed for in each; they rise as players get more practised.
        </p>
        <Chart
          spec={
            data
              ? {
                  labels,
                  series: [
                    {
                      name: "Typical run (median)",
                      color: C.ink,
                      values: sets.map((s) => s.median_wave),
                    },
                    {
                      name: "Best tenth (90th percentile)",
                      color: C.green,
                      values: sets.map((s) => s.p90_wave),
                    },
                  ],
                  bands: [
                    {
                      lo: 0,
                      hi: 0,
                      color: "rgba(58,58,64,.08)",
                      steps: sets.map((s) => ({ lo: s.target.median[0], hi: s.target.median[1] })),
                    },
                    {
                      lo: 0,
                      hi: 0,
                      color: "rgba(90,164,105,.12)",
                      steps: sets.map((s) => ({ lo: s.target.top[0], hi: s.target.top[1] })),
                    },
                  ],
                  yFrom: 0,
                  format: (v) => String(Math.round(v)),
                  empty: "No verified runs yet",
                }
              : NONE
          }
        />
      </section>

      <section className="card">
        <span className="lbl">the spread</span>
        <h2>Where runs end</h2>
        <p className="note">
          {data?.shown != null
            ? `The wave each verified run ended on in week ${data.shown}. A tall bar at one wave is a difficulty cliff.`
            : "The wave each verified run ended on in the live week."}
        </p>
        <Chart
          spec={
            data
              ? {
                  labels: Array.from({ length: top }, (_, i) => String(i + 1)),
                  series: [
                    {
                      name: "Runs",
                      color: C.gold,
                      values: Array.from(
                        { length: top },
                        (_, i) => count.get(i + 1) ?? 0,
                      ),
                      bars: true,
                    },
                  ],
                  yTo: 4,
                  format: (v) => String(Math.round(v)),
                  empty: "No verified runs yet",
                }
              : NONE
          }
        />
      </section>

      <section className="card">
        <span className="lbl">changelog</span>
        <h2>Every change, and why</h2>
        <ol id="log">
          {sets.length ? (
            [...sets].reverse().map((s) => (
              <li key={s.id}>
                <div className="head">
                  Week {s.id}
                  <span>
                    {date(s.created_at)}
                    {s.retired_at ? "" : " · live"}
                  </span>
                </div>
                <div className="why">{s.reason.replace("New season", "New week").replace("last season", "last week") || "–"}</div>
                <div className="knobs">{`coins ${x2(s.coins)} · enemy health ${x2(s.hp)} · house hits ${x2(s.hit)} · missiles ${x2(s.guard)} · ${s.runs} runs`}</div>
              </li>
            ))
          ) : (
            <li>
              <div className="why">No changes yet.</div>
            </li>
          )}
        </ol>
      </section>

      <p className="foot">
        {data
          ? `Updated ${new Date(data.at).toUTCString().replace(" GMT", " UTC")}`
          : "Couldn't load the stats just now. Try again in a minute."}
      </p>
    </main>
  );
}
