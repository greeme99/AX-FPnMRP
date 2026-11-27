// PP/MRP MPS 갱신 이벤트(com.ax.ppmrp.mps.updated.v1)를 MES로 발행한다.
import { randomUUID } from "node:crypto";

export const PPMRP_MPS_UPDATED = "com.ax.ppmrp.mps.updated.v1";

export interface MpsUpdatedPayload {
  mpsId: string;
  itemId: string;
  itemCode?: string;
  periodWeek: string;
  quantity: string;
  updatedAt: string;
}

export async function publishMpsUpdated(payload: MpsUpdatedPayload) {
  const event = {
    specversion: "1.0",
    id: randomUUID(),
    source: "/domains/ppmrp",
    type: PPMRP_MPS_UPDATED,
    time: payload.updatedAt,
    datacontenttype: "application/json",
    subject: payload.mpsId,
    data: payload,
  };

  const targetUrl =
    process.env.MES_MPS_EVENT_URL ?? "http://127.0.0.1:4000/api/internal/events/ppmrp-mps-updated";

  try {
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Trace-Id": event.id },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.json().catch(() => null);
    return { eventId: event.id, status: res.ok ? "DELIVERED" : `HTTP_${res.status}`, response: body };
  } catch (err) {
    return {
      eventId: event.id,
      status: `ERROR:${err instanceof Error ? err.message : String(err)}`,
      response: null,
    };
  }
}
