# Configuration Reference {#configuration-reference}

Complete reference for all Quagga2 configuration options.

## Configuration Object Structure {#configuration-object-structure}

The configuration object passed to `Quagga.init()` defines all aspects of barcode detection and decoding:

```javascript
{
  locate: true,
  inputStream: { ... },
  frequency: 10,
  liveErrorAction: 'continue',
  decoder: { ... },
  locator: { ... },
  debug: false
}
```

## Top-Level Properties {#top-level-properties}

### `locate` {#locate}

**Type**: `boolean`

**Default**: `true`

**Description**: Controls whether Quagga attempts to locate the barcode in the image.

**When to use `true`** (default):

- Barcode position is unknown
- Barcode can be anywhere in the frame
- Barcode may be rotated
- Best accuracy for varied conditions

**When to use `false`**:

- Barcode position is fixed and known
- Using a guide/overlay to position barcode
- Performance is critical
- Barcode is always centered and aligned
- Device lacks auto-focus (blurry images make localization unstable)

**Example**:

```javascript
Quagga.init({
  locate: false,  // Expect barcode in center
  inputStream: {
    area: {  // Define scan area
      top: "25%",
      right: "25%",
      left: "25%",
      bottom: "25%"
    }
  }
});
```

**Performance Impact**: Disabling `locate` significantly improves performance but requires barcode to be properly positioned.

### `inputStream` {#inputstream}

**Type**: `object`

**Description**: Defines the source of images/video for barcode detection.

