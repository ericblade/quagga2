# CameraAccess API {#cameraaccess-api}

Quagga2 exposes a `CameraAccess` API for direct control of camera functionality. This API provides shortcuts for commonly used camera operations.

**Access**: `Quagga.CameraAccess`

## Overview {#overview}

The CameraAccess API allows you to:

- Request and release camera access
- Enumerate available video devices
- Control the camera torch and zoom
- Get information about active video streams and tracks

For a working example, see [Control the Camera Torch and Zoom](../how-to-guides/camera-settings.md).
The capability checks and getters are synchronous. Changing the torch or zoom returns a promise.

## Methods {#methods}

### `CameraAccess.request(videoElement, constraints)` {#cameraaccess-request}

Initializes the camera and starts playback.

**Parameters**:

- `videoElement` (HTMLVideoElement | null) - Video element to display camera stream. If `null`, camera initializes but remains invisible.
- `constraints` (MediaTrackConstraints, optional) - Camera selection and configuration constraints.

**Returns**: `Promise<void>` - Resolves when camera is ready, rejects on error.

**Example**:

```javascript
const video = document.querySelector('#camera-video');

// Request camera with default constraints
await Quagga.CameraAccess.request(video);

// Request specific camera
await Quagga.CameraAccess.request(video, {
  facingMode: 'environment',  // Back camera on mobile
  width: { ideal: 1280 },
  height: { ideal: 720 }
});

// Request camera by device ID
const deviceId = 'abc123...';
await Quagga.CameraAccess.request(video, { deviceId });

// Initialize camera without displaying (for probing)
await Quagga.CameraAccess.request(null);
```

**Use cases**:

- Start camera before Quagga initialization
- Probe camera availability and permissions
- Initialize camera without displaying video

### `CameraAccess.release()` {#cameraaccess-release}

Stops the video stream and releases all camera resources.

**Returns**: `Promise<void>` - Resolves when all tracks are stopped and resources released.

**Example**:

```javascript
// Stop camera
await Quagga.CameraAccess.release();
console.log('Camera released');
```

**Behavior**:

1. Pauses the video element
2. Stops all tracks in the media stream
3. Releases camera for use by other applications

**Note**: Always call `release()` when finished with the camera to free system resources.

### `CameraAccess.enumerateVideoDevices(constraints?)` {#cameraaccess-enumeratevideodevices}

Lists all available video input devices (cameras), optionally filtered by constraints.

**Parameters**:

- `constraints` (MediaTrackConstraints, optional) - Constraints to filter devices. When provided, only devices that can satisfy the given constraints will be returned.

**Returns**: `Promise<MediaDeviceInfo[]>` - Array of video device information.

**Example**:

```javascript
// Get all video devices
const devices = await Quagga.CameraAccess.enumerateVideoDevices();

devices.forEach(device => {
  console.log('Device:', device.label);
  console.log('Device ID:', device.deviceId);
  console.log('Group ID:', device.groupId);
});

// Example output:
// Device: Front Camera
// Device ID: abc123...
// Device: Back Camera
// Device ID: def456...
```

**Filtering devices with constraints**:

```javascript
// Get only devices that support a minimum resolution
const hdDevices = await Quagga.CameraAccess.enumerateVideoDevices({
  width: { min: 1280 },
  height: { min: 720 }
});

// Get only back-facing cameras
const backCameras = await Quagga.CameraAccess.enumerateVideoDevices({
  facingMode: 'environment'
});

// Eliminate wide-angle only cameras by specifying aspect ratio
const standardCameras = await Quagga.CameraAccess.enumerateVideoDevices({
  aspectRatio: { ideal: 1.777 }  // 16:9
});
```

**Use cases**:

- Build camera selector UI
- Detect available cameras before initialization
- Check for front/back camera availability on mobile
- Filter out cameras that don't meet quality requirements
- Eliminate wide-angle cameras that may not be suitable for barcode scanning

