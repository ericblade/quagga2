# Handle Difficult Barcodes {#handle-difficult-barcodes}

This guide provides techniques for improving barcode detection in challenging conditions.

## Common Challenges {#common-challenges}

- Poor lighting or shadows
- Blurry or out-of-focus images
- Small or distant barcodes
- Damaged or partially obscured barcodes
- Low contrast between bars and background

## Improving Detection {#improving-detection}

For live scanning, try the [camera torch and zoom controls](camera-settings.md)
when the label is poorly lit or too small in the preview.

### Adjust Patch Size {#adjust-patch-size}

For small or distant barcodes, use a smaller patch size:

```javascript
locator: {
  patchSize: "small"  // or "x-small" for very small barcodes
}
```

### Increase Resolution {#increase-resolution}

Higher resolution provides more detail:

```javascript
inputStream: {
  size: 1280,  // Larger processing size
  constraints: {
    width: { ideal: 1920 },
    height: { ideal: 1080 }
  }
}
```

### Disable Half Sampling {#disable-half-sampling}

For fine details, process at full resolution:

```javascript
locator: {
  halfSample: false
}
```

### Try another scan-line processor {#try-another-scan-line-processor}

If boxes cover the barcode but the text is wrong or missing, try a different
[scan-line processor](../reference/configuration.md#decoder-scanline-processors).
By default, midpoint runs only after a miss. To start with midpoint when
adaptive returns an incorrect value, replace the list with `["midpoint"]`.

```javascript
decoder: {
  readers: ["ean_reader"],
  scanlineProcessors: ["midpoint"]
}
```

If no boxes cover the barcode, adjust resolution and locator settings first.

### Try a longer scan line

If a box cuts off the ends of a barcode, the default
[`decoder.scanlineExtensions`](../reference/configuration.md#decoder-scanline-extensions)
setting tries 10% beyond each end of the box, then 35% and 40% if needed.
Check that longer lines do not pick up nearby barcodes.

### When the box includes nearby text {#refining-a-label}

Look at the outline in the [file input example](../examples/file_input.html).
If the box includes text above or below the bars, the scan lines may cross
the text or run at the wrong angle. Enable **Locate** and **Refine on miss**
and click **Rerun** with the same file. Compare the outline and the decoded
value. You can also toggle **Refine on miss** in the
[live camera](../examples/live_w_locator.html),
[static images](../examples/static_images.html) and
[thresholding comparison](../examples/locator_thresholding.html) examples.

Use [`locator.refineOnMiss: true`](../reference/configuration.md#locator-refine-on-miss)
to enable the same retry in your app. If no box appears, try changing
`locator.patchSize` or `locator.halfSample` first. Refinement needs an existing box.

## Handling False Positives {#handling-false-positives}

### Validate Results {#validate-results}

Check the format and any constraints your application knows about. EAN and
UPC readers already check the check digit. Several misread digits can still
produce a valid checksum, so a product lookup can add useful evidence.

```javascript
Quagga.onDetected(function(result) {
  // Check if result has expected format
  if (result.codeResult.format !== 'ean_13') {
    return;  // Ignore unexpected formats
  }
  
  // Example application check against your own product catalog
  if (!knownProductCodes.has(result.codeResult.code)) {
    return;
  }
  
  processBarcode(result.codeResult.code);
});
```

### Use pattern errors to check a read {#check-pattern-errors}

For EAN-8, you can check how well each of the eight digits matched its
expected bar and space widths. The mean describes the whole set of digits.
The maximum highlights a single poor match that the mean might hide.

```javascript
function ean8Errors(codeResult) {
  if (codeResult?.format !== 'ean_8') return null;

  const errors = (codeResult.decodedCodes ?? [])
    .filter(part => Number.isInteger(part?.code) && Number.isFinite(part?.error))
    .map(part => part.error);

  // Skip guard patterns, keep exact matches (error === 0), and require all digits.
  if (errors.length !== 8) return null;
  return {
    mean: errors.reduce((sum, error) => sum + error, 0) / errors.length,
    max: Math.max(...errors)
  };
}

Quagga.onDetected(result => {
  const scores = ean8Errors(result.codeResult);
  if (!scores) return;
  console.log(result.codeResult.code, scores);

  // Illustrative limit for this example. Measure your own before deploying.
  if (scores.mean > 0.10) return; // Wait for another detection.
  processBarcode(result.codeResult.code);
});
```

For example, two Node scans of `test/fixtures/ean_8/image-005.jpg` at
[commit 569bceb](https://github.com/ericblade/quagga2/commit/569bceb) with
`locator.halfSample: true` produced these results. Both passed the checksum.
Reader changes can affect which value a later version returns.

| Input size | Patch size | Decoded value | Mean error | Maximum error |
|---|---|---|---:|---:|
| 800 | medium | `90162602` (correct) | 0.051 | 0.065 |
| 640 | large | `04070429` (incorrect) | 0.169 | 0.202 |

The example limit separates these two reads. To choose a limit for your app,
log scores for known labels under typical lighting, distances and camera
conditions. Compare the wrong reads you would accept with the correct reads
you would discard, then check your limit on a separate set of labels.
A low error alone cannot guarantee the right code.

This example waits for another frame if scores are missing. For other formats,
check [which readers report pattern errors](../reference/api.md#pattern-error)
before applying a filter. If scores are unavailable, consider confirming
the code across frames instead.

### Require Multiple Reads {#require-multiple-reads}

For a single image, try [requiring matching reads on nearby lines](configure-readers.md#confirm-nearby-lines).
This can reject a misread caused by a scratch across one scan line. A defect
that affects several lines can still produce the same wrong value.

For video, you can also confirm detection across multiple frames:

```javascript
let lastCode = null;
let readCount = 0;

Quagga.onDetected(function(result) {
  const code = result.codeResult.code;
  
  if (code === lastCode) {
    readCount++;
    if (readCount >= 3) {
      // Confirmed detection
      processBarcode(code);
      readCount = 0;
    }
  } else {
    lastCode = code;
    readCount = 1;
  }
});
```

## Using Debug Flags {#using-debug-flags}

Enable visual debugging to understand detection issues:

```javascript
Quagga.init({
  debug: true,
  decoder: {
    debug: {
      drawBoundingBox: true,
      drawScanline: true
    }
  },
  locator: {
    debug: {
      showFoundPatches: true
    }
  }
});
```

See [Use Debug Flags](use-debug-flags.md) for complete details.

## Related {#related}

- [Configuration Reference](../reference/configuration.md) - All configuration options
- [Optimize Performance](optimize-performance.md) - Balance accuracy vs speed
- [Use Debug Flags](use-debug-flags.md) - Diagnostic tools

---

[← Back to How-To Guides](index.md)
