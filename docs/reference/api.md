# API Documentation {#api-documentation}

Complete reference for all Quagga2 methods, callbacks, and events.

## Core Methods {#core-methods}

### `Quagga.init(config, callback?)` {#quagga-init}

Initializes the library with the given configuration and requests camera access if using live stream mode.

**Parameters**:

- `config` (Object) - Configuration object. See [Configuration Reference](configuration.md) for complete details.
- `callback` (Function, optional) receives an error if initialization fails. On success Quagga calls it without an error.

**Without a callback**, `init(config)` returns a `Promise<void>` that resolves when Quagga is ready or rejects if initialization fails.

**With a callback**, `init(config, callback)` returns `undefined`. Start scanning inside the callback. Awaiting this form can let your code continue before the camera is ready.

**Example - Live Camera**:

```javascript
Quagga.init({
  inputStream: {
    type: "LiveStream",
    target: document.querySelector('#scanner')  // Or '#scanner'
  },
  decoder: {
    readers: ["code_128_reader"]
  }
}, function(err) {
  if (err) {
    console.error("Initialization failed:", err);
    return;
  }
  console.log("Initialization successful, ready to start");
  Quagga.start();
});
```

**Example - Static Images**:

```javascript
Quagga.init({
  inputStream: {
    type: "ImageStream",
    src: "/path/to/images/*.jpg",
    target: document.querySelector('#scanner')
  },
  decoder: {
    readers: ["ean_reader", "code_128_reader"]
  }
}, function(err) {
  if (err) {
    console.error(err);
    return;
  }
  Quagga.start();
});
```

**Error Handling**:

The callback receives an `err` parameter if initialization fails. Common causes:

- User denies camera permission
- No camera device found
- Browser doesn't support required APIs
- Invalid configuration parameters

When using promises, wait for initialization before starting the scanner.

```javascript
try {
  await Quagga.init(config);
  await Quagga.start();
} catch (error) {
  console.error("Scanner failed to start", error);
}
```

