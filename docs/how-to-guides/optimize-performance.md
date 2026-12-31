# Optimize Performance {#optimize-performance}

This guide covers techniques to improve Quagga2's barcode scanning performance.

## Overview {#overview}

Performance optimization in Quagga2 involves balancing accuracy against speed. The key areas to optimize are:

- Input resolution and scaling
- Locator configuration
- Reader selection
- Processing frequency

## Input Resolution {#input-resolution}

### Using `inputStream.size` {#inputstream-size}

Reducing the processing resolution is the most effective way to improve performance:

```javascript
Quagga.init({
  inputStream: {
    size: 640  // Process at 640px max dimension instead of full resolution
  }
});
```

**Recommended values:**
- **1280px** - High quality, slower (good for static images)
- **800px** - Balanced (default for `decodeSingle`)
- **640px** - Fast (recommended for live scanning)
- **480px** - Very fast (may reduce accuracy)

### Camera Constraints {#camera-constraints}

Request only the resolution you need:

```javascript
inputStream: {
  constraints: {
    width: { ideal: 1280 },
    height: { ideal: 720 }
  }
}
```

## Locator Configuration {#locator-configuration}

### Half Sampling {#half-sampling}

Use `locator.halfSample` to reduce localization work while keeping decode detail.
The browser's separate [`inputStream.halfSample`](../reference/configuration.md#inputstream-halfsample)
also reduces decoder resolution and can make small barcodes unreadable.

```javascript
locator: {
  halfSample: true  // Processes at half resolution
}
```

### Patch Size {#patch-size}

Larger patch sizes are faster but may miss small barcodes:

```javascript
locator: {
  patchSize: "large"  // Options: x-small, small, medium, large, x-large
}
```

[`locator.refineOnMiss`](../reference/configuration.md#locator-refine-on-miss)
defaults to `false`. Enabling it retains patch references until the first
decode finishes. In single mode, any confirmed read skips the edge checks.
In multiple mode, undecoded boxes still incur that cost. Each configured
whole-image reader also runs once per frame in multiple mode.
Each changed box can incur another round of scan lines, extensions, processors
and readers. On a live camera, measure processing time with a clear label
and with a label that stays in view but repeatedly fails to decode. The
latter can trigger the extra work on every scan.

## Reader Selection {#reader-selection}

[Nearby line confirmation](../reference/configuration.md#decoder-adjacent-line-checks)
adds work only after a reader finds a candidate. Each candidate can require up
to six more calls to that reader. Quagga stops as soon as enough lines agree.

Only enable the barcode formats you need:

```javascript
decoder: {
  readers: ["code_128_reader"]  // Don't enable all readers
}
```

## Scan-line retries {#scan-line-retries}

By default, the decoder tries adaptive thresholds first. A miss with
candidate boxes can trigger up to six midpoint passes over the same boxes.
Quagga reuses the grayscale samples between midpoint passes. Each offset
repeats reader checks without repeating localization. Measure
frames with unreadable candidates on the target device, especially with
many readers. Set [`decoder.scanlineProcessors`](../reference/configuration.md#decoder-scanline-processors)
to `["adaptive"]` and [`decoder.scanlineExtensions`](../reference/configuration.md#decoder-scanline-extensions)
to `[0.1]` to limit the search to one pass. Each additional extension can
repeat all processor and reader attempts on new scan lines. With the default
processors and extensions, a complete miss can try 16 lines × 7 passes per box
at the first length and 8 lines × 7 passes at each of the next two lengths.

To reduce work on retries while keeping the first search intact, set
`slices` on the retry entries. For example, the following configuration
limits each processor to 16 lines initially and 4 per retry.

```javascript
decoder: {
  scanlineExtensions: [
    0.10,
    { extension: 0.35, slices: 4 },
    { extension: 0.40, slices: 4 }
  ]
}
```

Fewer lines can miss a readable part of a damaged or partly covered barcode.
In the [live camera example](../examples/live_w_locator.html) or the
[file input example](../examples/file_input.html), start with
**Adaptive only** under **Scan-line processors** and **10% only (16 lines)**
under **Scan-line extensions and slices**. Switch the processors to the default
to measure the effect of midpoint retries. Then try the longer extensions
and compare the default slice counts with 8 or 16 lines at every length.
For file input, click **Rerun** to compare decoded values on the same image.
For live scanning, keep the labels, lighting and camera settings the same
and check decoded values as well as scan rate.

The live example starts at 10 scans per second. Set **Scan limit (scans/sec)**
to 60 when benchmarking. If both configurations reach that limit, the
display refresh rate or the scan limit may hide differences in processing time.

## Processing Frequency {#processing-frequency}

Quagga defaults to [60 scans per second](../reference/configuration.md#frequency)
for live camera input. Lower the rate to reduce CPU usage. Quagga skips missed
scans and waits for the current decode to finish before reusing its image buffer.
At 10 scans per second, the 100 ms interval includes time the browser needs for
rendering and other application work.

```javascript
Quagga.init({
  frequency: 10  // Max 10 scans per second
});
```

## Disable Localization {#disable-localization}

If barcode position is fixed, disable localization entirely:

```javascript
Quagga.init({
  locate: false,
  inputStream: {
    area: {
      top: "25%",
      right: "25%",
      bottom: "25%",
      left: "25%"
    }
  }
});
```

## Related {#related}

- [Configuration Reference](../reference/configuration.md) - All configuration options
- [How Barcode Localization Works](../explanation/how-barcode-localization-works.md) - Understanding the algorithm

---

[← Back to How-To Guides](index.md)
