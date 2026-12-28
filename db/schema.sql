-- Schema for Aria (Aura Skincare voice support agent)

CREATE SEQUENCE IF NOT EXISTS call_id_seq START 1;

CREATE TABLE IF NOT EXISTS orders (
    id            TEXT PRIMARY KEY,
    customer      TEXT NOT NULL,
    phone_last4   CHAR(4) NOT NULL CHECK (phone_last4 ~ '^[0-9]{4}$'),
    item          TEXT NOT NULL,
    amount        INTEGER NOT NULL,
    payment       TEXT NOT NULL CHECK (payment IN ('PREPAID', 'COD')),
    status        TEXT NOT NULL CHECK (status IN ('Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled')),
    courier       TEXT,
    tracking      TEXT,
    ordered_at    TIMESTAMPTZ NOT NULL,
    delivered_at  TIMESTAMPTZ,
    eta           TEXT
);

CREATE TABLE IF NOT EXISTS calls (
    id          TEXT PRIMARY KEY DEFAULT ('CALL-' || LPAD(nextval('call_id_seq')::TEXT, 4, '0')),
    room        TEXT NOT NULL,
    started_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at    TIMESTAMPTZ,
    status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended', 'error')),
    record      JSONB,
    score       JSONB
);

CREATE TABLE IF NOT EXISTS turns (
    id          BIGSERIAL PRIMARY KEY,
    call_id     TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    role        TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    text        TEXT NOT NULL,
    at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    latency_ms  INTEGER
);

CREATE INDEX IF NOT EXISTS idx_turns_call_id ON turns(call_id, at);

CREATE TABLE IF NOT EXISTS tool_events (
    id          BIGSERIAL PRIMARY KEY,
    call_id     TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    args        JSONB NOT NULL DEFAULT '{}'::JSONB,
    result      JSONB NOT NULL DEFAULT '{}'::JSONB,
    at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tool_events_call_id ON tool_events(call_id, at);

CREATE TABLE IF NOT EXISTS handoffs (
    id          BIGSERIAL PRIMARY KEY,
    call_id     TEXT NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    customer    TEXT,
    order_id    TEXT,
    reason      TEXT NOT NULL CHECK (reason IN ('DAMAGED', 'CUSTOMER_REQUEST', 'NOT_IN_POLICY', 'VERIFICATION_FAILED')),
    summary     TEXT NOT NULL,
    at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handoffs_call_id ON handoffs(call_id, at);
