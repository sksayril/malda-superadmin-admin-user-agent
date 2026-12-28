import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import crypto from "crypto";

export const ALLOWED_UPLOAD_CATEGORIES = [
  "company-logo",
  "admin-photo",
  "employee-doc",
  "agent-doc",
  "customer-kyc",
  "loan-doc",
  "fd-doc",
  "rd-doc",
  "statement",
  "report",
] as const;

export type UploadCategory = (typeof ALLOWED_UPLOAD_CATEGORIES)[number];

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "pdf", "csv", "xlsx"]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function getS3Client(): S3Client {
  const region = process.env.AWS_REGION || "us-east-1";
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || "";
  const endpoint = process.env.AWS_S3_ENDPOINT || undefined;

  return new S3Client({
    region,
    endpoint,
    forcePathStyle: Boolean(endpoint),
    credentials:
      accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey }
        : undefined,
  });
}

function getBucketName(): string {
  const bucket = process.env.AWS_S3_BUCKET;
  if (!bucket) {
    throw new Error("AWS_S3_BUCKET environment variable is not defined");
  }
  return bucket;
}

/** Validate upload file metadata against security rules. */
export function validateUploadRequest(params: {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  category: string;
}): { valid: true; ext: string; category: UploadCategory } | { valid: false; error: string } {
  if (!ALLOWED_UPLOAD_CATEGORIES.includes(params.category as UploadCategory)) {
    return { valid: false, error: "Invalid upload category" };
  }
  if (!ALLOWED_MIME_TYPES.has(params.contentType)) {
    return { valid: false, error: "Unsupported MIME type" };
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0 || params.sizeBytes > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: "File size must be between 1 byte and 10 MB" };
  }
  const ext = params.fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { valid: false, error: "Unsupported file extension" };
  }
  return { valid: true, ext, category: params.category as UploadCategory };
}

/** Generate a unique, non-guessable private S3 object key. */
export function buildS3ObjectKey(params: {
  category: UploadCategory;
  branchId?: string;
  ownerId: string;
  ext: string;
}): string {
  const datePart = new Date().toISOString().slice(0, 10);
  const randomId = crypto.randomBytes(12).toString("hex");
  const scope = params.branchId ? `branch-${params.branchId}` : "global";
  return `bankingpro/${scope}/${params.category}/${datePart}/${params.ownerId}-${randomId}.${params.ext}`;
}

/** Create a short-lived presigned PUT URL for private S3 upload. */
export async function createPresignedUploadUrl(params: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; key: string; bucket: string }> {
  const client = getS3Client();
  const bucket = getBucketName();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ContentType: params.contentType,
  });
  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 300,
  });
  return { uploadUrl, key: params.key, bucket };
}

/** Create a short-lived presigned GET URL for private S3 document preview/download. */
export async function createPresignedDownloadUrl(params: {
  key: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getS3Client();
  const bucket = getBucketName();
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: params.key,
  });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 300,
  });
}

/** Upload a file buffer directly from the Next.js server to private S3 (avoids browser CORS). */
export async function uploadBufferToS3(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<{ key: string; bucket: string }> {
  const client = getS3Client();
  const bucket = getBucketName();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    })
  );
  return { key: params.key, bucket };
}

/** Delete an object from S3 (used only for unverified/cancelled uploads). */
export async function deleteS3Object(key: string): Promise<void> {
  const client = getS3Client();
  const bucket = getBucketName();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
