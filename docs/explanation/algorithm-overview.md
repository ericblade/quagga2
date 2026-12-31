# Algorithm Overview {#algorithm-overview}

This page provides a high-level overview of how Quagga2 processes images to detect and decode barcodes.

## Processing Pipeline {#processing-pipeline}

Quagga2 processes each frame through a multi-stage pipeline:

```
Input Image → Preprocessing → Localization → Decoding → Result
```

### 1. Preprocessing {#preprocessing}

- **Scaling**: Image is resized based on `inputStream.size`
- **Grayscale conversion**: Color image converted to grayscale
- **Area cropping**: If `inputStream.area` is set, crop to that region

### 2. Localization {#localization}

When `locate: true` (default):

1. **Binarization**: Convert to black/white using Otsu's method
2. **Grid division**: Split image into patches
3. **Skeletonization**: Extract line structures
4. **Pattern analysis**: Find barcode-like patterns
5. **Bounding box**: Calculate barcode region

See [How Barcode Localization Works](how-barcode-localization-works.md) for detailed explanation.

### 3. Decoding {#decoding}

1. Sample grayscale pixels along a line crossing a candidate barcode.
2. Use the current [scanline processor](../reference/configuration.md#decoder-scanline-processors) to convert the grayscale values into a binary pattern.
3. Ask the configured readers to decode the pattern in order, including any format-specific checks.
4. [Confirm the result on nearby lines](../reference/configuration.md#decoder-adjacent-line-checks) when enabled for the reader. If confirmation fails, try the next reader.
5. If the pass finds no code, try the next offset or processor on the same regions.
6. If all processors miss, repeat the search with the next configured [scan-line extension](../reference/configuration.md#decoder-scanline-extensions).

With [multiple mode](../reference/configuration.md#decoder-multiple), each box
gets its own attempts. Quagga keeps the first confirmed read for each box and
then appends matches from all whole-image readers. In single mode, a confirmed
scan-line read ends the search.

## Key Algorithms {#key-algorithms}

### Otsu's Method {#otsus-method}

Otsu chooses a brightness cutoff by separating pixels into dark and light groups.
The locator counts brightness levels across the image or within patches.
The decoder normally tries adaptive and midpoint thresholds. You can also
select `"otsu"` to choose one cutoff from the brightness of the pixels on
each scan line. Changing the decoder processor leaves the locator unchanged.

For example, on the Honda VIN fixture (`code_39_vin/image-007.jpg`) at the
default 800-pixel size, Otsu reads the printed VIN in Node and the browser
with either `halfSample` setting. Adaptive and midpoint both miss it at that size.

### Connected Component Labeling {#connected-component-labeling}

Groups adjacent pixels into distinct regions. Used during localization to identify potential barcode patterns.

### Image Moments {#image-moments}

Mathematical technique to calculate orientation and position of detected patterns.

## Performance Characteristics {#performance-characteristics}

| Factor | Impact | Mitigation |
|--------|--------|------------|
| Image size | Linear increase | Use `inputStream.size` |
| Number of readers | Linear increase | Only enable needed readers |
| Localization | ~60% of processing time | Use `locate: false` if position known |
| Half sampling | 4x faster | Keep `halfSample: true` |

## Related {#related}

- [How Barcode Localization Works](how-barcode-localization-works.md) - Detailed localization explanation
- [Architecture](architecture.md) - Code structure overview
- [Optimize Performance](../how-to-guides/optimize-performance.md) - Performance tuning

---

[← Back to Explanation](index.md)
