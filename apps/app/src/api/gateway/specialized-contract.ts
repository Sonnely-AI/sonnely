export const redactTextCharacters = 32_000;
const multipartFileLimitMiB = 2;
export const multipartFileLimitBytes = multipartFileLimitMiB * 1024 * 1024;
export const multipartFileLimitLabel = `${multipartFileLimitMiB} MiB`;

const imageSizeLimits = { minimum: 64, maximum: 2048, multiple: 16 } as const;
const imageDimensionCount = (imageSizeLimits.maximum - imageSizeLimits.minimum) / imageSizeLimits.multiple + 1;
const imageDimensions = Array.from({ length: imageDimensionCount }, (_, index) => imageSizeLimits.minimum + index * imageSizeLimits.multiple);
const imageDimensionPattern = "(?:" + imageDimensions.join("|") + ")";
export const imageSizePatternSource = "^" + imageDimensionPattern + "x" + imageDimensionPattern + "$";
export const imageSizePattern = new RegExp(imageSizePatternSource);
export const imageSizeDescription = `WxH with each dimension from ${imageSizeLimits.minimum} through ${imageSizeLimits.maximum} and divisible by ${imageSizeLimits.multiple}. The provider chooses dimensions when size is omitted.`;

export const audioUploadMimeTypes = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/wave", "audio/mp4", "audio/x-m4a", "audio/m4a", "audio/webm", "audio/ogg", "audio/flac", "audio/x-flac", "audio/aac", "audio/opus"] as const;
export const audioUploadExtensions = [".mp3", ".wav", ".m4a", ".mp4", ".webm", ".ogg", ".oga", ".flac", ".aac", ".opus"] as const;
const audioUploadFormats = "MP3, WAV, M4A, MP4, WebM, Ogg, FLAC, AAC, or Opus";
export const audioTranslationLimitSeconds = 30;
export const audioTranslationUploadDescription = `${audioUploadFormats}, up to ${multipartFileLimitLabel} and ${audioTranslationLimitSeconds} seconds.`;
export const audioUploadAccept = audioUploadExtensions.join(",");
