export type UploadEntityType =
  | "MEMBER"
  | "CORRESPONDENCE"
  | "MEETING"
  | "RECEIPT"
  | "VOUCHER";

export async function uploadEntityFile(params: {
  file: File;
  entityType: UploadEntityType;
  entityId: string;
  documentKind: string;
}): Promise<{ ok: true; fileId?: string } | { ok: false; error: string }> {
  const fd = new FormData();
  fd.append("file", params.file);
  fd.append("entityType", params.entityType);
  fd.append("entityId", params.entityId);
  fd.append("documentKind", params.documentKind);

  try {
    const res = await fetch("/api/files/upload", { method: "POST", body: fd });
    if (res.status === 413) {
      return {
        ok: false,
        error: "حجم الملف يتجاوز الحد المسموح به (4 ميجابايت على الاستضافة السحابية)",
      };
    }

    let json: { ok?: boolean; error?: string; data?: { id?: string } } | null = null;
    const contentType = res.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        json = (await res.json()) as { ok?: boolean; error?: string; data?: { id?: string } };
      } catch {
        json = null;
      }
    } else {
      try {
        const text = await res.text();
        json = text.trim().startsWith("{")
          ? (JSON.parse(text) as { ok?: boolean; error?: string; data?: { id?: string } })
          : null;
      } catch {
        json = null;
      }
    }

    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error ?? "تعذر رفع الملف" };
    }
    return { ok: true, fileId: json.data?.id };
  } catch {
    return { ok: false, error: "تعذر الاتصال بالخادم أثناء رفع الملف" };
  }
}