**Note**: Device labels may be empty strings until camera permission is granted. When using constraints, the method will request temporary access to each device to test if it satisfies the constraints.

### `CameraAccess.getActiveStreamLabel()` {#cameraaccess-getactivestreamlabel}

Gets the label of the currently active video track.

**Returns**: `string` - Label of active video track (e.g., "Back Camera", "USB Camera").

**Example**:

```javascript
const label = Quagga.CameraAccess.getActiveStreamLabel();
console.log('Using camera:', label);
// Output: "Using camera: Back Camera"
```

**Use cases**:

- Display which camera is currently active
- Verify correct camera is being used
- Logging and debugging

### `CameraAccess.getActiveStream()` {#cameraaccess-getactivestream}

Gets the complete MediaStream object for the currently active video.

**Returns**: `MediaStream | null` - The active MediaStream object, or `null` if no camera is active.

**Example**:

```javascript
const stream = Quagga.CameraAccess.getActiveStream();

if (stream) {
  console.log('Stream ID:', stream.id);
  console.log('Stream active:', stream.active);
  console.log('Video tracks:', stream.getVideoTracks().length);
  console.log('Audio tracks:', stream.getAudioTracks().length);

  // Clone the stream
  const clonedStream = stream.clone();
}

// Pass stream to WebRTC peer connection
if (stream?.active) {
  peerConnection.addStream(stream);
}
```

**Use cases**:

- Pass the stream to WebRTC peer connections
- Clone the stream for multiple consumers
- Check if the stream is still active via `stream.active`
- Access the stream ID
- Work with all tracks (video and audio) in the stream

**Note**: For accessing just the video track, use `getActiveTrack()` instead.

### `CameraAccess.getActiveTrack()` {#cameraaccess-getactivetrack}

Gets the MediaStreamTrack for the currently active video.

**Returns**: `MediaStreamTrack | null` - Active video track object, or `null` if no camera is active.

**Example**:

```javascript
const track = Quagga.CameraAccess.getActiveTrack();

if (track) {
  console.log('Track state:', track.readyState);
  console.log('Track settings:', track.getSettings());
  console.log('Track capabilities:', track.getCapabilities?.());
  const settings = track.getSettings();
  console.log(`Resolution: ${settings.width}x${settings.height}`);
}
```

**Use cases**:

- Access advanced track capabilities
- Monitor track state
- Apply additional constraints
- Access camera capabilities (zoom, focus, etc.)

### `CameraAccess.hasTorch()` {#cameraaccess-hastorch}

Returns `true` if the active camera advertises a switchable torch. Returns
`false` without a camera or if the torch is unavailable or fixed in one state.

### `CameraAccess.getTorch()` {#cameraaccess-gettorch}

Returns the reported torch state as `true` (on), `false` (off) or `null`
(no active camera or no reported state). Check `hasTorch()` to decide
whether to show a toggle.

### `CameraAccess.hasZoom()` {#cameraaccess-haszoom}

Returns `true` when the active camera exposes an adjustable zoom range.
This is equivalent to `CameraAccess.getZoomRange() !== null`.

### `CameraAccess.getZoomRange()` {#cameraaccess-getzoomrange}