Check for errors before calling `start()`. See [Error codes](#error-codes) for programmatic handling.

**Target Element**:

If no `target` is specified, Quagga looks for an element matching the CSS selector `#interactive.viewport` (for backwards compatibility).

### `Quagga.start()` {#quagga-start}

Starts or resumes scanning. Live scanning requires camera permission.

| Call | Return value | When it completes |
| --- | --- | --- |
| `start()` | `void \| Promise<void>` | A live stream starts synchronously. A single update can return a promise for the frame being decoded, or return immediately if there is no frame to process. |
| `start(config)` | `Promise<void>` | Resolves when live scanning starts or a single-frame update finishes. Rejects on initialization, startup, or single-frame decoding errors. |
| `start(config, callback)` | `void` | Uses the same completion timing as the promise form. Calls the callback once with any error. |

Calling `start()` before initialization completes throws synchronously. Both forms that take a configuration initialize Quagga for you. For image streams they now wait for the first update to finish, including asynchronous decoding. Live streams still report startup immediately without waiting for a detection. Use [`onDetected`](#quagga-ondetected) to receive successful reads.

### `Quagga.stop()` {#quagga-stop}

Stops the decoder from processing images and disconnects the camera if one was requested.

**Parameters**: None

**Returns**: `Promise<void>` - Resolves when cleanup is complete

**Example**:

```javascript
// Stop scanning
await Quagga.stop();
console.log("Scanner stopped");

// Or with .then()
Quagga.stop().then(() => {
  console.log("Scanner stopped");
});
```

**Behavior**:

- Stops processing new frames and discards results from unfinished live scans
- If using live camera: disconnects and releases camera
- Does not remove event listeners (use `offDetected()` / `offProcessed()` for that)
- Returns a Promise that resolves when camera release is complete

### `Quagga.pause()` {#quagga-pause}

Pauses frame processing without stopping the camera or releasing resources.

**Parameters**: None

**Returns**: `void`

**Example**:

```javascript
// Pause scanning temporarily
Quagga.pause();

// Later, resume scanning
Quagga.start();
```

**Behavior**:

- Stops processing new frames (no more `onProcessed` or `onDetected` callbacks)
- **Does not stop the camera** - the video stream continues running
- **Does not release resources** - the camera remains connected
- Can be resumed by calling `Quagga.start()`
- Discards the pending live result even if you resume immediately. A reader still using the image buffer must finish before Quagga can reuse it.

Use [`liveErrorAction`](configuration.md#liveerroraction) to automatically pause or stop on a live frame error.

**Use Cases**:

- Temporarily pause scanning while showing a modal or dialog
- Reduce CPU usage when the scanner is not visible
- Pause after detecting a barcode to allow user confirmation before resuming

**Difference from `stop()`**:

| Aspect | `pause()` | `stop()` |
|--------|-----------|----------|
| Frame processing | Stops | Stops |
| Camera stream | **Continues** | Disconnects |
| Resources | **Retained** | Released |
| Resume with | `start()` | `init()` + `start()` |

> **Note**: Since `pause()` keeps the camera running, the user's camera indicator light will remain on. If you want to fully release the camera, use `stop()` instead.

### `Quagga.onDetected(callback)` {#quagga-ondetected}

Registers a callback that is triggered when a barcode is successfully located and decoded.

**Parameters**:

- `callback` (Function) - Handler function: `callback(data)`
  - `data` (Object or Array) - A match or a list containing at least one match

**Returns**: `void`

**Example**:

```javascript
Quagga.onDetected(function(result) {
  for (const item of Array.isArray(result) ? result : [result]) {
    if (!item.codeResult) continue;
    const { code, format } = item.codeResult;
    console.log(`Detected ${format} barcode: ${code}`);
    processBarcode(code);
  }
});
```

**Multiple Handlers**:

You can register multiple handlers - all will be called:

```javascript
Quagga.onDetected(handler1);
Quagga.onDetected(handler2);  // Both execute on detection
```

### `Quagga.onProcessed(callback)` {#quagga-onprocessed}

Registers a callback that is called for each processed frame, regardless of detection success.

**Parameters**:

- `callback` (Function) - Handler function: `callback(data)`
  - `data` (Object, Array or null) - The [processed frame](#result-object), including misses

**Returns**: `void`

**Example**:

```javascript
Quagga.onProcessed(function(frame) {
  const drawingCtx = Quagga.canvas.ctx.overlay;
  const drawingCanvas = Quagga.canvas.dom.overlay;

  if (!drawingCtx || !drawingCanvas) return;
  drawingCtx.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
  if (!frame) return;
  for (const result of Array.isArray(frame) ? frame : [frame]) {
    // Draw boxes and lines for visualization
    if (result.boxes) {
      result.boxes.forEach(function(box) {
        Quagga.ImageDebug.drawPath(box, {x: 0, y: 1},
          drawingCtx, {color: "blue", lineWidth: 2});
      });
    }

    if (result.box) {
      Quagga.ImageDebug.drawPath(result.box, {x: 0, y: 1},
        drawingCtx, {color: "green", lineWidth: 2});
    }

    if (result.codeResult && result.codeResult.code) {
      // Successfully decoded
      console.log("Code detected:", result.codeResult.code);
    }
  }
});
```

**Use Cases**:

- Custom visualization of detection process
- Counting processed frames
- Performance monitoring
- Drawing custom overlays

### `Quagga.drawScannerArea()` {#quagga-drawscannerarea}

Manually draws the scanner area overlay on the overlay canvas using the configured `inputStream.area`.

**Parameters**: None (uses the area configuration from `Quagga.init()`)

**Returns**: `void`

**Behavior**:

- Only draws when `locate` is `false` and `inputStream.area` is configured with styling
- Uses the actual adjusted scanning area (after patch alignment) to accurately match where barcodes will be detected
- Automatically accounts for the area offset and dimensions
- Skips drawing if no styling is provided (no `borderColor`, `borderWidth`, or `backgroundColor`)
- Requires `canvas.createOverlay: true` so the overlay canvas exists
- Drawing occurs automatically every processed frame when conditions are met

**Example**:

```javascript
// Configure area during init
Quagga.init({
  inputStream: {
    area: {
      top: "30%",
      right: "10%",
      bottom: "30%",
      left: "10%",
      borderColor: "#0F0",
      borderWidth: 2,
      backgroundColor: "rgba(255,0,0,0.15)"
    }
  },
  locate: false
});

// Later, manually redraw if you've cleared the overlay
Quagga.drawScannerArea();
```

### `Quagga.offDetected(handler)` {#quagga-offdetected}

Removes a previously registered `onDetected` handler.

**Parameters**:

- `handler` (Function, optional) - Specific handler to remove. If omitted, **all** handlers are removed.

**Returns**: `void`

**Example**:

```javascript
function myHandler(result) {
  for (const item of Array.isArray(result) ? result : [result]) {
    if (item.codeResult) console.log(item.codeResult.code);
  }
}

Quagga.onDetected(myHandler);

// Later: remove specific handler
Quagga.offDetected(myHandler);

// Or remove all handlers
Quagga.offDetected();
```

### `Quagga.offProcessed(handler)` {#quagga-offprocessed}

Removes a previously registered `onProcessed` handler.

**Parameters**:

- `handler` (Function, optional) - Specific handler to remove. If omitted, **all** handlers are removed.

**Returns**: `void`

**Example**:

```javascript
function processHandler(result) {
  // Process frame
}

Quagga.onProcessed(processHandler);

// Remove specific handler
Quagga.offProcessed(processHandler);

// Or remove all handlers
Quagga.offProcessed();
```

### `Quagga.decodeSingle(config, callback)` {#quagga-decodesingle}

Decodes a single image without using `getUserMedia`. Useful for processing uploaded images or static images.

The same [scan-line processors](configuration.md#decoder-scanline-processors)
and [extensions](configuration.md#decoder-scanline-extensions)
apply to single images and continuous scanning. A supplied list replaces
the entire default list. If a custom processor throws, the `decodeSingle`
promise rejects with that error.

Use `Quagga.ScanlineProcessors.adaptive` and `Quagga.ScanlineProcessors.otsu`
directly. The factory `Quagga.ScanlineProcessors.midpoint(offset)` returns
a function for a single cutoff. See the [processor examples](configuration.md#decoder-scanline-processors)
for custom functions and named built-ins.

**Parameters**:

- `config` (Object) - Configuration object (subset of full config)
- `callback` (Function, optional) - Result handler: `callback(result)`
  - `result` (Object, Array or null) - The same processed frame as the returned promise

Returns a promise for the processing result. Invalid processor settings reject
the promise before scanning starts. After decoding, Quagga starts cleanup
without delaying the callback or promise. If cleanup fails, Quagga logs a
warning and preserves the original result or decoding error.

By default, `decodeSingle()` scales the longest side of an image to 800 pixels.
Set [`inputStream.size`](configuration.md#inputstream-size) to `0` to keep the
original scale in Node and the browser. Quagga can still crop the scan area to
align it with the locator's patch grid. The `box`, `boxes` and `line` coordinates
use the processed canvas scale.

**Example**:

```javascript
Quagga.decodeSingle({
  src: '/images/barcode.jpg',  // Or data URL
  decoder: {
    readers: ["code_128_reader", "ean_reader"]
  },
  locate: true  // Try to locate barcode in image
  // Note: inputStream.size defaults to 800; images are scaled to 800px (up or down)
}, function(result) {
  if (result && result.codeResult) {
    console.log("Detected:", result.codeResult.code);
    console.log("Format:", result.codeResult.format);
  } else {
    console.log("No barcode detected");
  }
});
```

**Using Data URLs**:

```javascript
// From file input
document.querySelector('#file-input').addEventListener('change', function(e) {
  const file = e.target.files[0];
  const reader = new FileReader();

  reader.onload = function(event) {
    Quagga.decodeSingle({
      src: event.target.result,  // Data URL
      decoder: {
        readers: ["code_128_reader"]
      }
      // Default size: 800 applies - image scaled if larger
    }, function(result) {
      if (result && result.codeResult) {
        alert("Barcode: " + result.codeResult.code);
      }
    });
  };

  reader.readAsDataURL(file);
});
```

**Node.js Usage**:

```javascript
const Quagga = require('@ericblade/quagga2').default;

Quagga.decodeSingle({
  src: "./barcode.jpg",
  inputStream: {
    size: 800  // This is actually the default; shown explicitly here
  },
  decoder: {
    readers: ["code_128_reader"]
  }
}, function(result) {
  if (result && result.codeResult) {
    console.log("Code:", result.codeResult.code);
  }
});
```

## Result Object {#result-object}

### Handling scan results in TypeScript

When upgrading, replace callback parameters annotated as `QuaggaJSResultObject`
with `QuaggaJSProcessedResult` or `QuaggaJSDetectedResult`, or let TypeScript
infer the parameter. The runtime behavior is unchanged.

- `onProcessed` and both forms of `decodeSingle` receive a processed frame.
  A frame with no match can be `null`, an object with `barcodes: []` and
  `boxes`, or an array of undecoded boxes.
- `onDetected` only fires for a match. A single result has `codeResult`.
  In an array, check each entry because some boxes may have no match.
- Quagga publishes a nonempty `barcodes` list as the array itself.
  Whole-image readers can omit geometry such as `line` and `box`.

```typescript
import Quagga, { type QuaggaJSProcessedResult } from '@ericblade/quagga2';

function showCodes(frame: QuaggaJSProcessedResult) {
  if (!frame) return;
  for (const item of Array.isArray(frame) ? frame : [frame]) {
    if (item.codeResult) console.log(item.codeResult.code);
    if (item.box) console.log(item.box);
  }
}

Quagga.onProcessed(showCodes);
Quagga.decodeSingle({ src: 'barcode.jpg' }).then(showCodes);
```

### Complete Result Structure {#result-structure}

```javascript
// Code 128 image-002.jpg, rounded and abbreviated
{
  codeResult: {
    code: "FANAVF14617104",      // The decoded barcode string
    format: "code_128",           // Barcode format
    start: 473,                   // Start position
    end: 66,                      // End position
    codeset: 100,                 // Code 128 specific
    startInfo: {
      error: 0.0718,
      code: 104,
      start: 61,
      end: 86
    },
    decodedCodes: [               // Individual code segments
      { code: 104, start: 61, end: 86 },
      { error: 0.0305, code: 38, start: 86, end: 110 },
      // ... more segments
      { error: 0.1384, code: 106, start: 442, end: 468 }
    ],
    endInfo: {
      error: 0.1384,
      code: 106,
      start: 442,
      end: 468
    },
    direction: -1                 // Scan direction
  },
  line: [                         // Scan line coordinates
    { x: 2.30, y: 482.61 },
    { x: 536.19, y: 60.79 }
  ],
  angle: -0.669,                  // Rotation angle in radians
  pattern: [1, 1, 1, /* ... */ 0],     // Binary pattern (0=light/space, 1=dark/bar)
  box: [                          // Primary bounding box (4 corners)
    [89.24, 502.32],
    [3.24, 393.47],
    [449.25, 41.09],
    [535.25, 149.93]
  ],
  boxes: [                        // All detected boxes
    [/* box 1 */],
    [/* box 2 */],
    // ...
  ]
}
```

### Result Properties {#result-properties}

| Property | Type | Description |
|----------|------|-------------|
| `codeResult` | Object | Decoded barcode information (may be `undefined` if detection failed) |
| `codeResult.code` | String | The decoded barcode value |
| `codeResult.format` | String | Barcode format (e.g., "code_128", "ean_13") |
| `codeResult.start` | Number | Optional start position in the scan pattern |
| `codeResult.end` | Number | Optional end position in the scan pattern |
| `codeResult.direction` | Number | Optional scan direction (1 or -1) |
| `codeResult.pattern` | String | Optional sequence of narrow and wide bars for Pharmacode |
| `codeResult.decodedCodes` | Array | Optional reader-specific details, such as decoded characters or matched patterns. |
| `codeResult.decodedCodes[i].error` | Number | Optional [pattern error](#pattern-error) for one match. Lower values mean a closer fit. |
| `codeResult.supplement` | Object | Optional EAN-2 or EAN-5 add-on data for EAN-13, UPC-A or UPC-E. EAN-8 never returns this field. |
| `codeResult.supplement.code` | String | The decoded supplement value (2 or 5 digits) |
| `codeResult.supplement.format` | String | Supplement format: "ean_2" or "ean_5" |
| `line` | Array | Optional pair of points defining the scan line |
| `angle` | Number | Optional barcode rotation angle in radians |
| `pattern` | Array | Optional binary pattern from the [scanline processor](configuration.md#decoder-scanline-processors). The reader interprets `0` (light) as a space and `1` (dark) as a bar. |
| `box` | Array | Four corner points, when the reader supplies a bounding box |
| `boxes` | Array | Candidate boxes on a single frame, when available. Array entries normally carry only their own `box`. With `locate: false`, the single box covers the adjusted scanning area. |

When [nearby line confirmation](configuration.md#decoder-adjacent-line-checks)
is enabled, `line` and `pattern` describe the original accepted scan. Quagga
does not include the confirming lines in the result. If confirmation fails,
the next reader gets the original pattern in its initial order.

`codeResult.code` is a JavaScript string, not a buffer. Its `.length` gives the
decoded value's length in UTF-16 code units; no separate payload-length field is
returned. NUL and other control characters are retained and counted: for
example, `"A\u0000B".length` is 3. The length is not necessarily the number
of encoded barcode symbols or bytes. `start` and `end` are positions in the
scan pattern, not payload lengths.

With [`locator.refineOnMiss`](configuration.md#locator-refine-on-miss),
`boxes` includes the refined outline for each successful retry. In multiple
mode, each candidate keeps its original position in the result array.
A failed retry leaves the original outline in place.

> **Note: `boxes` with `locate: false`**
>
> When `locate` is `false` and an `inputStream.area` is configured, `result.boxes` contains a single box representing the actual scanning area dimensions. This box reflects the adjusted dimensions after patch alignment (which can differ slightly from the percentage-based area due to rounding to patch size multiples). Use these coordinates if you need to know the exact scanning rectangle:
>
> ```javascript
> Quagga.onProcessed(function(result) {
>   if (result && !Array.isArray(result) && result.boxes?.length) {
>     // When locate=false, boxes[0] is the actual scanning area
>     const scanArea = result.boxes[0];
>     console.log("Scanning area corners:", scanArea);
>   }
> });
> ```

> **Important: Coordinate System**
>
> The `box`, `boxes`, and `line` coordinates are returned in **processed canvas coordinates**, not original image/video coordinates. If you're using `inputStream.size` to scale the processing resolution (e.g., for performance), you'll need to scale these coordinates to match your original video/image dimensions.
>
> ```javascript
> // Scale coordinates to original video size
> const scaleX = video.videoWidth / Quagga.canvas.dom.image.width;
> const scaleY = video.videoHeight / Quagga.canvas.dom.image.height;
> const scaledBox = result.box?.map(p => [p[0] * scaleX, p[1] * scaleY]);
> ```
>
> See [Working with Box Coordinates](../how-to-guides/working-with-coordinates.md) for complete examples.

### Reading symbols in TypeScript

When upgrading, check for `decodedCodes` before iterating. A whole-image
reader can return just `code` and `format`. Scan-line readers may report
characters, numeric symbols or guard positions in the same result type.
Narrow each entry before calling number methods on its `code`.

```typescript
import type { QuaggaJSResultObject } from '@ericblade/quagga2';

function logSymbols(result: QuaggaJSResultObject['codeResult']) {
  for (const entry of result.decodedCodes ?? []) {
    if (typeof entry === 'string') {
      console.log(entry);
    } else if ('code' in entry) {
      console.log(entry.code.toFixed(0), entry.error);
    } else {
      console.log(entry.start, entry.end);
    }
  }
}
```

Check reader-specific fields before using them too. For example,
`codeset` comes from Code 128, and Pharmacode omits `endInfo`.

### Digit positions for 2 of 5

For both 2 of 5 readers, `decodedCodes` starts and ends with guard patterns.
Each digit between the guards covers samples from `start` (inclusive) to
`end` (exclusive), counted in decoding order from the beginning of the
scan line. For a reverse read, map that range back to the original line
of length `n` with `[n - end, n - start)`.

Standard 2 of 5 includes the space after each digit's fifth bar. In
Interleaved 2 of 5, the bars encode the first digit of a pair and the
spaces encode the second. Both digits report the same span of ten runs,
even when `normalizeBarSpaceWidth` is enabled.

### Pattern error in decodedCodes {#pattern-error}

Some readers compare the measured widths of bars and spaces with a set of
known patterns. The `error` on a matched pattern tells you how closely those
widths fit. A score of `0.05` does **not** mean a 5% chance of a wrong read.
Quagga does not return an overall confidence percentage.

For example, an EAN digit spans seven equal units called modules. If the
digit spans 21 pixels, the reader expects three pixels per module. For a
pattern with widths `2, 2, 2, 1`, the expected pixel widths are `6, 6, 6, 3`.
If the measured widths are `5, 7, 6, 3`, the first two elements are each
off by one sixth. The shared pattern matcher adds the absolute relative
differences and divides by the number of modules, giving
`(1/6 + 1/6 + 0 + 0) / 7 ≈ 0.048`. Readers also apply their own matching
limits before returning a result.

| Reader | What to look for |
|---|---|
| EAN and UPC | Digit entries have numeric `code` and `error` fields. Guard patterns can have an `error` without a `code`. EAN-13 derives the first digit from the encoding of the next six, so it has no separate match score. |
| Code 128 | Entries represent symbols, including control, checksum and stop symbols. Some entries omit `error`. One symbol can represent two digits. |
| Standard and Interleaved 2 of 5 | Matched digits carry width errors. Start and stop patterns can appear too. |
| Code 39, Code 93 and Codabar | Entries are characters without numeric match scores. |
| Pharmacode | Each bar has a `code` of `0` (narrow) or `1` (wide) and a width `error`. See [Pharmacode bar width errors](readers.md#pharmacode-width-errors). |

Use `codeResult.code` for the decoded text. The entries in `decodedCodes`
can include extra patterns or omit characters derived by the reader. See
[using pattern errors to check a read](../how-to-guides/handle-difficult-barcodes.md#check-pattern-errors)
for an EAN-8 example.

### Checking for Successful Detection {#checking-detection}

```javascript
Quagga.onDetected(function(result) {
  if (Array.isArray(result)) {
    for (const item of result) {
      if (item.codeResult) console.log("Detected:", item.codeResult.code);
    }
  } else {
    console.log("Detected:", result.codeResult.code);
  }
});
```

### Using Multiple Barcode Detection {#multiple-barcode-detection}

With `decoder.multiple: true`, the result array starts with one entry per
candidate box in locator order. Misses have a `box` but no `codeResult`.
Whole-image matches follow in reader order and may omit `box`. Quagga keeps
duplicates, including matches from different readers for the same symbol.

```javascript
Quagga.init({
  decoder: {
    readers: ["code_128_reader"],
    multiple: true
  }
});

Quagga.onDetected(function(result) {
  const items = Array.isArray(result) ? result : [result];
  items.forEach(function(item) {
    if (item.codeResult) {
      console.log("Code:", item.codeResult.code);
      console.log("Box:", item.box);
    }
  });
});
```

## Canvas Access {#canvas-access}

Quagga automatically creates and manages two canvas elements for visualization. These are positioned over the video/image stream and sized to match the processing dimensions.

### Canvas Structure {#canvas-structure}

```javascript
Quagga.canvas = {
  dom: {
    image: HTMLCanvasElement,           // Canvas for processed image data
    overlay: HTMLCanvasElement | null   // Transparent canvas for drawing overlays
  },
  ctx: {
    image: CanvasRenderingContext2D,           // Context for image canvas
    overlay: CanvasRenderingContext2D | null   // Context for overlay canvas
  }
};
```

> **Note**: The overlay canvas can be `null` if `canvas.createOverlay` is set to `false` in the configuration. See [Canvas Configuration](configuration.md#canvas-configuration) for details.

### Overlay Canvas {#overlay-canvas}

The **overlay canvas** (`Quagga.canvas.dom.overlay`) is a transparent canvas element positioned over the video stream. It's automatically created when Quagga initializes (unless `canvas.createOverlay` is `false`) and is designed for drawing bounding boxes, scan lines, and other visual feedback.

**Key characteristics:**
- Has CSS class `drawingBuffer`
- Sized to match the processed image dimensions (`inputStream.size`)
- Positioned absolutely over the video/image element
- Automatically appended to the viewport container
- Coordinates match the processed image space (no scaling needed)
- Can be disabled via `canvas.createOverlay: false` for performance

**Accessing the overlay:**
```javascript
const overlay = Quagga.canvas.dom.overlay;
const overlayCtx = Quagga.canvas.ctx.overlay;

// Always check if overlay exists before using
if (overlayCtx && overlay) {
  // Clear overlay
  overlayCtx.clearRect(0, 0, overlay.width, overlay.height);

  // Draw custom shapes
  overlayCtx.strokeStyle = "red";
  overlayCtx.lineWidth = 3;
  overlayCtx.strokeRect(10, 10, 100, 100);
}
```

### Image Canvas {#image-canvas}

The **image canvas** (`Quagga.canvas.dom.image`) contains the processed grayscale image data used for barcode detection. This is primarily for internal use and debugging.

**Key characteristics:**
- Has CSS class `imgBuffer`
- Contains the grayscale/processed image data
- Useful for debugging locator issues

### When to Use Each Canvas {#when-to-use-canvas}

| Use Case | Canvas to Use |
|----------|---------------|
| Drawing bounding boxes | `overlay` |
| Highlighting detected barcodes | `overlay` |
| Custom scan line visualization | `overlay` |
| Debugging image processing | `image` |
| Checking processed resolution | Either (they have same dimensions) |

### Important: Coordinate System {#canvas-coordinate-system}

When drawing on the overlay canvas, use `result.box` and `result.boxes` coordinates directly - **no scaling is needed**. These coordinates are already in the overlay canvas's coordinate space.

```javascript
Quagga.onProcessed(function(result) {
  const ctx = Quagga.canvas.ctx.overlay;
  const canvas = Quagga.canvas.dom.overlay;

  if (!ctx || !canvas) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!result) return;

  for (const item of Array.isArray(result) ? result : [result]) {
    if (!item.box) continue;
    Quagga.ImageDebug.drawPath(item.box, {x: 0, y: 1}, ctx, {
      color: "green", lineWidth: 2
    });
  }
});
```

> **Note**: Scaling is only needed when drawing on a **different** canvas (like a custom overlay on the original video element). See [Working with Box Coordinates](../how-to-guides/working-with-coordinates.md) for details.

### CSS Styling {#canvas-css-styling}

The overlay canvas can be styled with CSS for positioning:

```css
/* Default positioning (handled automatically by Quagga) */
canvas.drawingBuffer {
  position: absolute;
  top: 0;
  left: 0;
}

/* Ensure proper stacking */
#scanner-container {
  position: relative;
}
```

## ImageDebug Helper {#imagedebug-helper}

Quagga provides a helper for drawing debug visualizations:

```javascript
// Draw a path (array of points)
Quagga.ImageDebug.drawPath(points, offset, ctx, options);

// Example
Quagga.ImageDebug.drawPath(
  result.box,
  { x: 0, y: 1 },
  overlayCtx,
  { color: "green", lineWidth: 2 }
);
```

## Complete Example {#complete-example}

```javascript
// Initialize
Quagga.init({
  inputStream: {
    type: "LiveStream",
    target: document.querySelector('#scanner'),
    constraints: {
      width: 640,
      height: 480,
      facingMode: "environment"
    }
  },
  decoder: {
    readers: ["code_128_reader", "ean_reader"]
  }
}, function(err) {
  if (err) {
    console.error(err);
    return;
  }

  // Start scanning
  Quagga.start();
});

// Handle detections
Quagga.onDetected(function(result) {
  for (const item of Array.isArray(result) ? result : [result]) {
    if (item.codeResult) console.log("Barcode detected:", item.codeResult.code);
  }

  // Stop after first detection
  Quagga.stop();

  // Cleanup
  Quagga.offDetected();
  Quagga.offProcessed();
});

// Visualize processing
Quagga.onProcessed(function(result) {
  const ctx = Quagga.canvas.ctx.overlay;
  const canvas = Quagga.canvas.dom.overlay;

  if (!ctx || !canvas) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!result) return;
  for (const item of Array.isArray(result) ? result : [result]) {
    if (!item.box) continue;
    Quagga.ImageDebug.drawPath(item.box, {x: 0, y: 1}, ctx, {
      color: "green",
      lineWidth: 2
    });
  }
});

// Stop button
document.querySelector('#stop').addEventListener('click', function() {
  Quagga.stop();
  Quagga.offDetected();
  Quagga.offProcessed();
});
```

## Error codes {#error-codes}

Quagga assigns a numeric `code` to errors it creates. Compare it with the named
constants on `Quagga.ErrorCode` so your application can handle errors even when the
message changes. This works for exceptions, rejected promises and callback errors.

```javascript
try {
  await Quagga.init(config);
} catch (err) {
  if (err?.code === Quagga.ErrorCode.UNKNOWN_READER) {
    console.error('Check decoder.readers and plugin registration.', err.message);
  } else {
    throw err;
  }
}
```

| Constant | Code | Meaning |
| --- | ---: | --- |
| `CAMERA_UNAVAILABLE` | -1 | Camera APIs are unavailable or the video stream failed to start. |
| `INVALID_CONFIGURATION` | 1000 | Invalid scan-line or adjacent-line settings. The error is a `TypeError`. |
| `UNKNOWN_READER` | 1001 | A requested reader or supplement is unregistered. |
| `DUPLICATE_READER` | 1002 | The decoder rejected a duplicate registration. |
| `INVALID_TARGET` | 1003 | Live scanning requires a viewport. |
| `MISSING_CALLBACK` | 1004 | Event subscription options lack a callback. |
| `NOT_INITIALIZED` | 2000 | Initialization is incomplete or required state is missing. |
| `INITIALIZATION_ABORTED` | 2001 | Initialization was cancelled. |
| `UNSUPPORTED_STREAM` | 2002 | The environment cannot create the requested stream. |
| `MISSING_IMAGE_SOURCE` | 3000 | The image stream needs a source. |
| `IMAGE_LOAD_FAILED` | 3001 | Loading failed, for example due to an invalid data URL or HTTP error. |
| `IMAGE_DECODE_FAILED` | 3002 | The Node image loader could not produce pixels. Check `err.cause` for details. |
| `INVALID_IMAGE_DIMENSIONS` | 3003 | Image dimensions are invalid or incompatible. |
| `CANVAS_UNAVAILABLE` | 3004 | Quagga could not obtain a canvas context. |
| `MISSING_DEPENDENCY` | 3005 | Node.js could not load a [required image decoding dependency](dependencies.md#nodejs-image-decoding-requirements). Check `err.cause` and verify that both `ndarray-pixels` and `sharp` are installed. |

Errors passed through from browsers, Node or plugins may use their own codes or
names, such as `NotAllowedError` for camera permission denial. Handle these separately.
A scan that finds no barcode is a normal outcome. The numeric error codes are
unrelated to `codeResult.code` and the pattern matching errors in `decodedCodes`.

## Related {#related}

- [Configuration Reference](configuration.md) - Complete configuration options
- [CameraAccess API](camera-access.md) - Camera control methods
- [Supported Barcode Types](readers.md) - Available barcode readers
- [Getting Started](../getting-started.md) - Basic usage examples

---

[← Back to Reference](index.md)
