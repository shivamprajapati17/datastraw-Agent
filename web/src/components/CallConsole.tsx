"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, sanitizeSettings } from "@/lib/settings";
import type { CallScore, HandoffCard, OrderRecord, TranscriptTurn, VoiceSettings } from "@/lib/types";
import { VoiceControls } from "./VoiceControls";
import { TestHelper } from "./TestHelper";

type CallUiStatus =
  | "Idle"
  | "Connecting"
  | "Waking"
  | "Listening"
  | "Thinking"
  | "Speaking"
  | "Reconnecting"
  | "Ended"
  | "Error";

const STATUS_META: Record<CallUiStatus, { dot: string; label: string }> = {
  Idle: { dot: "bg-[#4a4a4a]", label: "Idle" },
  Connecting: { dot: "bg-[#e61919] animate-pulse", label: "Connecting…" },
  Waking: { dot: "bg-[#e61919] animate-pulse", label: "Waking Aria up…" },
  Listening: { dot: "bg-[#050505] animate-pulse", label: "Listening" },
  Thinking: { dot: "bg-[#4a4a4a] animate-pulse", label: "Thinking" },
  Speaking: { dot: "bg-[#050505]", label: "Speaking" },
  Reconnecting: { dot: "bg-[#e61919] animate-pulse", label: "Reconnecting…" },
  Ended: { dot: "bg-[#4a4a4a]", label: "Call ended" },
  Error: { dot: "bg-[#e61919]", label: "Error" },
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function CallConsole() {
  const [settings, setSettings] = useState<VoiceSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [status, setStatus] = useState<CallUiStatus>("Idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [callId, setCallId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [activeOrder, setActiveOrder] = useState<Record<string, unknown> | null>(null);
  const [handoff, setHandoff] = useState<HandoffCard | null>(null);
  const [lastScore, setLastScore] = useState<CallScore | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const roomRef = useRef<Room | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const wakeTimerRef = useRef<number | null>(null);
  const unavailableTimerRef = useRef<number | null>(null);
  const rpcDebounceRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const clearTimers = useCallback(() => {
    if (wakeTimerRef.current) window.clearTimeout(wakeTimerRef.current);
    if (unavailableTimerRef.current) window.clearTimeout(unavailableTimerRef.current);
    wakeTimerRef.current = null;
    unavailableTimerRef.current = null;
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const resp = await fetch("/api/orders", { cache: "no-store" });
      const data = (await resp.json()) as { orders?: OrderRecord[]; error?: string };
      if (!resp.ok) throw new Error(data.error || "Could not load orders");
      setOrders(data.orders || []);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : "Could not load orders");
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        setSettings(sanitizeSettings(JSON.parse(raw)));
      }
    } catch {
      setSettings(DEFAULT_SETTINGS);
    } finally {
      setHydrated(true);
    }
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  useEffect(() => {
    return () => {
      clearTimers();
      roomRef.current?.disconnect();
    };
  }, [clearTimers]);

  const sendLiveSettings = useCallback((next: VoiceSettings) => {
    const room = roomRef.current;
    if (!room || room.state !== ConnectionState.Connected) return;
    const agentParticipant = Array.from(room.remoteParticipants.values())[0];
    if (!agentParticipant) return;

    if (rpcDebounceRef.current) window.clearTimeout(rpcDebounceRef.current);
    rpcDebounceRef.current = window.setTimeout(async () => {
      try {
        await room.localParticipant.performRpc({
          destinationIdentity: agentParticipant.identity,
          method: "update_settings",
          payload: JSON.stringify(next),
        });
      } catch {
        // Agent may be disconnecting; settings still persist locally for the next call.
      }
    }, 250);
  }, []);

  const handleSettingsChange = (next: VoiceSettings) => {
    const clean = sanitizeSettings(next);
    setSettings(clean);
    if (hydrated) {
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
      } catch {
        // Ignore storage quota errors
      }
    }
    sendLiveSettings(clean);
    showToast("Applies from next reply");
  };

  const handleResetSettings = () => {
    handleSettingsChange(DEFAULT_SETTINGS);
  };

  const handleResetData = async () => {
    setResetting(true);
    setOrdersError(null);
    try {
      const resp = await fetch("/api/reset", { method: "POST" });
      const data = (await resp.json()) as { orders?: OrderRecord[]; error?: string };
      if (!resp.ok) throw new Error(data.error || "Failed to reset demo data");
      setOrders(data.orders || []);
      setActiveOrder(null);
      setHandoff(null);
      showToast("Demo orders reset");
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : "Failed to reset demo data");
    } finally {
      setResetting(false);
    }
  };

  const endCall = useCallback(async () => {
    clearTimers();
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      await room.disconnect();
    }
    setStatus((prev) => (prev === "Idle" || prev === "Error" ? prev : "Ended"));
  }, [clearTimers]);

  const startCall = async () => {
    setErrorMsg(null);
    setTranscript([]);
    setActiveOrder(null);
    setHandoff(null);
    setLastScore(null);
    setCallId(null);
    setStatus("Connecting");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setErrorMsg("Allow microphone access and retry.");
      setStatus("Error");
      return;
    }

    try {
      const resp = await fetch("/api/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      const data = (await resp.json()) as { token?: string; url?: string; error?: string };
      if (!resp.ok || !data.token || !data.url) {
        throw new Error(data.error || "Could not create a call session.");
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && audioElRef.current) {
          track.attach(audioElRef.current);
        }
      });

      room.on(RoomEvent.ParticipantConnected, () => {
        clearTimers();
        setStatus("Listening");
      });

      room.on(RoomEvent.Reconnecting, () => setStatus("Reconnecting"));
      room.on(RoomEvent.Reconnected, () => setStatus("Listening"));

      room.on(RoomEvent.Disconnected, () => {
        clearTimers();
        setStatus((prev) => (prev === "Error" ? "Error" : "Ended"));
        void loadOrders();
      });

      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== "ui") return;
        try {
          const msg = JSON.parse(new TextDecoder().decode(payload)) as {
            type: string;
            data: Record<string, unknown>;
          };

          if (msg.type === "call_started") {
            clearTimers();
            setCallId(String(msg.data.call_id || ""));
            setStatus("Listening");
          } else if (msg.type === "turn") {
            const role = msg.data.role === "user" ? "user" : "assistant";
            const text = String(msg.data.text || "");
            const latency =
              typeof msg.data.latency_ms === "number" ? msg.data.latency_ms : null;
            if (text) {
              setTranscript((prev) => [
                ...prev,
                { role, text, at: new Date().toISOString(), latency_ms: latency },
              ]);
              setStatus(role === "user" ? "Thinking" : "Listening");
            }
          } else if (msg.type === "order_updated") {
            setActiveOrder(msg.data);
            void loadOrders();
          } else if (msg.type === "handoff") {
            setHandoff(msg.data as unknown as HandoffCard);
          } else if (msg.type === "call_ended") {
            if (msg.data.call_id) setCallId(String(msg.data.call_id));
            if (msg.data.score) setLastScore(msg.data.score as CallScore);
            setStatus("Ended");
            void loadOrders();
          } else if (msg.type === "error") {
            setErrorMsg(
              `${msg.data.component ? `${String(msg.data.component)}: ` : ""}${String(msg.data.message || "Call error")}`,
            );
          }
        } catch {
          // Ignore malformed UI packets
        }
      });

      await room.connect(data.url, data.token);
      await room.localParticipant.setMicrophoneEnabled(true);

      wakeTimerRef.current = window.setTimeout(() => {
        setStatus((prev) => (prev === "Connecting" ? "Waking" : prev));
      }, 8_000);

      unavailableTimerRef.current = window.setTimeout(() => {
        setStatus((prev) => {
          if (prev === "Connecting" || prev === "Waking") {
            setErrorMsg("Aria is unavailable right now. Please retry.");
            void room.disconnect();
            return "Error";
          }
          return prev;
        });
      }, 25_000);
    } catch (err) {
      clearTimers();
      setErrorMsg(err instanceof Error ? err.message : "Could not start the call.");
      setStatus("Error");
    }
  };

  const inCall =
    status === "Connecting" ||
    status === "Waking" ||
    status === "Listening" ||
    status === "Thinking" ||
    status === "Speaking" ||
    status === "Reconnecting";

  const meta = STATUS_META[status];

  return (
    <div className="space-y-4">
      <audio ref={audioElRef} autoPlay className="hidden" />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-30 border border-[#050505] bg-[#050505] text-[#f4f4f0] px-3.5 py-2 text-xs font-mono uppercase tracking-[0.12em] shadow-md"
        >
          {toast}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="border border-[#e61919] bg-[#fdeaea] px-4 py-3 text-sm text-[#e61919] flex items-center justify-between gap-3 font-mono"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              if (status === "Error") setStatus("Idle");
            }}
            className="text-xs font-bold uppercase underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr_300px] gap-4 items-start">
        <aside className="order-2 lg:order-1 border border-[#050505] bg-[#ffffff] p-4">
          <details open className="group">
            <summary className="list-none flex items-center justify-between cursor-pointer lg:cursor-default">
              <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#050505] font-bold">
                Voice Controls
              </h2>
              <span className="lg:hidden text-xs text-[#4a4a4a] group-open:hidden">Show</span>
            </summary>
            <div className="mt-4">
              <VoiceControls
                settings={settings}
                onChange={handleSettingsChange}
                onReset={handleResetSettings}
              />
            </div>
          </details>
        </aside>

        <section className="order-1 lg:order-2 border border-[#050505] bg-[#ffffff] flex flex-col min-h-[540px]">
          <div className="px-5 py-4 border-b-2 border-[#050505] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className={`h-2.5 w-2.5 ${meta.dot}`} aria-hidden="true" />
              <span className="text-sm font-bold uppercase text-[#050505]">{meta.label}</span>
              {callId && (
                <span className="text-xs text-[#4a4a4a] tabular-nums font-mono">· {callId}</span>
              )}
            </div>

            {!inCall ? (
              <button
                type="button"
                onClick={startCall}
                className="px-4 py-2 border border-[#050505] bg-[#050505] hover:bg-[#e61919] text-[#f4f4f0] text-sm font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer"
              >
                {status === "Error" ? "Retry Call" : "Start Call"}
              </button>
            ) : (
              <button
                type="button"
                onClick={endCall}
                className="px-4 py-2 border border-[#e61919] bg-[#e61919] hover:bg-[#050505] text-[#ffffff] text-sm font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer"
              >
                End Call
              </button>
            )}
          </div>

          <div className="flex-1 p-5 overflow-y-auto space-y-3 max-h-[460px]">
            {transcript.length === 0 ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-6">
                <p className="text-sm font-bold uppercase text-[#050505]">
                  Talk to Aria about any demo order
                </p>
                <p className="mt-1.5 text-xs text-[#4a4a4a] max-w-sm font-mono">
                  Click Start Call to speak in English, Hindi, or Hinglish. Interrupt her anytime —
                  adjust speed, tone, voice, or instructions live from the left panel.
                </p>
              </div>
            ) : (
              transcript.map((turn, idx) => (
                <div
                  key={`${turn.at}-${idx}`}
                  className={`flex flex-col ${turn.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] border border-[#050505] px-3.5 py-2.5 text-sm leading-relaxed ${
                      turn.role === "user"
                        ? "bg-[#050505] text-[#f4f4f0]"
                        : "bg-[#f4f4f0] text-[#050505]"
                    }`}
                  >
                    {turn.text}
                  </div>
                  <div className="mt-1 px-1 flex items-center gap-2 text-[11px] text-[#4a4a4a] tabular-nums font-mono">
                    <span>{turn.role === "user" ? "You" : "Aria"}</span>
                    <span>{formatTime(turn.at)}</span>
                    {turn.role === "assistant" && turn.latency_ms !== null && (
                      <span>· {(turn.latency_ms / 1000).toFixed(2)} s</span>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>

          {status === "Ended" && callId && (
            <div className="px-5 py-3.5 border-t-2 border-[#050505] bg-[#f4f4f0] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#4a4a4a] font-mono">
                Call <span className="font-bold text-[#050505]">{callId}</span> saved
                {lastScore ? ` · Quality Score: ${lastScore.total}/${lastScore.max}` : ""}
              </div>
              <Link
                href={`/history/${callId}`}
                className="text-xs font-mono uppercase tracking-[0.12em] text-[#e61919] hover:underline"
              >
                View transcript &amp; record →
              </Link>
            </div>
          )}
        </section>

        <aside className="order-3 border border-[#050505] bg-[#ffffff] p-4">
          <details open className="group">
            <summary className="list-none flex items-center justify-between cursor-pointer lg:cursor-default">
              <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#050505] font-bold">
                Test Helper
              </h2>
              <span className="lg:hidden text-xs text-[#4a4a4a] group-open:hidden">Show</span>
            </summary>
            <div className="mt-4">
              <TestHelper
                orders={orders}
                loading={ordersLoading}
                resetting={resetting}
                error={ordersError}
                onResetData={handleResetData}
                activeOrder={activeOrder}
                handoff={handoff}
              />
            </div>
          </details>
        </aside>
      </div>
    </div>
  );
}