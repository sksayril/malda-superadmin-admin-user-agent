import { NextRequest } from "next/server";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { buildS3ObjectKey, uploadBufferToS3, validateUploadRequest } from "@/lib/s3";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return apiError("KYC file is required", 400);
    }

    const validation = validateUploadRequest({
      fileName: file.name,
      contentType: file.type,
      sizeBytes: file.size,
      category: "customer-kyc",
    });

    if (!validation.valid) {
      return apiError(validation.error, 400);
    }

    const key = buildS3ObjectKey({
      category: "customer-kyc",
      ownerId: `signup-${Date.now()}`,
      ext: validation.ext,
    });

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadBufferToS3({
      key,
      body: buffer,
      contentType: file.type,
    });

    return apiSuccess(
      {
        key: uploaded.key,
        bucket: uploaded.bucket,
        mimeType: file.type,
        sizeBytes: file.size,
      },
      "KYC document uploaded securely to S3"
    );
  } catch (error) {
    return handleApiError(error);
  }
}
