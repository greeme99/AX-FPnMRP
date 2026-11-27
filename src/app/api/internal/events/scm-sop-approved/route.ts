// SCM S&OP 승인 이벤트(com.ax.scm.sop.approved.v1)를 소비해 MPS(PlanEntry)를 반영하고 MES로 전파한다.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { publishMpsUpdated } from "@/lib/mps-publisher";

const SCM_SOP_APPROVED = "com.ax.scm.sop.approved.v1";

interface SopItemInput {
  itemCode: string;
  quantity: number | string;
  weekStart?: string;
  periodWeek?: string;
}

interface SopApprovedEvent {
  specversion: "1.0";
  id: string;
  source: string;
  type: string;
  time: string;
  data: {
    sopId: string;
    cycle: string;
    approvedBy: string;
    approvedAt: string;
    items?: SopItemInput[];
  };
}

function toMondayUtc(raw?: string): Date {
  const base = raw ? new Date(raw) : new Date();
  const d = Number.isNaN(base.getTime()) ? new Date() : base;
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = utc.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  utc.setUTCDate(utc.getUTCDate() + diff);
  return utc;
}

export async function POST(request: Request) {
  let event: SopApprovedEvent;
  try {
    event = (await request.json()) as SopApprovedEvent;
  } catch {
    return NextResponse.json({ error: "본문이 JSON이 아니다" }, { status: 400 });
  }

  if (!event?.id || !event?.type || !event?.data?.sopId) {
    return NextResponse.json({ error: "CloudEvent 필수 필드가 없다" }, { status: 400 });
  }
  if (event.type !== SCM_SOP_APPROVED) {
    return NextResponse.json({ error: `구독하지 않는 type ${event.type}` }, { status: 400 });
  }

  const seen = await prisma.inboxEvent.findUnique({ where: { eventId: event.id } });
  if (seen) {
    return NextResponse.json({ status: "DUPLICATE", eventId: event.id }, { status: 200 });
  }

  const fallbackLine = await prisma.productionLine.findFirst({ where: { isActive: true }, orderBy: { id: "asc" } });
  const items = event.data.items ?? [];
  const createdEntries: Array<{ planEntryId: number; itemCode: string; mdmItemId: string; qty: number; periodWeek: string }> = [];

  await prisma.$transaction(async (tx) => {
    await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });

    for (const row of items) {
      const qty = Math.max(0, Math.round(Number(row.quantity)));
      if (!row.itemCode || !Number.isFinite(qty) || qty <= 0) continue;

      const item = await tx.item.findFirst({
        where: { OR: [{ code: row.itemCode }, { mdmItemId: row.itemCode }] },
      });
      if (!item) continue;

      const lineId = item.defaultLineId ?? fallbackLine?.id;
      if (!lineId) continue;

      const weekStart = toMondayUtc(row.weekStart);
      const entry = await tx.planEntry.create({
        data: {
          itemId: item.id,
          lineId,
          weekStart,
          qty,
          source: "AUTO",
        },
      });
      createdEntries.push({
        planEntryId: entry.id,
        itemCode: item.code,
        mdmItemId: item.mdmItemId ?? item.code,
        qty,
        periodWeek: row.periodWeek ?? event.data.cycle,
      });
    }
  });

  const mpsRelays = [];
  for (const e of createdEntries) {
    const relay = await publishMpsUpdated({
      mpsId: `MPS-${e.planEntryId}`,
      itemId: e.mdmItemId,
      itemCode: e.itemCode,
      periodWeek: e.periodWeek,
      quantity: String(e.qty),
      updatedAt: new Date().toISOString(),
    });
    mpsRelays.push({ planEntryId: e.planEntryId, itemCode: e.itemCode, ...relay });
  }

  return NextResponse.json(
    {
      status: "APPLIED",
      eventId: event.id,
      sopId: event.data.sopId,
      planEntriesCreated: createdEntries.length,
      mpsRelays,
    },
    { status: 200 },
  );
}