See [inputStream Configuration](#inputstream-configuration) below for complete details.

### `frequency` {#frequency}

**Type**: `number` (optional)

**Default**: `60` scans per second for live camera input.

Quagga checks the time on each `requestAnimationFrame` callback and scans at
most once per callback. The display refresh rate and processing time can limit
throughput. A scan can also reuse a camera frame if the camera is slower.

Quagga waits for a scan to finish before reusing its image buffer. The minimum
interval runs from the start of the scan. Missed scans are skipped. At 10 scans
per second, a scan that takes 80 ms leaves about 20 ms before the next one is
eligible. If it takes 250 ms, scanning can resume on the next animation frame.
An asynchronous reader must settle its promise to release the buffer.

For example, on a 90 Hz display, animation frames arrive about 11 ms apart.
At the default 60 scans per second, the next frame arrives too soon for
another scan. Scanning every second frame gives about 45 scans per second.

Omitting `frequency` or setting it to `0` selects 60. There is no dedicated
unlimited setting. For benchmarks, choose a value at least as high as the
display refresh rate. This setting has no effect on `decodeSingle()`.

**Example**:

```javascript
Quagga.init({
  frequency: 10  // Process max 10 frames per second
});
```

**Use cases**:

- Limit CPU usage on long-running sessions
- Reduce battery drain on mobile devices
- Throttle processing when high frame rate isn't needed

### `liveErrorAction` {#liveerroraction}

**Type** `'continue' | 'pause' | 'stop'`

**Default** `'continue'`

Choose what happens when processing a live camera frame throws or rejects.
For example, a custom scan-line processor may throw or a whole-image reader
may reject its promise. A missing frame or a scan without a barcode is normal
and does not trigger this option.

| Value | What happens | How to resume |
| --- | --- | --- |
| `'continue'` | Skip the failed scan and try the next eligible frame. | Automatic |
| `'pause'` | Suspend scanning and leave the camera open. | Call `Quagga.start()` after addressing the error. |
| `'stop'` | Stop scanning and release the camera. | Initialize the camera again before starting. |

```javascript
await Quagga.init({
  inputStream: { type: 'LiveStream', target: document.querySelector('#scanner') },
  liveErrorAction: 'pause',
  decoder: { readers: ['ean_reader'] }
});
Quagga.start();
```

Quagga logs the original error to the console once per consecutive series of
failed updates. The next successful update resets that limit, even if no barcode
was found. The option applies to the live update itself. Initialization errors,
`decodeSingle()` failures and asynchronous work launched independently by
application event handlers keep their existing behavior.

### `decoder` {#decoder}

**Type**: `object`

**Description**: Configuration for barcode decoding.

See [Decoder Configuration](#decoder-configuration) below for complete details.

### `locator` {#locator}

**Type**: `object`

**Description**: Configuration for barcode localization algorithm.

See [Locator Configuration](#locator-configuration) below for complete details.

### `debug` {#debug}

**Type**: `boolean`

**Default**: `false`

**Description**: Enables global debug mode. When `true` and running development build:

- Enables additional logging
- Allows visual debug flags to work

**Note**: More fine-grained debug control is available via `inputStream.debug`, `decoder.debug`, and `locator.debug`. See [Debug Flags Guide](../how-to-guides/use-debug-flags.md).

### `canvas` {#canvas}

**Type**: `object`

**Description**: Configuration for canvas elements used by Quagga.

See [Canvas Configuration](#canvas-configuration) below for complete details.

## inputStream Configuration {#inputstream-configuration}

Controls the source and properties of the image/video stream.

### inputStream Structure {#inputstream-structure}

```javascript
inputStream: {
  type: "LiveStream",
  target: document.querySelector('#scanner'),  // or '#scanner'
  constraints: {
    width: 640,
    height: 480,
    facingMode: "environment",
    deviceId: "abc123...",
    aspectRatio: 1.333
  },
  area: {
    top: "0%",
    right: "0%",
    left: "0%",
    bottom: "0%"
  },
  singleChannel: false,
  halfSample: false,  // Browser only, affects both localization and decoding
  debug: {
    showImageDetails: false
  }
}
```

### `inputStream.type` {#inputstream-type}

**Type**: `string`

**Options**: `"LiveStream"` | `"VideoStream"` | `"ImageStream"`

**Description**: Type of input source.

**LiveStream** (default):

- Uses `getUserMedia` for live camera
- Real-time barcode scanning
- Requires camera permission

**VideoStream**:

- Processes a pre-recorded video file
- Useful for testing

**ImageStream**:

- Processes static images
- Can use file paths or data URLs

### `inputStream.target` {#inputstream-target}

**Type**: `HTMLElement | string`

**Description**: DOM element or CSS selector where Quagga renders the video/canvas.

**Examples**:

```javascript
// Direct element reference
target: document.querySelector('#scanner-container')

// CSS selector
target: '#scanner-container'

// Default if omitted: '#interactive.viewport'
```

### `inputStream.constraints` {#inputstream-constraints}

**Type**: `object`

**Description**: MediaStream constraints for camera selection and configuration. Follows [MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints) spec.

**Common Properties**:

```javascript
constraints: {
  width: { ideal: 1280 },      // Preferred width
  height: { ideal: 720 },      // Preferred height
  facingMode: "environment",    // "user" (front) or "environment" (back)
  deviceId: "abc123...",        // Specific camera by ID
  aspectRatio: { ideal: 1.777 } // 16:9 aspect ratio
}
```

**Constraint Types**:

```javascript
// Exact value (strict)
width: { exact: 1920 }

// Ideal value (preferred, not required)
width: { ideal: 1920 }

// Range
width: { min: 640, max: 1920 }

// Simple value (treated as ideal)
width: 1280
```

**facingMode**:

- `"user"` - Front-facing camera (selfie camera)
- `"environment"` - Back-facing camera (main camera)
- `{ exact: "environment" }` - Require specific camera (fails if unavailable)

**Example - High Resolution**:

```javascript
constraints: {
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  facingMode: "environment"
}
```

**Example - Specific Camera**:

```javascript
// First, enumerate devices
const devices = await Quagga.CameraAccess.enumerateVideoDevices();
const backCamera = devices.find(d => d.label.includes('back'));

// Then use deviceId
constraints: {
  deviceId: { exact: backCamera.deviceId }
}
```

### `inputStream.area` {#inputstream-area}

**Type**: `object`

**Description**: Defines rectangular region for detection/localization as percentage offsets. Also supports visual styling options for the scan area.

**Structure**:

```javascript
area: {
  top: "0%",     // Offset from top
  right: "0%",   // Offset from right
  left: "0%",    // Offset from left
  bottom: "0%",  // Offset from bottom
  borderColor: undefined,  // Border color (draws border when defined)
  borderWidth: undefined,  // Border width in pixels (draws border when > 0)
  backgroundColor: undefined  // Background fill color
}
```

**Example - Center Rectangle with Border**:

```javascript
area: {
  top: "25%",
  right: "25%",
  left: "25%",
  bottom: "25%",
  borderColor: "rgba(0, 255, 0, 0.7)",  // Green border
  borderWidth: 3
}
// Results in a 50% x 50% rectangle in the center with a green border
```

**Example - Scan Area with Background Tint**:

```javascript
area: {
  top: "10%",
  right: "10%",
  left: "10%",
  bottom: "10%",
  borderColor: "red",
  borderWidth: 2,
  backgroundColor: "rgba(0, 255, 0, 0.1)"  // Light green tint
}
```

**Use cases**:

- Restrict scanning to specific area
- Guide user with visual overlay showing scan region
- Improve performance by processing less pixels
- Required when `locate: false` to define scan region

#### `inputStream.area.borderColor` {#inputstream-area-bordercolor}

**Type**: `string`

**Default**: `undefined` (no border drawn)

**Description**: Color of the area border. When defined, draws a rectangle on the overlay canvas showing the scan area boundaries. Requires `canvas.createOverlay: true` (default). Can be any valid CSS color value.

**Example**:

```javascript
area: {
  top: '25%',
  bottom: '25%',
  borderColor: 'red'  // Red border
  // or: 'rgba(255, 0, 0, 0.7)'  // Semi-transparent red
}
```

#### `inputStream.area.borderWidth` {#inputstream-area-borderwidth}

**Type**: `number`

**Default**: `undefined` (uses default of 2 when borderColor is defined)

**Description**: Width of the area border line in pixels. When defined with a value > 0, draws a rectangle on the overlay canvas.

**Example**:

```javascript
area: {
  top: '25%',
  bottom: '25%',
  borderColor: 'green',
  borderWidth: 5  // Thicker border for visibility
}
```

#### `inputStream.area.backgroundColor` {#inputstream-area-backgroundcolor}

**Type**: `string`

**Default**: `undefined` (no background fill)

**Description**: Background color to fill the scan area. Can be any valid CSS color value. Useful for tinting the scan area to make it more visible.

**Example**:

```javascript
area: {
  top: '10%',
  right: '10%',
  bottom: '10%',
  left: '10%',
  backgroundColor: 'rgba(0, 255, 0, 0.1)'  // Light green tint
}
```

#### Drawing Behavior {#inputstream-area-drawing}

- When `locate: false`: the scanner area is drawn on the overlay canvas every processed frame (if `canvas.createOverlay: true`). Use `borderColor`/`borderWidth` for the outline and `backgroundColor` for a translucent fill.
- When `locate: true`: the area values can constrain processing internally, but the area overlay is not drawn by default.
- Public API: you can trigger drawing yourself at any time via `Quagga.drawScannerArea()`, which uses the configured `inputStream.area` and draws the actual adjusted scanning area.
- Requirement: the overlay canvas must exist (`canvas.createOverlay: true`).

> **Note**: When `locate: false`, the actual adjusted scanning area dimensions (after patch alignment) are available in `result.boxes[0]` within callbacks like `onProcessed`. These dimensions may differ slightly from percentage-based calculations due to rounding to patch size multiples. See [Result Properties](#result-properties) in the API reference for details.

### `inputStream.halfSample` {#inputstream-halfsample}

**Browser only.** Defaults to `false`. Set this to `true` to average each
2×2 block of canvas pixels into one grayscale pixel before locating and
decoding barcodes. This reduces the number of pixels in the decoder image
by a factor of four. Narrow bars or spaces can disappear, so check your
smallest barcodes before enabling it. Node ignores this option.

```javascript
const result = await Quagga.decodeSingle({
  src: 'label.jpg',
  inputStream: { size: 1280, halfSample: true },
  locator: { halfSample: false },
  decoder: { readers: ['ean_reader'] }
});
```

The browser applies `inputStream.size` and `inputStream.area` first. Only
complete 2×2 blocks are read. Alignment to the locator's patch grid can
trim additional pixels. The displayed canvas keeps its size. Returned
boxes and scan lines already use canvas coordinates.

The two sampling options are independent. For a 1280×960 canvas before
cropping or patch alignment, the working dimensions are

| `inputStream.halfSample` | `locator.halfSample` | Locator | Decoder |
| --- | --- | --- | --- |
| false | false | 1280×960 | 1280×960 |
| false | true | 640×480 | 1280×960 |
| true | false | 640×480 | 640×480 |
| true | true | 320×240 | 640×480 |

To reduce only the work of finding barcodes, use
[`locator.halfSample`](#locator-halfsample) and leave input sampling off.

### `inputStream.singleChannel` {#inputstream-singlechannel}

**Type**: `boolean`

**Default**: `false`

**Description**: When `true`, only reads the red color channel instead of converting to grayscale.

**Use cases**:

- Debugging decoder issues
- Used with ResultCollector for analysis
- Not recommended for normal use

### `inputStream.size` {#inputstream-size}

**Type**: `number`

**Default**: `800` when using `decodeSingle()`; `0` (original image dimensions) otherwise

**Description**: Scales the input image so that the longest side (width or height) equals this value, maintaining aspect ratio.

For still images, `decodeSingle()` scales the longest side to 800 pixels by
default, even if the original image is smaller. Set `inputStream.size: 0` to
skip this resize in Node and the browser. In the browser,
`inputStream.halfSample` can still reduce the decoder resolution.
The scan area can still be smaller because of `inputStream.area` or alignment
to the locator's patch grid. The separate `locator.halfSample` option still
controls the resolution used for locating barcodes.

With `init()`, images keep their original scale unless you specify a size.
See [Working with Box Coordinates](../how-to-guides/working-with-coordinates.md)
for how the processed canvas scale affects `box`, `boxes` and `line`.

**Note on Scaling**: This parameter scales images both up and down. While upscaling typically introduces interpolation artifacts, testing has shown that moderate upscaling can actually **improve** barcode detection accuracy, even with `halfSample:false`. The benefits include:

- **More pixels per bar**: Upscaling provides more pixel data for the locator to analyze
- **Interpolation smoothing**: Acts as a smoothing filter that can reduce noise and compression artifacts
- **Integer scaling**: 2x scaling provides clean pixel doubling with minimal artifacts
- **Works with both halfSample modes**: Benefits seen in both halfSample:true and halfSample:false

**Scaling Guidelines**:

- Start with **2x the original image size** (e.g., 1100px → 2200px) for testing
- Try 1.25x-1.5x if 2x doesn't work well
- Performance typically peaks at moderate upscaling (1.25x-2x range)
- Performance degrades beyond 2.5x due to excessive interpolation artifacts
- Optimal scaling depends on image quality, compression, and barcode size/condition - not necessarily barcode type

**Recommended approach**: Experiment with different scaling factors. Start with 2x (e.g., 1600-2200 for typical barcode images), then try lower values if needed. The optimal value varies by image content and quality.

**Example**:

```javascript
// Default behavior: decodeSingle uses size: 800 by default
Quagga.decodeSingle({
  src: "./large-image.jpg",  // 3000x2000 image
  // size defaults to 800, so this scales down to 800x533
  // Result coordinates (box, line) will be in 800x533 space
});

// Override to preserve larger processing resolution
Quagga.decodeSingle({
  src: "./large-image.jpg",  // 3000x2000 image
  inputStream: {
    size: 1600  // Scales down to 1600x1067
  }
});

// Disable scaling entirely - use original image dimensions
Quagga.decodeSingle({
  src: "./medium-image.jpg",  // 1280x720 image
  inputStream: {
    size: 0  // Zero disables scaling, uses original 1280x720
  }
});

// Upscale for fine details (can improve detection)
Quagga.decodeSingle({
  src: "./small-barcode.jpg",  // 1100x658 image with fine barcode
  inputStream: {
    size: 1600  // Scales up to 1600x957, may improve detection
  }
});
```

**Performance Note**: Higher values increase processing time. Balance detection accuracy against speed based on your use case. Test different values to find the optimal setting for your specific images.

### `inputStream.debug` {#inputstream-debug}

**Type**: `object`

**Description**: Enable console logging for input stream diagnostics.

```javascript
debug: {
  showImageDetails: false  // Log frame grabber operations
}
```

#### `inputStream.debug.showImageDetails` {#inputstream-debug-showimagedetails}

**Type**: `boolean`

**Default**: `false`

**Description**: Logs frame grabber info, canvas size adjustments, and image loading details to the console.

See [Debug Flags Guide](../how-to-guides/use-debug-flags.md) for details.

### `inputStream.sequence` (ImageStream only) {#inputstream-sequence}

**Type**: `boolean` (default: `false`)

**Description**: When set to `true` and used with `type: 'ImageStream'`, Quagga will load a sequence of images named `image-001.jpg`, `image-002.jpg`, etc., from the base path specified by `src`, starting at the `offset` index and loading `size` images.

**Note:** Sequence mode currently only supports `.jpg` files. Images with other extensions (e.g., `.png`) will not be loaded. If you need support for other formats, see the related feature request or use single image mode.

**Related Properties:**
- `inputStream.src`: Base path for images (e.g., `/path/to/images/`)
- `inputStream.size`: Number of images to load
- `inputStream.offset`: Starting index (default: 1)

**Example:**

```javascript
Quagga.init({
  inputStream: {
    type: 'ImageStream',
    src: '/path/to/images/', // Base path for images
    sequence: true,
    size: 3, // Number of images to load
    offset: 1 // Starting index (optional)
  },
  decoder: { readers: ['code_128_reader'] }
});
```

This will load `/path/to/images/image-001.jpg`, `/path/to/images/image-002.jpg`, `/path/to/images/image-003.jpg`.

Sequence mode is ideal for batch testing or processing multiple images with predictable filenames.

## Decoder Configuration {#decoder-configuration}

Controls barcode detection and decoding behavior.

### Decoder Structure {#decoder-structure}

```javascript
decoder: {
  readers: ["code_128_reader"],
  scanlineProcessors: ["adaptive", "midpoint"],
  scanlineExtensions: [0.10, 0.35, 0.40],
  circular: false,
  debug: {
    drawBoundingBox: false,
    showFrequency: false,
    drawScanline: false,
    showPattern: false,
    printReaderInfo: false
  },
  multiple: false
}
```

### `decoder.adjacentLineChecks` {#decoder-adjacent-line-checks}

After a reader decodes a scan line, Quagga can ask that same reader to confirm
the result on nearby parallel lines in the same image. Set an integer from
`0` to `6`. The original line does not count. For example, `1` requires two
reads in total. Use `0` to accept a single read.

Quagga uses the first setting supplied in this order, including an explicit `0`:

1. `config.adjacentLineChecks` on the individual reader
2. `decoder.adjacentLineChecks` for all scan-line readers
3. The reader's default

| Reader | Default number of additional matches |
| --- | --- |
| EAN-13, EAN-8, UPC-A, UPC-E | 1 |
| Pharmacode | 2 |
| Circular Interleaved 2 of 5 | 2 |
| Other built-in readers | 0 |

In [circular mode](#decoder-circular), the count applies to additional spokes
that return the same value. For linear barcodes, Quagga checks up to three
lines on each side, starting with the closest pair.
Matches can come from either side. The decoded value (including any supplement),
reading direction and start position must agree. EAN and UPC allow a one-sample
difference in the start position to account for pixel rounding on angled lines.

Quagga stops once enough lines agree. If too few agree, it tries the next reader.
Higher counts can reject partial reads, but can also miss short or damaged
barcodes and barcodes near the image edge. Readers that decode a whole image
through `decodeImage` skip this check.

See [Configure Barcode Readers](../how-to-guides/configure-readers.md#confirm-nearby-lines)
for an example with different settings for each reader.

### `decoder.readers` {#decoder-readers}

**Type**: `Array<string | object>`

**Required**: Yes

**Description**: Array of barcode reader types to use.

**Available Readers**:

- `code_128_reader` - Code 128
- `ean_reader` - EAN-13
- `ean_8_reader` - EAN-8
- `code_39_reader` - Code 39
- `code_39_vin_reader` - Code 39 VIN
- `codabar_reader` - Codabar
- `upc_reader` - UPC-A
- `upc_e_reader` - UPC-E
- `i2of5_reader` - Interleaved 2 of 5
- `2of5_reader` - Standard 2 of 5
- `code_93_reader` - Code 93
- `code_32_reader` - Code 32 (Italian Pharmacode)
- `pharmacode_reader` - Pharmacode (Pharmaceutical Binary Code)

See [Supported Barcode Types](readers.md) for complete details.

**Simple Example**:

```javascript
readers: ["code_128_reader", "ean_reader"]
```

**Supplements** are supported by `ean_reader`, `upc_reader` and `upc_e_reader`.
The `ean_8_reader` ignores `supplements` and always reads the eight-digit code alone.

To read codes with and without an add-on, list the same reader twice.
Put the reader that requires a supplement first so the plain reader can serve as a fallback.

```javascript
readers: [
  {
    format: "ean_reader",
    config: {
      supplements: ['ean_5_reader', 'ean_2_reader']
    }
  },
  "ean_reader"
]
```

Quagga tries readers in the specified order within each stage. It tries scan
lines first and runs whole-image readers if no box yields a confirmed read
or [multiple mode](#decoder-multiple) is enabled.

### `decoder.circular` {#decoder-circular}

**Type**: `boolean` (experimental, default `false`)

Use this for Interleaved 2 of 5 printed as concentric rings. **Set
`locate: false` and center the rings in the scan area.** The automatic
locator cannot reliably find circular symbols. See the
[reader guide](readers.md#circular-i2of5) for a complete example.

```js
const config = {
  locate: false,
  decoder: {
    circular: true,
    readers: ["i2of5_reader"],
    scanlineExtensions: [{ extension: 0, slices: 32 }],
    adjacentLineChecks: 2
  }
};
```

Circular mode replaces parallel scan lines with inward spokes. Only
`i2of5_reader` supports these spokes. Leave `circular` off for ordinary
linear symbols. Whole-image readers keep their usual behavior.

- **`slices`** sets the number of evenly spaced spokes per pass. The defaults
  try 16, then 8, then 8 more. Retries turn a quarter of their own spacing
  in alternating directions, filling the gaps for up to 32 distinct angles.
  The example above tries 32 directions in one pass.
- **`extension`** increases the distance from the center to the farthest box
  corner by the given fraction. Only the outer endpoint moves. Quagga clips
  it to the image, so increasing this value has no effect when scanning the
  full frame. With localization enabled, each box has its own center.
- **`scanlineProcessors`** run in order on each spoke until a reader succeeds.
  Retrying the same spoke cannot confirm its own result.
- **`adjacentLineChecks`** defaults to `2` additional matching spokes. The
  decoder counts matching values from the same reader across passes within
  one box. Allow enough distinct spokes for the required matches. Reducing
  the count may recover difficult reads at the cost of more false positives.

### `decoder.scanlineExtensions` {#decoder-scanline-extensions}

The descriptions below cover linear scanning. For inward spokes, see
[`decoder.circular`](#decoder-circular).

The decoder samples pixels along lines crossing each candidate box. You can
control how far those lines extend beyond the box and how many lines to try.
The same settings apply to live scanning and `decodeSingle`.

The default `[0.10, 0.35, 0.40]` is equivalent to this configuration.

```javascript
decoder: {
  scanlineExtensions: [
    { extension: 0.10, slices: 16 },
    { extension: 0.35, slices: 8 },
    { extension: 0.40, slices: 8 }
  ]
}
```

- **`extension`** is a number from 0 to 1. It specifies the fraction of the
  original line length to add **at each end**. For a 100-pixel line, `0.10`
  adds 10 pixels at each end where the image boundaries allow. Quagga clips
  each scan line to the image, including rotated lines. A full-width horizontal
  scan already covers the whole row, so a larger extension cannot add pixels.
- **`slices`** is an optional positive integer. It limits how many lines
  each processor tries per box for that entry. Quagga starts at the center
  and alternates between the two sides. Use `1` for the center line alone.
  Increasing the count places the lines closer together. Quagga skips lines
  outside the image. A reader may
  sample additional lines to confirm a result, as Pharmacode does.

You can mix numbers and objects. A number supplies only the extension.
When `slices` is omitted, the first entry gets 16 lines and later entries
get 8, regardless of the extension value. For example, `[0.10, { extension:
0.35, slices: 4 }]` tries up to 16 lines first and 4 on the retry.

By default Quagga tries the next length only if every processor misses every
box. With `multiple: true`, each box advances independently. A new length
starts again with the first processor.

A supplied list replaces the defaults. Use `[0.10]` for one length or
`[0]` to stop at the box edges. An empty list (`[]`) or an invalid entry
raises a `TypeError` during initialization, even if `scanlineProcessors` is empty.

### `decoder.scanlineProcessors` {#decoder-scanline-processors}

Scanline processors convert grayscale pixel values into binary patterns, which
barcode readers then attempt to decode. This list sets the order in which
Quagga tries processors. The default is `["adaptive", "midpoint"]`. A supplied
list **replaces the entire default list** in the order given.
Use `["adaptive"]` for one pass per extension.

Set `scanlineProcessors: []` to locate candidate boxes without trying to
read their scan lines. With only scan-line readers, `locate: true` and `multiple: false`, a frame
with candidates returns `result.boxes` and no `codeResult`. This is useful
for drawing an overlay. Leave `scanlineExtensions` at its default.

```javascript
const result = await Quagga.decodeSingle({
  src: "label.jpg",
  locate: true,
  decoder: { scanlineProcessors: [] }
});
const boxes = result?.boxes ?? [];
```

With `multiple: true`, each undecoded candidate appears as an item with a `box`
field even when a whole-image reader succeeds. An empty processor list still allows
[whole-image readers](../how-to-guides/external-readers.md#image-based-readers)
to run, whether or not localization finds boxes.

When a reader requires [confirmation on nearby lines](#decoder-adjacent-line-checks),
Quagga uses the same processor and offset for the original line and its neighbors.
By default, EAN and UPC require one additional match and Pharmacode requires two.

Each entry is a built-in name or a synchronous function. Names work in JSON.
Unknown names and invalid entries raise a `TypeError` before the camera or
image stream starts.

- `"adaptive"` adjusts the cutoff along the line to follow local
  changes in brightness.
- `"midpoint"` starts halfway between the darkest and lightest samples on
  each line. Quagga adds the current offset to that midpoint and limits the
  result to 0–255. Samples at or below the cutoff count as dark. Positive
  offsets classify more samples as dark and negative offsets classify fewer.
  The name `"midpoint"` expands to offsets `[0, 48, 64, -24, 16, 88]`. Each offset gets its
  own pass over the candidate boxes, in order, until a pass finds a code.
  The final +88 offset can help when faint bars are much lighter than the
  darkest parts of a label.
- `"otsu"` counts how often each brightness occurs on the line and chooses
  a cutoff that best separates the darker and lighter groups. It is opt-in.
  Check for false positives on your target formats before enabling it.

```javascript
decoder: {
  readers: ["ean_reader", "upc_reader"],
  scanlineProcessors: ["adaptive", "midpoint", "otsu"]
}
```

In this example, Quagga tries the readers in order on each line. If the
adaptive pass finds no code in any box, it tries up to six midpoint passes,
then Otsu if needed. Retries skip image preparation and localization.
With `multiple: true`, Quagga runs this sequence separately for each box.
It stops retrying a box at its first confirmed result.

#### Using functions and factories

`Quagga.ScanlineProcessors.adaptive` and `Quagga.ScanlineProcessors.otsu` are
ready to use. Call `midpoint(offset)` to create one processor. The offset
defaults to zero and must be a finite number from −255 to 255. For example,
this list tries adaptive, the unshifted midpoint, then a cutoff 48 levels higher.

```javascript
const { adaptive, midpoint } = Quagga.ScanlineProcessors;
const decoder = {
  readers: ["code_39_vin_reader"],
  scanlineProcessors: [adaptive, midpoint(), midpoint(48)]
};
```

#### Writing a custom processor

Quagga calls your function synchronously with one object, `{ line, min, max }`.
`line` contains grayscale samples, and `min` and `max` are the lowest and highest
brightness values on that line. Return an object whose `line` array contains one binary value per
sample. Use `0` for a light sample (space) and `1` for a dark sample (bar).
You can change the input array in place or return a new one.
The optional `threshold` describes the cutoff you used. Readers may reverse
the returned array, so avoid sharing it across calls.

```javascript
function fixedCutoff(threshold) {
  return ({ line }) => ({
    line: line.map(pixel => pixel <= threshold ? 1 : 0),
    threshold
  });
}

const decoder = {
  readers: ["ean_reader"],
  scanlineProcessors: ["adaptive", fixedCutoff(110), "otsu"]
};
```

Choose offsets using representative photos. Check images that should produce
no code too, since another pass can introduce false positives.

This applies to scan-line readers in continuous scanning and `decodeSingle`.
The separate [locator threshold](#locator-thresholding) controls the search
for barcode regions.

### `decoder.debug` {#decoder-debug}

**Type**: `object`

**Description**: Enable visual debug overlays and console logging for decoder.

```javascript
debug: {
  drawBoundingBox: false,    // Draw box around detected barcode
  showFrequency: false,      // Display frequency data
  drawScanline: false,       // Draw the scan line
  showPattern: false,        // Display pattern data
  printReaderInfo: false     // Log reader registration to console
}
```

See [Debug Flags Guide](../how-to-guides/use-debug-flags.md) for details.

### `decoder.multiple` {#decoder-multiple}

**Type**: `boolean`

**Default**: `false`

When enabled, Quagga gives each candidate box its own scan-line processors,
extensions and optional refinement. If the first box succeeds on the first
line, a second box can still succeed on a later processor or a longer line.
Quagga keeps the first confirmed result for each box.

Quagga then runs every configured whole-image reader once, even if all boxes
decoded or the locator found none. Matches follow the candidate entries in
reader order. Quagga keeps duplicate values so your application can decide
whether two reads represent the same physical label.

**Example**:

```javascript
decoder: {
  readers: ["code_128_reader"],
  multiple: true
}
```

The result array can include undecoded boxes. Check for `codeResult` on
each entry. Whole-image matches may have no `box`.

```javascript
Quagga.onDetected(function(results) {
  // results is an array
  results.forEach(function(result) {
    if (result.codeResult) {
      console.log("Found:", result.codeResult.code);
    }
  });
});
```

## Locator Configuration {#locator-configuration}

Controls the barcode localization algorithm. Only relevant when `locate: true`.

### Locator Structure {#locator-structure}

```javascript
locator: {
  halfSample: true,
  patchSize: "medium",
  thresholding: "global",
  refineOnMiss: false,
  debug: {
    showCanvas: false,
    showPatches: false,
    showFoundPatches: false,
    showSkeleton: false,
    showLabels: false,
    showPatchLabels: false,
    showRemainingPatchLabels: false,
    showPatchSize: false,
    showImageDetails: false,
    boxFromPatches: {
      showTransformed: false,
      showTransformedBox: false,
      showBB: false
    }
  }
}
```

### `locator.halfSample` {#locator-halfsample}

**Type**: `boolean`

**Default**: `true`

When `true`, the locator uses half the decoder image's width and height.
The decoder retains its input resolution. See the
[comparison of the two sampling options](#inputstream-halfsample).

**Benefits of `true`** (recommended):

- Significantly faster processing
- Implicit smoothing helps find barcodes
- Reduces noise

**When to use `false`**:

- Barcodes are very small
- Need full resolution to detect fine details
- Have high-resolution camera and need every pixel

**Recommendation**: Keep `true` and increase camera resolution if needed, rather than disabling half-sampling.

### `locator.patchSize` {#locator-patchsize}

**Type**: `string`

**Options**: `"x-small"` | `"small"` | `"medium"` | `"large"` | `"x-large"`

**Default**: `"medium"`

**Description**: Controls search grid density. Affects how the locator divides the image for analysis.

**Size Guidelines**:

| Patch Size | Barcode Distance | Use Case |
|------------|------------------|----------|
| `x-small` | Far away | Small barcodes, poor focus, low resolution |
| `small` | Moderately far | Small to medium barcodes |
| `medium` | Normal | General purpose (recommended default) |
| `large` | Close up | Large barcodes held close to camera |
| `x-large` | Very close | Very large barcodes, macro shots |

**Relationship to Resolution**:

- Smaller patches = denser search grid = slower but finds smaller barcodes
- Larger patches = coarser search grid = faster but may miss small barcodes

**Example - Small Distant Barcodes**:

```javascript
locator: {
  patchSize: "small",
  halfSample: true  // Keep half-sampling on
},
inputStream: {
  constraints: {
    width: { ideal: 1280 },  // Higher resolution compensates
    height: { ideal: 720 }
  }
}
```

**Example - Large Close-Up Barcodes**:

```javascript
locator: {
  patchSize: "large",
  halfSample: true
}
```

### `locator.refineOnMiss` {#locator-refine-on-miss}

**Type** Boolean. **Default** `false`. Requires `locate: true`.

Enable this when Quagga draws a box around both the barcode and nearby
printing but cannot read the code. The option works with still images and
live streams in the browser, and with images in Node.

```js
Quagga.decodeSingle({
  src: "label.jpg",
  locate: true,
  locator: { refineOnMiss: true },
  decoder: { readers: ["code_128_reader"] }
}, result => console.log(result?.codeResult?.code));
```

Quagga keeps track of which patches formed each box. It tries the usual
scan lines first. If no code is found, it checks the grayscale
pixels in those patches for parallel edges. When enough patches agree,
Quagga fits a new box around them. The decoder gets one more pass over
changed boxes using the same readers, scan-line settings and image.

- With no boxes, there is nothing to refine. With `locate: false`, the option has no effect.
- In single mode any confirmed read skips refinement. With `decoder.multiple: true`,
  Quagga refines only boxes that missed, even if other boxes succeeded.
  A wrong value accepted by a reader also counts as a success.
- Only successful retries replace their original boxes in the
  [result](api.md). Other boxes keep their positions and order.
  A retry does not generate an extra `onProcessed` event.

See [how the locator selects patches](../explanation/how-barcode-localization-works.md#refining-a-missed-box)
and [the cost of retries](../how-to-guides/optimize-performance.md#locator-configuration).

### `locator.thresholding` {#locator-thresholding}

**Type**: `string`

**Options**: `"global"` | `"patch"`

**Default**: `"global"`

**Description**: How the locator turns the image into black and white before it looks for bar
patterns.

- `"global"`: one Otsu threshold for the whole image.
- `"patch"`: one Otsu threshold per locator patch, computed from the patch and half a patch around
  it. Patches without contrast are treated as background.

A single threshold can fail when large uniform areas make up much of the image, such as a white
background, a white border, or the empty corners of a rotated photo: they pull the threshold
above the barcode's light bars, so the barcode turns into one dark area and is not located.
Consider `"patch"` for such images, and validate it on representative inputs.
It can also lose correct reads or introduce additional wrong reads; it is not a
universal replacement for `"global"`. With `decoder.multiple: true`, one image can
produce both the expected value and an incorrect value.

The neighborhood is used only to choose the threshold for the central patch.
Pixels outside that neighborhood do not contribute to that threshold; they are
not replaced with white pixels. The contrast check uses that same neighborhood,
ignores its darkest and lightest 2% of pixels, and requires a gray-level range of
at least 40. These settings are fixed in this implementation.

This option changes only the locator's binary image. The decoder samples the
grayscale input along lines derived from the located boxes and binarizes those
lines separately using [scan-line processors](#decoder-scanline-processors).
Different boxes can change both correct and incorrect results
even though the readers are unchanged.

The [thresholding comparison](../examples/locator_thresholding.html) shows the
binary image, candidate boxes, and decoded values for each mode. Build with
`npm run build:dev`, serve the repository root, and open
`docs/examples/locator_thresholding.html`. It uses the development bundle because
locator debug canvases are unavailable in the production bundle.

On the eight white-border fixtures, using Chrome 156, `inputStream.size: 640`,
`patchSize: "medium"`, the matching UPC or EAN reader, and `multiple: true`:

| `halfSample` | Global: expected value found | Patch: expected value found | Global / patch: images with other values |
|---|---|---|---|
| `true` | 2/8 | 8/8 | 0/8 / 0/8 |
| `false` | 2/8 | 4/8 | 0/8 / 1/8 |

With half sampling, all five UPC fixtures and `ean-001.jpg` gain the correct
read; `ean-003.jpg` and `ean-006.jpg` remain correct. Without half sampling,
patch mode returns `3574660130843` on `ean-001.jpg` instead of the expected
`3574660239843`, and loses the correct read on `ean-006.jpg`. These fixtures
illustrate the benefit and limitations; they are not a general accuracy estimate.


```javascript
locator: {
  halfSample: true,
  thresholding: "patch"
}
```

### `locator.debug` {#locator-debug}

**Type**: `object`

**Description**: Enable visual debug overlays and console logging for locator.

**Console logging flags**:

```javascript
debug: {
  showPatchSize: false,      // Log calculated patch dimensions
  showImageDetails: false    // Log image wrapper and canvas details
}
```

**Visual overlay flags**:

```javascript
debug: {
  showCanvas: false,                 // Show locator's internal canvas
  showPatches: false,                // Draw all extracted patches
  showFoundPatches: false,           // Highlight candidate patches
  showSkeleton: false,               // Show skeleton structure
  showLabels: false,                 // Show component labels
  showPatchLabels: false,            // Show patch labels
  showRemainingPatchLabels: false,   // Show post-filter labels
  boxFromPatches: {
    showTransformed: false,          // Show transformed coordinates
    showTransformedBox: false,       // Show transformed box
    showBB: false                    // Show final bounding box
  }
}
```

See [Debug Flags Guide](../how-to-guides/use-debug-flags.md) for complete details on all debug options.

## Canvas Configuration {#canvas-configuration}

Controls the creation and management of canvas elements.

### Canvas Structure {#canvas-structure}

```javascript
canvas: {
  createOverlay: true  // Set to false to disable overlay canvas creation
}
```

### `canvas.createOverlay` {#canvas-createoverlay}

**Type**: `boolean`

**Default**: `true`

**Description**: Controls whether Quagga creates the overlay canvas (`drawingBuffer`). The overlay canvas is used for drawing bounding boxes, scan lines, and other visual feedback on top of the video stream.

**When to set `false`**:

- You don't need visual feedback/overlays
- You want to improve performance
- You're building a headless/server-side application
- You want to avoid the CSS complexity of hiding the canvas

**When to keep `true`** (default):

- You want to draw bounding boxes around detected barcodes
- You want to visualize the scanning process
- You're using custom drawing in `onProcessed` callbacks

**Example - Disable overlay canvas**:

```javascript
Quagga.init({
  canvas: {
    createOverlay: false  // No overlay canvas created
  },
  inputStream: {
    type: "LiveStream",
    target: '#scanner'
  },
  decoder: {
    readers: ["code_128_reader"]
  }
}, function(err) {
  if (err) {
    console.error(err);
    return;
  }
  Quagga.start();
});
```

**Important**: When `createOverlay` is `false`:

- `Quagga.canvas.dom.overlay` will be `null`
- `Quagga.canvas.ctx.overlay` will be `null`
- You cannot use `Quagga.ImageDebug.drawPath()` with the overlay canvas

**Note about debug flags**: The `decoder.debug.drawBoundingBox` and `decoder.debug.drawScanline` flags only work in development builds and require the overlay canvas to exist. These flags draw on the overlay canvas when it's available.

**Example - Using overlay canvas for drawing**:

```javascript
// With createOverlay: true (default)
Quagga.onProcessed(function(result) {
  const ctx = Quagga.canvas.ctx.overlay;
  const canvas = Quagga.canvas.dom.overlay;

  // Check if overlay exists before using
  if (ctx && canvas) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (result && result.box) {
      Quagga.ImageDebug.drawPath(result.box, {x: 0, y: 1}, ctx, {
        color: "green",
        lineWidth: 2
      });
    }
  }
});
```

## Complete Configuration Examples {#complete-configuration-examples}

### Example 1: Live Camera Scanning {#example-live-camera-scanning}

```javascript
Quagga.init({
  inputStream: {
    type: "LiveStream",
    target: document.querySelector('#scanner'),
    constraints: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      facingMode: "environment"
    }
  },
  locate: true,
  frequency: 10,
  decoder: {
    readers: ["code_128_reader", "ean_reader"]
  },
  locator: {
    halfSample: true,
    patchSize: "medium"
  }
}, function(err) {
  if (err) {
    console.error(err);
    return;
  }
  Quagga.start();
});
```

### Example 2: Static Image Processing {#example-static-image-processing}

```javascript
Quagga.decodeSingle({
  src: "/images/barcode.jpg",
  locate: true,
  decoder: {
    readers: ["code_128_reader"]
  },
  locator: {
    patchSize: "medium",
    halfSample: true
  }
}, function(result) {
  if (result && result.codeResult) {
    console.log("Code:", result.codeResult.code);
  }
});
```

### Example 3: Guided Scanning (No Localization) {#example-guided-scanning}

```javascript
Quagga.init({
  inputStream: {
    type: "LiveStream",
    target: '#scanner',
    constraints: {
      width: 640,
      height: 480,
      facingMode: "environment"
    },
    area: {
      top: "30%",
      right: "20%",
      left: "20%",
      bottom: "30%"
    }
  },
  locate: false,  // Barcode must be centered in defined area
  decoder: {
    readers: ["ean_reader", "upc_reader"]
  }
});
```

### Example 4: Multiple Barcode Detection {#example-multiple-barcode-detection}

```javascript
Quagga.init({
  inputStream: {
    type: "LiveStream",
    target: '#scanner'
  },
  decoder: {
    readers: ["code_128_reader"],
    multiple: true  // Detect multiple barcodes per frame
  },
  locate: true,
  locator: {
    patchSize: "medium"
  }
});

Quagga.onDetected(function(results) {
  const matches = results.filter(item => item.codeResult);
  console.log(`Got ${matches.length} reads, including duplicates`);
  matches.forEach(item => {
    console.log("Code:", item.codeResult.code);
  });
});
```

### Example 5: Node.js Processing {#example-nodejs-processing}

```javascript
const Quagga = require('@ericblade/quagga2').default;

Quagga.decodeSingle({
  src: "./barcode.jpg",
  inputStream: {
    size: 800  // Scale to max 800px
  },
  locate: true,
  decoder: {
    readers: ["code_128_reader", "ean_reader"]
  }
}, function(result) {
  if (result && result.codeResult) {
    console.log("Detected:", result.codeResult.code);
  } else {
    console.log("No barcode found");
  }
});
```

## Configuration Best Practices {#configuration-best-practices}

1. **Start simple**: Use defaults, only add specific readers you need
2. **Test thoroughly**: Different devices and lighting require different settings
3. **Optimize iteratively**: Start with `patchSize: "medium"`, adjust based on results
4. **Limit readers**: Only enable barcode formats you actually expect
5. **Consider performance**: Balance quality vs. speed based on use case
6. **Use constraints wisely**: Higher resolution helps but costs performance
7. **Debug systematically**: Enable debug flags to understand behavior

## Related {#related}

- [API Documentation](api.md) - How to use Quagga methods
- [Supported Barcode Types](readers.md) - Available readers
- [Browser Support](browser-support.md) - Compatibility information
- [Debug Flags Guide](../how-to-guides/use-debug-flags.md) - Diagnostic tools

---

[← Back to Reference](index.md)
