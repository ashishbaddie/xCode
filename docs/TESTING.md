# Acceptance and Integration Checklist

## Foundation
- [ ] Both apps start; REST health and socket connect through Vite proxy.
- [ ] Session persists; private REST and socket actions reject another workspace.
- [ ] Production skeleton works over HTTPS/WSS.

## Capture (repeat in Chrome and Edge)
- [ ] Consent before requesting capture; visible indicator throughout recording.
- [ ] Microphone mode captures actual speech.
- [ ] Shared browser tab mode captures actual tab audio; choose Share tab audio.
- [ ] Denied permission and missing audio track handled; no video upload.
- [ ] Stop/unmount/error releases tracks, nodes and timers; sharing-ended event handled.

## Streaming
- [ ] Wait for meeting:ready; actual provider-compatible binary audio, ordered sequence.
- [ ] Live words appear while speaking; measure spoken-word-to-visible-interim latency using a screen/audio recording or stopwatch. Test several phrases in both modes; report observed values and worst case; target every observed lag <2 s. No invented metrics.
- [ ] Real two-person speech yields distinct speaker labels and every displayed line has timestamp and speaker field. Verify final labels; disclose temporarily unknown speakers.
- [ ] Interim text replaces prior hypothesis; final segments deduplicated and ordered.
- [ ] Disconnect/provider error visible; no silent replay or fake output.

## Stop and AI
- [ ] Last chunk sent before stop; backend drains through lastSequence and awaits provider finalization.
- [ ] Final spoken sentence retained; final transcript persisted before LLM call.
- [ ] Summary, decisions and action items appear automatically; unknown owners/deadlines not invented.
- [ ] Empty transcript and provider failure handled honestly.

## Sharing and deployment
- [ ] Notes persist after refresh and backend restart.
- [ ] Public link opens on separate device/incognito without workspace session.
- [ ] Public response exposes only PublicNotes; cannot mutate data or access private transcript.
- [ ] No raw audio/video saved; no provider keys in frontend bundle or logs.
- [ ] Desktop Chrome and Edge tested on deployed HTTPS app; WSS connects.
- [ ] Optional deletion, if implemented, removes transcript/notes and invalidates token.

## Demo gate
- [ ] All official requirements above passed using real APIs.
- [ ] Live two-person conversation rehearsed, including decisions and tasks.
- [ ] Judges can open shared link independently.
- [ ] No production mocks; report any unmet requirements, measured lag and known limitations.
