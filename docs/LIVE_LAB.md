# Live Lab — browser camera acquisition

Live Lab is a local acquisition workspace. It discovers browser-exposed video inputs, previews a selected camera, captures the current decoded frame as PNG, transfers it to manual measurement, and records video using available browser formats. It requests no audio and sends no media to an external service.

## First connection

1. Serve Peer on localhost or HTTPS. Open Live Lab and refresh devices. Camera labels/identifiers may be limited until permission is granted; discovery does not itself request camera access.
2. Select a video input or the browser default, then click Start camera. Grant permission only to the site you intend to use. If a permission prompt is ignored, startup can remain pending; Cancel request invalidates it locally. A stream arriving after cancellation is stopped immediately.
3. Inspect Reported active settings and Reported device capabilities. These are browser/driver reports, not certification of microscope compatibility. Some browsers do not expose capabilities. A frameRate setting is not an independently measured acquisition rate.
4. Optionally request width/height/frame rate. These are ideal requests; negotiated values may differ. Apply to active camera is disabled during recording. Stop the camera before choosing another device.
5. Capture still frame. The PNG uses videoWidth/videoHeight, not the preview's CSS size. It is a browser-decoded video frame, not RAW sensor data or a promise of the sensor's maximum resolution. The inherited measurement limit is 40 MP / 32,767 pixels per side. A PNG larger than the measurement workspace's 20 MB input limit can be downloaded but is not silently resized for transfer.
6. Download the PNG and capture metadata, or Open for measurement. Existing unsaved measurement work still uses its normal replacement confirmation. The new image has no inherited physical calibration or observations; acquisition time, camera label and frame dimensions are recorded as source context. Establish calibration for that exact image separately.
7. Record video, then Stop recording. Wait for final bytes before downloading. The extension follows the reported MIME type; codec/container support varies by browser. Download/discard the previous clip before another recording. Recording may have variable timing, dropped frames or interrupted output; it is not a validated quantitative time series.

## Cleanup and preservation

Stop camera releases its tracks. Leaving Live Lab, hiding the tab, page departure and unmount also stop tracks; an active recording is asked to finish before tracks stop. Leaving the workspace does not start a download. The latest still and clip are retained only in this tab's memory; original image/session downloads remain your durable backup. Object URLs are revoked when media is replaced/discarded or the component unmounts.

Recordings stop after 10 minutes or around 128 MiB to limit memory use. Browser chunk boundaries/final bytes may exceed the size threshold. No streaming-to-disk or background recording is implemented. Download before closing; browser/system crashes can lose memory-only work.

Capture metadata uses the browser wall clock and reported settings; deviceId/groupId are omitted. It does not contain verified physical scale, magnification, hardware trigger timestamps, measured frame rate, uncertainty or biological features. Session hashes verify captured image association, not camera authenticity or authorship.

## Troubleshooting compatibility

- No video input: confirm the OS and camera driver expose a standard video device. Some microscope cameras require proprietary native software or an SDK that browser media APIs cannot use. Peer does not install drivers or implement that SDK.
- Permission denied: review browser/site/OS camera permissions and any embedding policy. Opening the local URL in a full browser may be necessary when an embedded browser does not expose camera access.
- Device busy/unreadable: close competing applications, reconnect and retry. A lost track produces a connection error and cleanup.
- Unsupported request: clear ideal settings or choose another device. A failed update leaves the existing preview available when the track remains live.
- No recorder: still capture may remain usable. Format support is runtime-detected; a supported MIME probe does not guarantee every encoding attempt succeeds.

## Educational and future boundaries

The React component uses a dedicated hook for media resource ownership and pure helpers for constraints, diagnostics, capture and recording events. This separation supports later approved processing of retained frames without altering the acquisition original. Experimental OpenCV.js contour/centroid processing is now available; see [tracking methodology and study guide](TRACKING.md). AI segmentation, validated organism tracking and time-lapse scheduling remain future work. No machine-learning engine or weights are installed.

The existing Code the Dream, CodePath and IBM objectives remain: Python and data structures/file handling, reusable React logic, asynchronous resource cleanup, meaningful tests, provenance, EDA and later independently evaluated models. Browser API practice supplements coursework rather than certifying assignment completion.

Implementation references: [W3C Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/), [W3C MediaStream Recording](https://www.w3.org/TR/mediastream-recording/), [getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia), [track capabilities](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities), and [MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder). Peer code is an original browser API integration; no upstream scientific algorithm was copied or added.
