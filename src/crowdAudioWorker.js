// Renders the crowd's buffers (src/crowdAudioSynth.js) off the main thread, so a watched game never waits on them. src/crowdAudio.js
// loads it inline (no extra download) and sends one job at a time; each answer hands its Float32Arrays back without a copy.
import { renderJob } from './crowdAudioSynth.js';

self.onmessage = e => {
  const { id, job } = e.data;
  try {
    const out = renderJob(job);
    self.postMessage(
      { id, out },
      out.map(a => a.buffer),
    );
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
