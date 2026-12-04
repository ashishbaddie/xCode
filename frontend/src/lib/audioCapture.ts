import type { AudioSource } from "@meetbrief/shared";

export const AUDIO_MIME_TYPE = "audio/pcm";
export const SAMPLE_RATE = 16000;
export const AUDIO_CHUNK_INTERVAL_MS = 100;
// 100ms at 16kHz = 1600 samples * 2 bytes = 3200 bytes
export const CHUNK_BYTE_SIZE = 3200;

export interface RequestedAudio {
  stream: MediaStream;
  audioStreams: MediaStream[];
  videoTrack: MediaStreamTrack | null;
}

export class AudioCaptureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AudioCaptureError";
  }
}

type DisplayMediaDevices = MediaDevices & {
  getDisplayMedia?: (constraints?: {
    video?: boolean | MediaTrackConstraints;
    audio?: boolean | MediaTrackConstraints;
  }) => Promise<MediaStream>;
};

const mediaDevices = (): DisplayMediaDevices | undefined =>
  typeof navigator === "undefined" ? undefined : (navigator.mediaDevices as DisplayMediaDevices | undefined);

export const assertAudioCaptureSupport = (source: AudioSource): string => {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new AudioCaptureError(
      "Audio capture is blocked because this page is not in a secure context. Open MeetBrief over HTTPS or localhost.",
    );
  }

  if (typeof AudioContext === "undefined" && typeof (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext === "undefined") {
    throw new AudioCaptureError(
      "This browser does not support Web Audio. Use the latest Chrome or Edge.",
    );
  }

  const devices = mediaDevices();
  if (!devices) {
    throw new AudioCaptureError(
      "Audio capture is not available in this browser. Use the latest Chrome or Edge.",
    );
  }

  if (source === "mic" && typeof devices.getUserMedia !== "function") {
    throw new AudioCaptureError(
      "Microphone capture is not available in this browser. Use the latest Chrome or Edge.",
    );
  }

  if (source === "tab" && typeof devices.getDisplayMedia !== "function") {
    throw new AudioCaptureError(
      "Browser-tab capture is not available in this browser. Use the latest Chrome or Edge.",
    );
  }

  return AUDIO_MIME_TYPE;
};

export const requestAudioStream = async (source: AudioSource): Promise<RequestedAudio> => {
  const devices = mediaDevices();
  if (!devices) {
    throw new AudioCaptureError(
      "Audio capture is not available in this browser. Use the latest Chrome or Edge.",
    );
  }

  if (source === "mic") {
    const stream = await devices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    if (stream.getAudioTracks().length === 0) {
      stopMediaStream(stream);
      throw new AudioCaptureError(
        "The selected microphone did not provide an audio track. Choose another microphone and try again.",
      );
    }

    return { stream, audioStreams: [stream], videoTrack: null };
  }

  if (typeof devices.getDisplayMedia !== "function") {
    throw new AudioCaptureError(
      "Browser-tab capture is not available in this browser. Use the latest Chrome or Edge.",
    );
  }

  const stream = await devices.getDisplayMedia({ video: true, audio: true });
  if (stream.getAudioTracks().length === 0) {
    stopMediaStream(stream);
    throw new AudioCaptureError(
      "No tab audio was shared. Choose a browser tab and enable “Share tab audio” in the picker.",
    );
  }

  let microphoneStream: MediaStream;
  try {
    microphoneStream = await devices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
  } catch {
    stopMediaStream(stream);
    throw new AudioCaptureError(
      "Microphone permission is required in browser-tab mode so your voice is included.",
    );
  }

  if (microphoneStream.getAudioTracks().length === 0) {
    stopMediaStream(stream);
    stopMediaStream(microphoneStream);
    throw new AudioCaptureError(
      "The microphone did not provide an audio track. Choose a microphone and try again.",
    );
  }

  const combinedStream = new MediaStream([
    ...stream.getTracks(),
    ...microphoneStream.getAudioTracks(),
  ]);

  return {
    stream: combinedStream,
    audioStreams: [
      new MediaStream(stream.getAudioTracks()),
      new MediaStream(microphoneStream.getAudioTracks()),
    ],
    videoTrack: stream.getVideoTracks()[0] ?? null,
  };
};

export const stopMediaStream = (stream: MediaStream | null): void => {
  if (!stream) {
    return;
  }

  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // The track may already be ended; cleanup is best effort.
    }
  }
};

const errorName = (error: unknown): string => {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name;
  }
  return error instanceof Error ? error.name : "";
};

export const getCaptureErrorMessage = (error: unknown, source: AudioSource): string => {
  if (error instanceof AudioCaptureError) {
    return error.message;
  }

  switch (errorName(error)) {
    case "NotAllowedError":
    case "SecurityError":
      return source === "tab"
        ? "Tab sharing was cancelled or denied. Choose a tab and enable “Share tab audio”."
        : "Microphone permission was denied. Allow microphone access in your browser and try again.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return source === "tab"
        ? "No browser tab was selected. Choose a tab and enable “Share tab audio”."
        : "No microphone was found. Connect a microphone and try again.";
    case "NotReadableError":
    case "TrackStartError":
      return source === "tab"
        ? "The selected tab audio could not be captured. Stop other captures and try again."
        : "The microphone is busy in another app. Close it and try again.";
    case "AbortError":
      return "The capture request was cancelled. Try again.";
    case "OverconstrainedError":
      return "The requested microphone settings are not supported. Choose another audio device and try again.";
    default:
      return "Audio capture could not start. Check your browser permissions and try again.";
  }
};
