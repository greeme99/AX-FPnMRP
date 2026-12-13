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

export interface MdmOrgData {
  entity: "COMPANY" | "PLANT";
  companyCode: string;
  plantCode?: string;
  name: string;
  status?: string;
  version: number;
}

export interface MesResourceData {
  companyCode?: string;
  plantCode?: string;
  workCenterCode: string;
  workCenterName: string;
  weeklyCapacity?: number;
  dailyCapacity?: number;
  isActive?: boolean;
  machines?: Array<{
    machineCode: string;
    name: string;
    isActive?: boolean;
  }>;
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
      mdmPartnerId: p.id ?? null,
      name: p.partnerName,
      type: derivePartnerType(p.roles),
      contact: p.contact ?? null,
      isActive: (p.status ?? "ACTIVE") === "ACTIVE",
    },
    update: {
      mdmPartnerId: p.id ?? undefined,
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

export async function consumeMesResourceSynced(
  tx: Prisma.TransactionClient,
  event: MdmCloudEvent<MesResourceData>,
) {
  const p = event.data;
  if (!event.id || !event.type || !p?.workCenterCode || !p.workCenterName) {
    return { applied: false, reason: "INVALID_PAYLOAD" as const };
  }

  if (await tx.inboxEvent.findUnique({ where: { eventId: event.id } })) {
    return { applied: false, reason: "DUPLICATE_EVENT" as const };
  }

  const siteCode = p.plantCode || p.companyCode || "P01";
  const site = await tx.site.upsert({
    where: { code: siteCode },
    create: {
      code: siteCode,
      name: `${siteCode} 사업장`,
      companyCode: p.companyCode ?? "AX",
      isActive: true,
    },
    update: {
      companyCode: p.companyCode ?? "AX",
      isActive: true,
    },
  });

  const line = await tx.productionLine.upsert({
    where: { code: p.workCenterCode },
    create: {
      code: p.workCenterCode,
      name: p.workCenterName,
      weeklyCapacity: p.weeklyCapacity ?? 5000,
      dailyCapacity: p.dailyCapacity ?? 1000,
      mesWorkCenterCode: p.workCenterCode,
      siteId: site.id,
      isActive: p.isActive !== false,
    },
    update: {
      name: p.workCenterName,
      mesWorkCenterCode: p.workCenterCode,
      siteId: site.id,
      isActive: p.isActive !== false,
    },
  });

  let facilityCount = 0;
  for (const m of p.machines ?? []) {
    if (!m.machineCode || !m.name) continue;
    await tx.facility.upsert({
      where: { code: m.machineCode },
      create: {
        code: m.machineCode,
        name: m.name,
        siteId: site.id,
        lineId: line.id,
        mesMachineCode: m.machineCode,
        isActive: m.isActive !== false,
      },
      update: {
        name: m.name,
        siteId: site.id,
        lineId: line.id,
        mesMachineCode: m.machineCode,
        isActive: m.isActive !== false,
      },
    });
    facilityCount += 1;
  }

  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
  return { applied: true, lineId: line.id, code: line.code, facilityCount };
}

// MDM 조직 마스터 수신. 사업장(PLANT)만 Site(code=plantCode)로 투영한다. 회사(COMPANY)는 Site 대상이 아니다.
export async function consumeMdmOrgUpdated(
  tx: Prisma.TransactionClient,
  event: MdmCloudEvent<MdmOrgData>,
) {
  const p = event.data;
  if (!event.id || !event.type || !p?.entity || !p.companyCode || typeof p.version !== "number") {
    return { applied: false, reason: "INVALID_PAYLOAD" as const };
  }
  if (await tx.inboxEvent.findUnique({ where: { eventId: event.id } })) {
    return { applied: false, reason: "DUPLICATE_EVENT" as const };
  }
  if (p.entity !== "PLANT" || !p.plantCode) {
    await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
    return { applied: false, reason: "NOT_APPLICABLE" as const };
  }
  const current = await tx.site.findUnique({ where: { code: p.plantCode }, select: { mdmVersion: true } });
  if (current?.mdmVersion != null && current.mdmVersion > p.version) {
    await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
    return { applied: false, reason: "NOOP_STALE" as const };
  }
  const isActive = (p.status ?? "ACTIVE") === "ACTIVE";
  const saved = await tx.site.upsert({
    where: { code: p.plantCode },
    create: { code: p.plantCode, name: p.name, companyCode: p.companyCode, mdmVersion: p.version, isActive },
    update: { name: p.name, companyCode: p.companyCode, mdmVersion: p.version, isActive },
  });
  await tx.inboxEvent.create({ data: { eventId: event.id, type: event.type } });
  return { applied: true, siteId: saved.id, code: saved.code };
}
