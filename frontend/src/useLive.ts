import { useEffect, useRef, useState } from "react";
import { api, type Telemetry } from "./api";

export type LinkState = "connecting" | "live" | "reconnecting";

export interface LiveState {
  latest: Telemetry | null;
  previous: Telemetry | null;
  /** Device delivered telemetry within its expected interval. */
  online: boolean;
  /** Dashboard <-> backend WebSocket state. */
  link: LinkState;
  /** Increments on every new telemetry message (for dependents to refresh). */
  tick: number;
  error: string | null;
}

/**
 * Initial state from REST, then live updates over WebSocket with automatic
 * reconnect. Device online/stale is re-evaluated every second, so a silent
 * device turns "offline" without needing a new message.
 */
export function useLive(): LiveState {
  const [latest, setLatest] = useState<Telemetry | null>(null);
  const [previous, setPrevious] = useState<Telemetry | null>(null);
  const [staleAfter, setStaleAfter] = useState(15000);
  const [clockSkew, setClockSkew] = useState(0); // server - browser, ms
  const [now, setNow] = useState(Date.now());
  const [link, setLink] = useState<LinkState>("connecting");
  const [tick, setTick] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const latestRef = useRef<Telemetry | null>(null);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: number | undefined;
    let ping: number | undefined;
    let closed = false;
    let backoff = 1000;

    const refresh = () =>
      api
        .latest()
        .then((r) => {
          latestRef.current = r.latest;
          setLatest(r.latest);
          setPrevious(r.previous);
          setStaleAfter(r.stale_after_ms);
          setClockSkew(Date.parse(r.server_time) - Date.now());
          setError(null);
        })
        .catch((e: Error) => setError(e.message));

    const connect = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/ws`);
      ws.onopen = () => {
        backoff = 1000;
        setLink("live");
        refresh(); // catch up on anything missed while disconnected
        ping = window.setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send("ping"), 25000);
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "telemetry") {
          const t = msg.data as Telemetry;
          setPrevious(latestRef.current);
          latestRef.current = t;
          setLatest(t);
          setTick((n) => n + 1);
        }
      };
      ws.onclose = () => {
        window.clearInterval(ping);
        if (closed) return;
        setLink("reconnecting");
        retry = window.setTimeout(connect, backoff);
        backoff = Math.min(backoff * 2, 15000);
      };
    };

    refresh();
    // Open the socket on the next tick: an immediate unmount (React StrictMode's
    // dev double-mount) then cancels the timer instead of aborting a connecting
    // socket, which browsers report as a console error.
    retry = window.setTimeout(connect, 0);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      closed = true;
      window.clearTimeout(retry);
      window.clearInterval(ping);
      window.clearInterval(clock);
      ws?.close();
    };
  }, []);

  const online = latest !== null && now + clockSkew - latest.ts <= staleAfter;
  return { latest, previous, online, link, tick, error };
}
