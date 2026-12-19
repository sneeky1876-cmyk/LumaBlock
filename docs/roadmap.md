# Roadmap

1. **Validate everyday browsing and begin Twitch testing.** Assemble opt-in test cases for sign-in, checkout, embedded frames and streaming. Measure Twitch live, VOD and channel-switch playback with protection on and off. Record startup time, stalls, dropped frames, quality switches and visible ad breaks locally. Establish a CPU and memory baseline before shipping more page logic.
2. **Improve filter fidelity.** Add scoped exceptions, resource types and third-party conditions with regression fixtures. Introduce temporary site pauses and a local troubleshooting view for broken pages. Evaluate packaged statistics and a signed store build separately from developer-mode feedback.
3. **Pilot Twitch first.** Isolate player-specific behavior behind an opt-in switch. Preserve the native player and fall back automatically when playback degrades. Require repeated compatibility and buffering tests before enabling it by default. Apply the same evaluation to YouTube separately.
4. **Expand optional page tools.** Explore cookie rejection, an element picker, distraction controls, sponsor skipping and local detection. Require explicit permission for any external segment service.
5. **Extend privacy controls.** Explore local analytics and opt-in sync of selected preferences. Exclude site activity by default and document any new data flow before release.
