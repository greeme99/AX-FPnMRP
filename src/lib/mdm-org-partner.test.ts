// MDM 조직(사업장) 이벤트 → Site 투영, 거래처 이벤트의 mdmPartnerId 이중 키 저장 검증 (MASTER_DATA_STANDARD v1).
import { describe, expect, it } from "vitest";
import type { Prisma } from "@prisma/client";
import { consumeMdmOrgUpdated, consumeMdmPartnerUpserted } from "./mdm-sync-consumer";

function makeTx(site: { mdmVersion: number | null } | null = null) {
  const seen = new Set<string>();
  const calls = { siteUpserts: [] as any[], partnerUpserts: [] as any[] };
  const tx = {
    inboxEvent: {
      findUnique: async ({ where }: any) => (seen.has(where.eventId) ? { eventId: where.eventId } : null),
      create: async ({ data }: any) => { seen.add(data.eventId); return data; },
    },
    site: {
      findUnique: async () => site,
      upsert: async (args: any) => { calls.siteUpserts.push(args); return { id: 1, code: args.create.code }; },
    },
    partner: {
      upsert: async (args: any) => { calls.partnerUpserts.push(args); return { id: 7, code: args.create.code }; },
    },
  } as unknown as Prisma.TransactionClient;
  return { tx, calls };
}

const plantEvent = (id: string, version: number) => ({
  id,
  type: "com.ax.mdm.org.updated.v1",
  data: { entity: "PLANT" as const, companyCode: "AX", plantCode: "P01", name: "P01 사업장", status: "ACTIVE", version },
});

describe("consumeMdmOrgUpdated", () => {
  it("사업장 이벤트를 Site(code=plantCode, companyCode)로 Upsert하고 재수신은 멱등", async () => {
    const { tx, calls } = makeTx();
    expect((await consumeMdmOrgUpdated(tx, plantEvent("e1", 2))).applied).toBe(true);
    expect(calls.siteUpserts[0].create).toMatchObject({ code: "P01", companyCode: "AX", mdmVersion: 2, isActive: true });
    expect((await consumeMdmOrgUpdated(tx, plantEvent("e1", 2))).reason).toBe("DUPLICATE_EVENT");
  });

  it("로컬보다 낮은 버전은 NOOP_STALE", async () => {
    const { tx, calls } = makeTx({ mdmVersion: 5 });
    expect((await consumeMdmOrgUpdated(tx, plantEvent("e2", 3))).reason).toBe("NOOP_STALE");
    expect(calls.siteUpserts).toHaveLength(0);
  });

  it("회사 이벤트는 Site에 해당 없음", async () => {
    const { tx } = makeTx();
    const r = await consumeMdmOrgUpdated(tx, { id: "e3", type: "com.ax.mdm.org.updated.v1", data: { entity: "COMPANY", companyCode: "AX", name: "AX", status: "ACTIVE", version: 1 } });
    expect(r.reason).toBe("NOT_APPLICABLE");
  });
});

describe("consumeMdmPartnerUpserted", () => {
  it("MDM 거래처 UUID를 mdmPartnerId로 함께 저장", async () => {
    const { tx, calls } = makeTx();
    await consumeMdmPartnerUpserted(tx, {
      id: "p1",
      type: "com.ax.mdm.partner.created.v1",
      data: { id: "01a2-partner", partnerCode: "VEND-E2E-001", partnerName: "코리아반도체(주)", roles: [{ role: "VENDOR" }] },
    });
    expect(calls.partnerUpserts[0].create.mdmPartnerId).toBe("01a2-partner");
    expect(calls.partnerUpserts[0].update.mdmPartnerId).toBe("01a2-partner");
  });
});
