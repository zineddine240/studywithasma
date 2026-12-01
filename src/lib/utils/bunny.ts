export function getBunnyEmbedUrl(libraryId: string, videoId: string): string {
  if (!libraryId || !videoId) return "";
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}?autoplay=false&loop=false&muted=false&preload=true&responsive=true`;
}

export function getBunnyThumbnailUrl(libraryId: string, videoId: string): string {
  if (!libraryId || !videoId) return "";
  return `https://vz-${libraryId}.b-cdn.net/${videoId}/thumbnail.jpg`;
}

export function formatVideoDuration(seconds: number | null | undefined): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const totalSeconds = Math.round(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export interface BunnyStageInfo {
  label: string;
  message: string;
  isPlayable: boolean;
}

/**
 * Returns an appropriate live stage label and message from Bunny Stream's numeric
 * status code, encodeProgress (0-100), and availableResolutions.
 * Bunny codes: 0=Created, 1=Uploaded, 2=Processing, 3=Transcoding, 4=Finished, 5=Error, 6=UploadFailed
 */
export function getBunnyEncodingStage(params: {
  bunnyStatus?: number | null;
  encodeProgress?: number | null;
  availableResolutions?: string | null;
}): BunnyStageInfo {
  const { bunnyStatus, encodeProgress, availableResolutions } = params;
  const progress = typeof encodeProgress === "number" ? Math.max(0, Math.min(100, encodeProgress)) : null;
  const resolutions = availableResolutions?.trim() || "";
  const isPlayable = Boolean(resolutions) || bunnyStatus === 4 || (progress !== null && progress >= 100);

  if (bunnyStatus === 5 || bunnyStatus === 6) {
    return {
      label: "Failed",
      message: "Bunny Stream reported an encoding error. Please replace the video.",
      isPlayable: false,
    };
  }

  if (bunnyStatus === 4 || (progress !== null && progress >= 100)) {
    return {
      label: "Ready",
      message: resolutions
        ? `Encoding complete (100%) · Available in ${resolutions}`
        : "Encoding complete (100%) · Ready for students",
      isPlayable: true,
    };
  }

  if (bunnyStatus === 3) {
    const pctText = progress !== null ? `${progress}%` : "in progress";
    return {
      label: "Encoding",
      message: resolutions
        ? `Encoding higher resolutions (${pctText}) · Playable now in ${resolutions}`
        : `Transcoding video resolutions (${pctText})...`,
      isPlayable,
    };
  }

  if (bunnyStatus === 2) {
    const pctText = progress !== null && progress > 0 ? ` (${progress}%)` : "";
    return {
      label: "Processing",
      message: `Analyzing video and audio streams${pctText}...`,
      isPlayable: false,
    };
  }

  if (bunnyStatus === 1) {
    return {
      label: "Uploaded",
      message: "Upload received by Bunny Stream — initializing encoder...",
      isPlayable: false,
    };
  }

  if (bunnyStatus === 0) {
    return {
      label: "Queued",
      message: "Queued in Bunny Stream — waiting for an encoder slot...",
      isPlayable: false,
    };
  }

  return {
    label: "Checking",
    message: "Checking live encoding status with Bunny Stream...",
    isPlayable: false,
  };
}
