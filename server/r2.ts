import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl?: string;
}

export function getS3Config(): S3Config | null {
  const endpoint = (process.env.S3_ENDPOINT || '').trim();
  const bucket = (process.env.S3_BUCKET_NAME || '').trim();
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  const region = (process.env.S3_REGION || 'us-east-1').trim();
  const publicBaseUrl = (process.env.S3_PUBLIC_BASE_URL || '').trim() || undefined;

  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return { endpoint, region, bucket, accessKeyId, secretAccessKey, publicBaseUrl };
}

function createS3Client(cfg: S3Config): S3Client {
  return new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle: true,
  });
}

export async function testS3Connection(): Promise<{
  configured: boolean;
  connected: boolean;
  bucket?: string;
  objectCount?: number;
  totalBytes?: number;
  error?: string;
}> {
  const cfg = getS3Config();
  if (!cfg) {
    return { configured: false, connected: false };
  }
  try {
    const client = createS3Client(cfg);
    const out = await client.send(
      new ListObjectsV2Command({ Bucket: cfg.bucket, MaxKeys: 100 })
    );
    const items = out.Contents || [];
    const totalBytes = items.reduce((sum, item) => sum + (item.Size || 0), 0);
    return {
      configured: true,
      connected: true,
      bucket: cfg.bucket,
      objectCount: items.length,
      totalBytes,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      bucket: cfg.bucket,
      error: err instanceof Error ? err.message : 'Cloud storage connection failed.',
    };
  }
}

export async function createSignedUploadUrl(
  key: string,
  contentType: string
): Promise<{ uploadUrl: string; publicUrl: string } | null> {
  const cfg = getS3Config();
  if (!cfg) return null;
  const client = createS3Client(cfg);
  const cmd = new PutObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
    ContentType: contentType,
  });
  const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 900 });
  const publicUrl = cfg.publicBaseUrl
    ? `${cfg.publicBaseUrl.replace(/\/+$/, '')}/${key}`
    : `/api/cloud-media/${encodeURIComponent(key)}`;
  return { uploadUrl, publicUrl };
}

export async function createSignedReadUrl(key: string): Promise<string | null> {
  const cfg = getS3Config();
  if (!cfg) return null;
  const client = createS3Client(cfg);
  const cmd = new GetObjectCommand({ Bucket: cfg.bucket, Key: key });
  return getSignedUrl(client, cmd, { expiresIn: 3600 });
}
