const WORKLET_CODE = `
class PcmProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetSampleRate = 16000;
    this.inputSampleRate = (options && options.processorOptions && options.processorOptions.inputSampleRate) || 48000;
    this.resampleRatio = this.inputSampleRate === this.targetSampleRate
      ? 1
      : this.inputSampleRate / this.targetSampleRate;
    this.targetChunkSamples = 1600;
    this.pcmBuffer = new Int16Array(this.targetChunkSamples);
    this.pcmIndex = 0;
    this.resamplePos = 0;

    this.port.onmessage = (event) => {
      if (event.data && event.data.type === "flush") {
        if (this.pcmIndex > 0) {
          this.pcmBuffer.fill(0, this.pcmIndex);
          const chunk = new ArrayBuffer(this.targetChunkSamples * 2);
          const view = new DataView(chunk);
          for (let i = 0; i < this.targetChunkSamples; i++) {
            view.setInt16(i * 2, this.pcmBuffer[i], true);
          }
          this.port.postMessage({ type: "chunk", buffer: chunk }, [chunk]);
          this.pcmIndex = 0;
        }
        this.port.postMessage({ type: "flushed" });
      }
    };
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    const channelCount = input.length;
    const channel0 = input[0];
    if (!channel0 || channel0.length === 0) return true;

    const frameCount = channel0.length;

    let mono;
    if (channelCount === 1) {
      mono = channel0;
    } else {
      mono = new Float32Array(frameCount);
      for (let i = 0; i < frameCount; i++) {
        let sum = 0;
        for (let ch = 0; ch < channelCount; ch++) {
          sum += input[ch][i];
        }
        mono[i] = sum / channelCount;
      }
    }

    while (this.resamplePos < frameCount) {
      const idx = Math.floor(this.resamplePos);
      const frac = this.resamplePos - idx;
      const s0 = mono[idx] !== undefined ? mono[idx] : 0;
      const s1 = (idx + 1 < frameCount) ? mono[idx + 1] : s0;
      const sample = s0 + (s1 - s0) * frac;

      const clamped = Math.max(-1, Math.min(1, sample));
      const int16Sample = clamped < 0 ? clamped * 32768 : clamped * 32767;

      this.pcmBuffer[this.pcmIndex++] = Math.trunc(int16Sample);
      this.resamplePos += this.resampleRatio;

      if (this.pcmIndex >= this.targetChunkSamples) {
        const chunk = new ArrayBuffer(this.targetChunkSamples * 2);
        const view = new DataView(chunk);
        for (let i = 0; i < this.targetChunkSamples; i++) {
          view.setInt16(i * 2, this.pcmBuffer[i], true);
        }
        this.port.postMessage({ type: "chunk", buffer: chunk }, [chunk]);
        this.pcmIndex = 0;
      }
    }

    this.resamplePos -= frameCount;
    return true;
  }
}

registerProcessor("pcm-worklet-processor", PcmProcessor);
`;

export class PcmRecorder {
  private audioContext: AudioContext | null = null;
  private sourceNodes: MediaStreamAudioSourceNode[] = [];
  private sourceGains: GainNode[] = [];
  private compressorNode: DynamicsCompressorNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private muteNode: GainNode | null = null;
  private active = false;

  constructor(
    private readonly streams: readonly MediaStream[],
    private readonly onChunk: (buffer: ArrayBuffer) => void,
    private readonly onError: (error: Error) => void,
  ) {}

  async start(): Promise<void> {
    if (this.active) return;

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("Web Audio API is not supported in this browser.");
    }

    const audioTracks = this.streams.flatMap((stream) => stream.getAudioTracks());
    if (!audioTracks.some((track) => track.readyState === "live")) {
      throw new Error("The selected audio source has no active audio track.");
    }

    const audioContext = new AudioContextClass({ sampleRate: 16000 });
    this.audioContext = audioContext;

    const actualSampleRate = audioContext.sampleRate;
    if (!Number.isFinite(actualSampleRate) || actualSampleRate <= 0) {
      throw new Error("The browser reported an invalid audio sample rate.");
    }

    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const blob = new Blob([WORKLET_CODE], { type: "application/javascript" });
    const workletUrl = URL.createObjectURL(blob);
    try {
      await audioContext.audioWorklet.addModule(workletUrl);
    } finally {
      URL.revokeObjectURL(workletUrl);
    }

    this.workletNode = new AudioWorkletNode(audioContext, "pcm-worklet-processor", {
      processorOptions: {
        inputSampleRate: actualSampleRate,
      },
    });

    this.muteNode = audioContext.createGain();
    this.muteNode.gain.value = 0;

    this.compressorNode = audioContext.createDynamicsCompressor();
    this.compressorNode.threshold.value = -12;
    this.compressorNode.knee.value = 12;
    this.compressorNode.ratio.value = 4;
    this.compressorNode.attack.value = 0.003;
    this.compressorNode.release.value = 0.25;

    const sourceGain = 1 / Math.max(1, this.streams.length);
    for (const stream of this.streams) {
      const sourceNode = audioContext.createMediaStreamSource(stream);
      const gainNode = audioContext.createGain();
      gainNode.gain.value = sourceGain;
      sourceNode.connect(gainNode);
      gainNode.connect(this.compressorNode);
      this.sourceNodes.push(sourceNode);
      this.sourceGains.push(gainNode);
    }

    this.workletNode.port.onmessage = (event: MessageEvent) => {
      if (!this.active) return;
      if (event.data?.type === "chunk" && event.data.buffer) {
        this.onChunk(event.data.buffer);
      }
    };

    this.workletNode.onprocessorerror = () => {
      if (this.active) {
        this.onError(new Error("AudioWorklet processing error occurred."));
      }
    };

    this.compressorNode.connect(this.workletNode);
    this.workletNode.connect(this.muteNode);
    this.muteNode.connect(audioContext.destination);

    this.active = true;
  }

  async stop(): Promise<void> {
    if (!this.active) return;
    this.active = false;

    if (this.workletNode) {
      await new Promise<void>((resolve) => {
        this.workletNode!.port.onmessage = (event: MessageEvent) => {
          if (event.data?.type === "chunk" && event.data.buffer) {
            this.onChunk(event.data.buffer);
          }
          if (event.data?.type === "flushed") {
            resolve();
          }
        };
        this.workletNode!.port.postMessage({ type: "flush" });
      });
    }

    this.cleanup();
  }

  cleanup(): void {
    this.active = false;

    for (const sourceNode of this.sourceNodes) {
      try {
        sourceNode.disconnect();
      } catch {
        // Cleanup best effort
      }
    }
    this.sourceNodes = [];

    for (const gainNode of this.sourceGains) {
      try {
        gainNode.disconnect();
      } catch {
        // Cleanup best effort
      }
    }
    this.sourceGains = [];

    if (this.compressorNode) {
      try {
        this.compressorNode.disconnect();
      } catch {
        // Cleanup best effort
      }
      this.compressorNode = null;
    }

    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // Cleanup best effort
      }
      this.workletNode = null;
    }

    if (this.muteNode) {
      try {
        this.muteNode.disconnect();
      } catch {
        // Cleanup best effort
      }
      this.muteNode = null;
    }

    if (this.audioContext && this.audioContext.state !== "closed") {
      try {
        void this.audioContext.close();
      } catch {
        // Cleanup best effort
      }
      this.audioContext = null;
    }
  }
}
