import { z } from "zod";
import { isPositiveMoney } from "@/lib/money";

export const createItemSchema = z.object({
  code: z.string().trim().min(2, "كود الصنف مطلوب").max(40),
  name: z.string().trim().min(2, "اسم الصنف مطلوب").max(150),
  unit: z.string().trim().min(1, "الوحدة مطلوبة").max(40),
  type: z.enum(["CONSUMABLE", "ASSET"]),
  reorderLevel: z.number().int().min(0),
});

export const toggleItemActiveSchema = z.object({
  itemId: z.string().uuid(),
  isActive: z.boolean(),
  reason: z.string().trim().min(3, "سبب التفعيل أو التعطيل إلزامي").max(400),
});

export const createStockDocumentSchema = z.object({
  type: z.enum(["IN", "OUT", "RETURN", "ADJUST"]),
  warehouseId: z.string().uuid("اختر المخزن"),
  recipient: z.string().trim().max(150).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  lines: z
    .array(
      z.object({
        itemId: z.string().uuid("اختر الصنف"),
        quantity: z.number().int().refine((q) => q !== 0, "الكمية يجب أن لا تساوي صفراً"),
        unitCost: z
          .string()
          .trim()
          .refine((v) => v === "" || v === "0" || v === "0.00" || isPositiveMoney(v), {
            message: "تكلفة الوحدة غير صالحة",
          }),
      }),
    )
    .min(1, "يجب إضافة صنف واحد على الأقل"),
});

export const stockDocActionSchema = z.object({
  documentId: z.string().uuid(),
  version: z.number().int().positive(),
});

export const cancelStockDocSchema = z.object({
  documentId: z.string().uuid(),
  version: z.number().int().positive(),
  reason: z.string().trim().min(3, "سبب الإلغاء إلزامي للتدقيق").max(500),
});

export const issueCustodySchema = z.object({
  warehouseId: z.string().uuid("اختر المخزن"),
  itemId: z.string().uuid("اختر الأصل / الصنف"),
  holderId: z.string().uuid("اختر الموظف المستلم للعهدة"),
  quantity: z.number().int().min(1, "الكمية يجب أن تكون 1 على الأقل"),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const returnCustodySchema = z.object({
  custodyId: z.string().uuid(),
  returnCondition: z.string().trim().min(2, "حالة العهدة عند الاسترداد مطلوبة").max(300),
});

export const createStockCountSchema = z.object({
  warehouseId: z.string().uuid("اختر المخزن"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const updateStockCountLinesSchema = z.object({
  stockCountId: z.string().uuid(),
  lines: z.array(
    z.object({
      lineId: z.string().uuid(),
      countedQuantity: z.number().int().min(0, "الكمية الفعلية لا يمكن أن تكون سالبة"),
    }),
  ),
});

export const finalizeStockCountSchema = z.object({
  stockCountId: z.string().uuid(),
});
