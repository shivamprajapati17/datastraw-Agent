export type Tone = "Friendly" | "Formal" | "Empathetic";
export type VoiceId = "ritu_hi_customer" | "simran_enhi_customer";
export type LanguageMode = "auto" | "en" | "hi" | "hinglish";
export type ReplyLength = "Short" | "Detailed";

export interface VoiceSettings {
  speed: number;
  tone: Tone;
  voice: VoiceId;
  language: LanguageMode;
  reply_length: ReplyLength;
  instructions: string;
}

export interface OrderRecord {
  id: string;
  customer: string;
  phone_last4: string;
  item: string;
  amount: number;
  payment: "PREPAID" | "COD";
  status: "Processing" | "Shipped" | "Out for Delivery" | "Delivered" | "Cancelled";
  courier: string | null;
  tracking: string | null;
  ordered_at: string;
  delivered_at: string | null;
  eta: string | null;
}

export interface TranscriptTurn {
  id?: number;
  role: "user" | "assistant" | "system";
  text: string;
  at: string;
  latency_ms: number | null;
}

export interface ToolEvent {
  id?: number;
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  at?: string;
}

export interface HandoffCard {
  customer: string | null;
  order_id: string | null;
  reason: string;
  summary: string;
  at?: string;
}

export interface ScoreCheck {
  name: string;
  score: number;
  max: number;
  source: "code" | "llm" | "fallback";
  note: string;
  quote: string | null;
}

export interface CallScore {
  total: number;
  max: number;
  checks: ScoreCheck[];
}

export interface CallRecord {
  call_id: string;
  order_id: string | null;
  customer_verified: boolean;
  customer_intent: string;
  customer_sentiment: string;
  language: string;
  tools_used: string[];
  handed_off_to_human: boolean;
  resolution_status: "HANDED_OFF" | "RESOLVED" | "UNRESOLVED";
  voice_settings: VoiceSettings;
  call_summary: string;
}

export interface CallSummaryRow {
  id: string;
  room: string;
  started_at: string;
  ended_at: string | null;
  status: string;
  record: CallRecord | null;
  score: CallScore | null;
}
