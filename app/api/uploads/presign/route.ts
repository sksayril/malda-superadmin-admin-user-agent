import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { buildS3ObjectKey, createPresignedUploadUrl, validateUploadRequest } from "@/lib/s3";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth();
    const body = await request.json();

    const validation = validateUploadRequest({
      fileName: String(body.fileName || ""),
      contentType: String(body.contentType || ""),
      sizeBytes: Number(body.sizeBytes || 0),
      category: String(body.category || ""),
    });

    if (!validation.valid) {
      return apiError(validation.error, 400);
    }

    const key = buildS3ObjectKey({
      category: validation.category,
      branchId: session.branchId,
      ownerId: session.userId,
      ext: validation.ext,
    });

    const presigned = await createPresignedUploadUrl({
      key,
      contentType: String(body.contentType),
    });

    return apiSuccess(presigned, "Presigned upload URL generated");
  } catch (error) {
    return handleApiError(error);
  }
}
