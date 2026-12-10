// The public tuning page (/balance): the live tuning sets and how verified runs went under each. No sign-in.
import { createFileRoute } from "@tanstack/react-router";
import css from "../balance/balance.css?url";
import { MEDIAN_BAND, MIN_RUNS, TOP_BAND } from "../server/tuner";
import { Chart, type ChartSpec } from "../balance/Chart";
import { fetchQueue, fetchTuning, type SetRow } from "../balance/data";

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
const ago = (iso: string): string =>
  new Date(iso).toLocaleString("en-GB", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }) + " UTC";
const one = (v: number | null): string =>
  v == null ? "–" : (Math.round(v * 10) / 10).toString();
const NONE: ChartSpec = { labels: [], series: [], empty: "No data yet" };

export const Route = createFileRoute("/balance")({
  head: () => ({
    meta: [
      { title: "Road tuning" },
      {
        name: "description",
        content:
          "How Road tunes itself: the live coin, enemy health and house hit numbers, and how far verified runs get under each set.",
      },
      {
        name: "viewport",
        content: "width=device-width,initial-scale=1,viewport-fit=cover",
      },
    ],
    links: [{ rel: "stylesheet", href: css }],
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
          Every hour the game looks at how far verified runs get. If the typical
          run ends too early or too late, it nudges a few numbers for everyone,
          by at most 5% a day. These charts show every change.
        </p>
      </header>

      <section className="card" id="now">
        <span className="lbl">live now</span>
        {live && (
          <div className="tiles">
            <Tile
              color={C.gold}
              value={x2(live.coins)}
              label="coins per wave"
            />
            <Tile color={C.red} value={x2(live.hp)} label="enemy health" />
            <Tile color={C.blue} value={x2(live.hit)} label="house hits" />
          </div>
        )}
        <p className="note">
          {live
            ? `Set ${live.id}, live since ${date(live.created_at)}. ${live.runs} verified run${live.runs === 1 ? "" : "s"} so far` +
              (left
                ? `; the tuner judges it after ${left} more.`
                : `: typical run ends at wave ${one(live.median_wave)}, the best tenth reaches ${one(live.p90_wave)}.`)
            : "The live numbers show here once the tuning service is up."}
        </p>
      </section>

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
            {queue.waiting.length > 0 && (
              <ol id="queue">
                {queue.waiting.map((r) => (
                  <li key={r.id}>
                    <span className="who">{r.name}</span>
                    <span>{`road ${n(r.road)} · wave ${r.wave}`}</span>
                    <span className="when">{ago(r.at)}</span>
                  </li>
                ))}
              </ol>
            )}
            {queue.pending > queue.waiting.length && (
              <p className="note">{`Showing the newest ${queue.waiting.length}.`}</p>
            )}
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
          one set.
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
          The wave verified runs ended on, per set. The shaded bands are what
          the tuner aims for.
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
                      lo: MEDIAN_BAND[0],
                      hi: MEDIAN_BAND[1],
                      color: "rgba(58,58,64,.08)",
                    },
                    {
                      lo: TOP_BAND[0],
                      hi: TOP_BAND[1],
                      color: "rgba(90,164,105,.12)",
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
            ? `The wave each verified run ended on, under set ${data.shown}. A tall bar at one wave is a difficulty cliff.`
            : "The wave each verified run ended on, under the live set."}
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
                  Set {s.id}
                  <span>
                    {date(s.created_at)}
                    {s.retired_at ? "" : " · live"}
                  </span>
                </div>
                <div className="why">{s.reason || "–"}</div>
                <div className="knobs">{`coins ${x2(s.coins)} · enemy health ${x2(s.hp)} · house hits ${x2(s.hit)} · ${s.runs} runs`}</div>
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
