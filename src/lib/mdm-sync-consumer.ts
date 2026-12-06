// AX-FPnMRP MDM 기준정보(품목·거래처·BOM) 멱등 소비 로직을 제공한다(ADR-009·025).
import type { ItemType, PartnerType, Prisma } from "@prisma/client";

export interface MdmCloudEvent<T = Record<string, unknown>> {
  specversion?: string;
  id?: string;
  source?: string;
  type?: string;
  time?: string;
  data?: T;
}

export interface MdmItemData {
  id: string;
  itemCode: string;
  itemName: string;
  itemType?: string;
  baseUom?: string;
  spec?: string;
  status?: string;
}

export interface MdmPartnerData {
  id: string;
  partnerCode: string;
  partnerName: string;
  contact?: string;
  status?: string;
  roles?: Array<{ role: string; isActive?: boolean }>;
}

export interface MdmBomData {
  id: string;
  parentItemId: string;
  parentItemCode?: string;
  lines?: Array<{
    sequence: number;
    componentItemId: string;
    componentItemCode?: string;
    quantity: string | number;
  }>;
}

const ITEM_TYPE_MAP: Record<string, ItemType> = {
  PRODUCT: "FG",
  SEMI_PRODUCT: "SF",
  RAW_MATERIAL: "RM",
  COMPONENT: "RM",
  CONSUMABLE: "RM",
};

export function mapMdmItemType(raw: string | undefined): ItemType {
  if (!raw) return "FG";
  return ITEM_TYPE_MAP[raw.toUpperCase()] ?? "FG";
}

export function derivePartnerType(roles: Array<{ role: string; isActive?: boolean }> | undefined): PartnerType {
  const active = (roles ?? []).filter((r) => r.isActive !== false).map((r) => r.role.toUpperCase());
  const hasCustomer = active.includes("CUSTOMER");
  const hasVendor = active.includes("VENDOR");
  if (hasCustomer && hasVendor) return "BOTH";
  if (hasVendor) return "VENDOR";
  return "CUSTOMER";
}

export function verifyInternalSecret(request: Request): boolean {
  const expected = process.env.INTERNAL_EVENT_SECRET?.trim() || "";
  if (!expected) return true;
  return request.headers.get("x-internal-event-secret") === expected;
}

export async function consumeMdmItemUpserted(
  tx: Prisma.TransactionClient,
  event: MdmCloudEvent<MdmItemData>,
) {
  const p = event.data;
  if (!event.id || !event.type || !p?.id || !p.itemCode || !p.itemName) {
    return { applied: false, reason: "INVALID_PAYLOAD" as const };
  }

  if (await tx.inboxEvent.findUnique({ where: { eventId: event.id } })) {
    return { applied: false, reason: "DUPLICATE_EVENT" as const };
  }

  const saved = await tx.item.upsert({
    where: { code: p.itemCode },
    create: {
      code: p.itemCode,
      name: p.itemName,
      type: mapMdmItemType(p.itemType),
      uom: p.baseUom ?? "EA",
      spec: p.spec ?? null,
      mdmItemId: p.id,
      isActive: (p.status ?? "ACTIVE") === "ACTIVE",
    },
    update: {
      name: p.itemName,
      type: mapMdmItemType(p.itemType),
      uom: p.baseUom ?? "EA",
      spec: p.spec ?? undefined,
      mdmItemId: p.id,
      isActive: (p.status ?? "ACTIVE") === "ACTIVE",
    },
  });

  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
  return { applied: true, itemId: saved.id, code: saved.code };
}

export async function consumeMdmItemDeactivated(
  tx: Prisma.TransactionClient,
  event: MdmCloudEvent<Pick<MdmItemData, "id" | "itemCode" | "status">>,
) {
  const p = event.data;
  if (!event.id || !event.type || (!p?.id && !p?.itemCode)) {
    return { applied: false, reason: "INVALID_PAYLOAD" as const };
  }

  if (await tx.inboxEvent.findUnique({ where: { eventId: event.id } })) {
    return { applied: false, reason: "DUPLICATE_EVENT" as const };
  }

  await tx.item.updateMany({
    where: { OR: [...(p.id ? [{ mdmItemId: p.id }] : []), ...(p.itemCode ? [{ code: p.itemCode }] : [])] },
    data: { isActive: false },
  });

  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
  return { applied: true, code: p.itemCode ?? p.id };
}

export async function consumeMdmPartnerUpserted(
  tx: Prisma.TransactionClient,
  event: MdmCloudEvent<MdmPartnerData>,
) {
  const p = event.data;
  if (!event.id || !event.type || !p?.partnerCode || !p.partnerName) {
    return { applied: false, reason: "INVALID_PAYLOAD" as const };
  }

  if (await tx.inboxEvent.findUnique({ where: { eventId: event.id } })) {
    return { applied: false, reason: "DUPLICATE_EVENT" as const };
  }

  const saved = await tx.partner.upsert({
    where: { code: p.partnerCode },
    create: {
      code: p.partnerCode,
      name: p.partnerName,
      type: derivePartnerType(p.roles),
      contact: p.contact ?? null,
      isActive: (p.status ?? "ACTIVE") === "ACTIVE",
    },
    update: {
      name: p.partnerName,
      type: derivePartnerType(p.roles),
      contact: p.contact ?? undefined,
      isActive: (p.status ?? "ACTIVE") === "ACTIVE",
    },
  });

  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
  return { applied: true, partnerId: saved.id, code: saved.code };
}

export async function consumeMdmBomReleased(
  tx: Prisma.TransactionClient,
  event: MdmCloudEvent<MdmBomData>,
) {
  const p = event.data;
  if (!event.id || !event.type || (!p?.parentItemId && !p?.parentItemCode)) {
    return { applied: false, reason: "INVALID_PAYLOAD" as const };
  }

  if (await tx.inboxEvent.findUnique({ where: { eventId: event.id } })) {
    return { applied: false, reason: "DUPLICATE_EVENT" as const };
  }

  const parent = await tx.item.findFirst({
    where: {
      OR: [
        ...(p.parentItemId ? [{ mdmItemId: p.parentItemId }] : []),
        ...(p.parentItemCode ? [{ code: p.parentItemCode }] : []),
      ],
    },
  });
  if (!parent) {
    return { applied: false, reason: "UNMAPPED_PARENT" as const };
  }

  const resolved: Array<{ childItemId: number; qtyPer: number }> = [];
  for (const line of p.lines ?? []) {
    const child = await tx.item.findFirst({
      where: {
        OR: [
          ...(line.componentItemId ? [{ mdmItemId: line.componentItemId }] : []),
          ...(line.componentItemCode ? [{ code: line.componentItemCode }] : []),
        ],
      },
    });
    if (!child) {
      return { applied: false, reason: "UNMAPPED_CHILD" as const };
    }
    resolved.push({ childItemId: child.id, qtyPer: Number(line.quantity) });
  }

  await tx.bomLine.deleteMany({ where: { parentItemId: parent.id } });
  for (const l of resolved) {
    await tx.bomLine.create({
      data: { parentItemId: parent.id, childItemId: l.childItemId, qtyPer: l.qtyPer },
    });
  }

  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
  return { applied: true, parentItemId: parent.id, lineCount: resolved.length };
}
