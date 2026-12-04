interface AudioWorkletProcessorOptions {
  processorOptions?: Record<string, unknown>;
}

declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
}

declare function registerProcessor(
  name: string,
  processorCtor: typeof AudioWorkletProcessor,
): void;

class AssemblyWorkletProcessor extends AudioWorkletProcessor {
  private buffer: Float32Array;
  private writeIndex = 0;
  // 1600 Hz / 10 = 1600 samples for 100ms at 16kHz
  private targetChunkSize = 1600;
  private inputSampleRate = 48000;
  private resampleRatio = 1;
  private resamplePos = 0;

  constructor(options?: AudioWorkletProcessorOptions) {
    super();
    if (options?.processorOptions?.sampleRate) {
      this.inputSampleRate = Number(options.processorOptions.sampleRate);
    }
    this.resampleRatio = this.inputSampleRate / 16000;
    this.buffer = new Float32Array(this.targetChunkSize * Math.ceil(this.resampleRatio) + 1024);
  }

  process(inputs: Float32Array[][], _outputs: Float32Array[][], _parameters: Record<string, Float32Array>): boolean {
    const input = inputs[0];
    if (!input || input.length === 0) {
      return true;
    }

    // Downmix multi-channel to mono
    const channelCount = input.length;
    const channel0 = input[0];
    if (!channel0) {
      return true;
    }
    const frameCount = channel0.length;

    const mono = new Float32Array(frameCount);
    if (channelCount === 1) {
      mono.set(channel0);
    } else {
      for (let i = 0; i < frameCount; i++) {
        let sum = 0;
        for (let ch = 0; ch < channelCount; ch++) {
          sum += input[ch]?.[i] ?? 0;
        }
        mono[i] = sum / channelCount;
      }
    }

    // Resample from inputSampleRate to 16000 Hz using linear interpolation
    while (this.resamplePos < frameCount) {
      const idx = Math.floor(this.resamplePos);
      const frac = this.resamplePos - idx;
      const s0 = mono[idx] ?? 0;
      const s1 = idx + 1 < frameCount ? (mono[idx + 1] ?? s0) : s0;
      const val = s0 + (s1 - s0) * frac;

      this.buffer[this.writeIndex++] = val;
      this.resamplePos += this.resampleRatio;

      if (this.writeIndex >= this.targetChunkSize) {
        const chunk = new Float32Array(this.targetChunkSize);
        chunk.set(this.buffer.subarray(0, this.targetChunkSize));
        this.port.postMessage(chunk);

        const leftover = this.writeIndex - this.targetChunkSize;
        if (leftover > 0) {
          this.buffer.copyWithin(0, this.targetChunkSize, this.writeIndex);
        }
        this.writeIndex = leftover;
      }
    }

    this.resamplePos -= frameCount;
    return true;
  }
}

registerProcessor("assembly-worklet-processor", AssemblyWorkletProcessor);
