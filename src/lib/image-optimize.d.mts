export type ImageKind = "logo" | "cover" | "gallery" | "photo";
export declare const IMAGE_PRESETS: Record<ImageKind, { width: number; height: number; quality: number }>;
export declare const OPTIMIZED_TYPE: "image/webp";
export declare function optimizeImage(
  input: Uint8Array,
  kind: ImageKind,
): Promise<{ body: Buffer; mediaType: "image/webp"; width: number; height: number }>;
