"use client";

import type { HandoffCard, OrderRecord } from "@/lib/types";

interface TestHelperProps {
  orders: OrderRecord[];
  loading: boolean;
  resetting: boolean;
  error: string | null;
  onResetData: () => void;
  activeOrder: Record<string, unknown> | null;
  handoff: HandoffCard | null;
}

const STATUS_STYLE: Record<string, string> = {
  Processing: "bg-[#f4f4f0] text-[#050505] border-[#050505]",
  Shipped: "bg-[#f4f4f0] text-[#050505] border-[#050505]",
  "Out for Delivery": "bg-[#e61919] text-[#ffffff] border-[#050505]",
  Delivered: "bg-[#eae8e3] text-[#050505] border-[#050505]",
  Cancelled: "bg-[#050505] text-[#ffffff] border-[#050505]",
};

export function TestHelper({
  orders,
  loading,
  resetting,
  error,
  onResetData,
  activeOrder,
  handoff,
}: TestHelperProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
          Order ID + last 4 digits
        </span>
        <button
          type="button"
          onClick={onResetData}
          disabled={resetting}
          className="px-2.5 py-1 text-xs font-mono uppercase tracking-[0.12em] border border-[#050505] bg-[#ffffff] hover:bg-[#eae8e3] disabled:opacity-50 text-[#050505] cursor-pointer"
        >
          {resetting ? "Resetting..." : "Reset demo data"}
        </button>
      </div>

      {error && (
        <div className="border border-[#e61919] bg-[#fdeaea] px-3 py-2 text-xs text-[#e61919] font-mono">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-[#4a4a4a] font-mono">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="text-xs text-[#4a4a4a] font-mono">No orders found. Run schema and seed SQL first.</p>
      ) : (
        <div className="space-y-2">
          {orders.map((order) => (
            <div
              key={order.id}
              className="border border-[#050505] bg-[#ffffff] p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#050505] tabular-nums">
                  {order.id} · <span className="text-[#4a4a4a]">{order.phone_last4}</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 border text-[10px] font-mono uppercase tracking-[0.1em] ${
                    STATUS_STYLE[order.status] || "bg-[#ffffff] text-[#050505] border-[#050505]"
                  }`}
                >
                  {order.status}
                </span>
              </div>
              <div className="mt-1 text-[#4a4a4a] truncate font-mono">{order.item}</div>
            </div>
          ))}
        </div>
      )}

      {activeOrder && (
        <div className="border border-[#050505] bg-[#e61919] text-[#ffffff] p-3 text-xs space-y-1">
          <div className="font-mono uppercase tracking-[0.12em] font-bold">Verified Order</div>
          <div className="font-mono font-bold">
            {String(activeOrder.order_id)} — {String(activeOrder.status)}
          </div>
          <div className="font-mono">{String(activeOrder.item || "")}</div>
          {Boolean(activeOrder.courier) && (
            <div className="font-mono text-[#f4f4f0]">
              {String(activeOrder.courier)}
              {activeOrder.eta ? ` · ${String(activeOrder.eta)}` : ""}
            </div>
          )}
        </div>
      )}

      {handoff && (
        <div className="border border-[#050505] bg-[#f4f4f0] p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono uppercase tracking-[0.12em] font-bold text-[#050505]">
              Human Handoff
            </span>
            <span className="px-1.5 py-0.5 border border-[#050505] bg-[#ffffff] text-[10px] font-mono uppercase tracking-[0.1em] text-[#050505]">
              {handoff.reason}
            </span>
          </div>
          <div className="text-[#050505] font-mono">
            <span className="font-bold">Customer:</span> {handoff.customer || "Unverified caller"}
          </div>
          {handoff.order_id && (
            <div className="text-[#050505] font-mono">
              <span className="font-bold">Order:</span> {handoff.order_id}
            </div>
          )}
          <div className="text-[#4a4a4a] font-mono">{handoff.summary}</div>
        </div>
      )}
    </div>
  );
}