Returns an object with numeric `min` and `max` bounds and an optional `step`.
Returns `null` if the track is missing, the browser omits either bound or
the range is fixed. The browser supplies these values as a
[MediaSettingsRange dictionary](https://www.w3.org/TR/image-capture/).

### `CameraAccess.getZoom()` {#cameraaccess-getzoom}

Returns the current zoom level as a number in the camera's units, or `null`
when the camera or setting is unavailable. A fixed zoom level can still be
reported when `hasZoom()` is false.

### `CameraAccess.setZoom(zoom)` {#cameraaccess-setzoom}

Requests a numeric zoom level using the active track's advanced constraints.
Choose a value within the camera's range and follow its step when supplied.
Quagga passes the value through unchanged.

Returns `Promise<void>`. Without an active track it resolves immediately.
If the browser rejects the request, the promise rejects with the browser's
error. A browser can ignore a constraint, so use `getZoom()` to check the result.

```javascript
const camera = Quagga.CameraAccess;
const range = camera.getZoomRange();
if (range) {
  await camera.setZoom(range.max);
  console.log('Reported zoom', camera.getZoom());
}
```

### `CameraAccess.enableTorch()` {#cameraaccess-enabletorch}

Turns on the camera torch (flash).

**Returns**: `Promise<void>` - Resolves after the request or immediately if there is no active track. Rejects if the camera request fails.

**Example**:

```javascript
try {
  await Quagga.CameraAccess.enableTorch();
  console.log('Reported torch state:', Quagga.CameraAccess.getTorch());
} catch (error) {
  console.error('Failed to enable torch:', error);
}
```

**Browser support** depends on the device, browser and selected camera.
See [platform notes and capability checks](../how-to-guides/camera-settings.md).

**Requirements**:

- Camera must support torch capability
- Camera must be actively streaming
- Browser must support torch constraint

**Note**: Always wrap in try-catch as not all devices support torch.

### `CameraAccess.disableTorch()` {#cameraaccess-disabletorch}

Turns off the camera torch (flash).

**Returns**: `Promise<void>` - Resolves after the request or immediately if there is no active track. Rejects if the camera request fails.

**Example**:

```javascript
try {
  await Quagga.CameraAccess.disableTorch();
  console.log('Reported torch state:', Quagga.CameraAccess.getTorch());
} catch (error) {
  console.error('Failed to disable torch:', error);
}
```

**Browser Support**: Same as `enableTorch()`.

## Complete Example {#complete-example}

```javascript
// Enumerate cameras and let user choose
const devices = await Quagga.CameraAccess.enumerateVideoDevices();
const backCamera = devices.find(d => d.label.includes('back'));

// Initialize camera
const video = document.querySelector('#video');
await Quagga.CameraAccess.request(video, {
  deviceId: backCamera.deviceId
});

console.log('Active camera:', Quagga.CameraAccess.getActiveStreamLabel());

// Enable torch for better scanning in dark environments
try {
  await Quagga.CameraAccess.enableTorch();
} catch (error) {
  console.log('Torch not available');
}

// ... use camera for scanning ...

// Cleanup
await Quagga.CameraAccess.disableTorch();
await Quagga.CameraAccess.release();
```

## Torch Control in Live Scanning {#torch-control}

Use `enableTorch()` and `disableTorch()` while the track is active.
Browsers can ignore unsupported constraints. See the
[torch toggle example](../how-to-guides/camera-settings.md) for capability checks
and how to read back the reported state.

## Advanced Camera Control {#advanced-camera-control}

Use `getZoomRange()`, `getZoom()` and `setZoom()` as shown in the
[zoom slider example](../how-to-guides/camera-settings.md). For additional
controls such as focus, access the track with `getActiveTrack()`.

Read more: [MediaStreamTrack Capabilities](https://www.oberhofer.co/mediastreamtrack-and-its-capabilities)

## Error Handling {#error-handling}

Always handle errors when using CameraAccess methods:

```javascript
try {
  await Quagga.CameraAccess.request(video);
} catch (error) {
  if (error.name === 'NotAllowedError') {
    console.error('Camera permission denied');
  } else if (error.name === 'NotFoundError') {
    console.error('No camera found');
  } else {
    console.error('Camera error:', error);
  }
}
```

## Related {#related}

- [Browser Support](browser-support.md) - Camera compatibility information
- [Configuration Reference](configuration.md) - Camera configuration in Quagga.init()
- [API Documentation](api.md) - Main Quagga API methods
- [Tips & Tricks](../how-to-guides/tips-and-tricks.md) - Camera optimization tips

---

[← Back to Reference](index.md)
