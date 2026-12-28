import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { createPresignedDownloadUrl } from "@/lib/s3";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await request.json();
    const key = String(body.key || "").trim();

    if (!key || !key.startsWith("bankingpro/")) {
      return apiError("Invalid S3 object key", 400);
    }

    // Branch isolation check on S3 key prefix
    if (session.role !== "SUPER_ADMIN" && session.branchId) {
      const expectedPrefix = `bankingpro/branch-${session.branchId}/`;
      if (!key.startsWith(expectedPrefix) && !key.startsWith("bankingpro/global/")) {
        return apiError("Cross-branch document access denied", 403);
      }
    }

    const downloadUrl = await createPresignedDownloadUrl({ key });
    return apiSuccess({ downloadUrl }, "Presigned download URL generated");
  } catch (error) {
    return handleApiError(error);
  }
}
