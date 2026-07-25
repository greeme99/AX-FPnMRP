-- PP/MRP 수신 Event 멱등 처리용 Inbox (06 ADR-005, Wave 2 W2-2).
CREATE TABLE IF NOT EXISTS "InboxEvent" (
    "eventId"    TEXT PRIMARY KEY,
    "type"       TEXT NOT NULL,
    "receivedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "InboxEvent_type_idx" ON "InboxEvent"("type");
