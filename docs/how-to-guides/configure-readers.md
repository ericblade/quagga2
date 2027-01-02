# Configure Barcode Readers {#configure-readers}

This guide explains how to configure which barcode formats Quagga2 will detect.

## Basic Configuration {#basic-configuration}

Specify readers in the `decoder.readers` array:

```javascript
Quagga.init({
  decoder: {
    readers: ["code_128_reader", "ean_reader"]
  }
});
```

The `readers` list controls which formats to try on each line.
[`decoder.scanlineProcessors`](../reference/configuration.md#decoder-scanline-processors)
controls how grayscale pixel values become the binary pattern that readers
attempt to decode. Each pass keeps your reader order.

## Available Readers {#available-readers}

| Reader | Format | Common Uses |
|--------|--------|-------------|
| `code_128_reader` | Code 128 | Shipping, packaging |
| `ean_reader` | EAN-13 | Retail products |
| `ean_8_reader` | EAN-8 | Small products |
| `upc_reader` | UPC-A | North American retail |
| `upc_e_reader` | UPC-E | Small products |
| `code_39_reader` | Code 39 | Industrial |
| `code_39_vin_reader` | Code 39 VIN | Vehicle identification |
| `codabar_reader` | Codabar | Libraries, blood banks |
| `i2of5_reader` | Interleaved 2 of 5 | Warehouse |
| `2of5_reader` | Standard 2 of 5 | Industrial |
| `code_93_reader` | Code 93 | Logistics |
| `code_32_reader` | Code 32 | Italian pharmaceuticals |

For Interleaved 2 of 5 printed as concentric rings, use `decoder.circular: true`
with `locate: false`. See [scanning circular labels](../reference/readers.md#circular-i2of5).

## Reader Priority {#reader-priority}

Readers are processed in order. Put most likely formats first:

```javascript
decoder: {
  readers: [
    "ean_reader",     // Most common - checked first
    "upc_reader",     // Second most common
    "code_128_reader" // Fallback
  ]
}
```

## Confirm reads on nearby lines {#confirm-nearby-lines}

To require one additional matching line for most readers, but allow a single
Code 128 read and require two additional matches for Pharmacode, use:

```javascript
decoder: {
  adjacentLineChecks: 1,
  readers: [
    "ean_reader",
    "code_39_reader",
    { format: "code_128_reader", config: { adjacentLineChecks: 0 } },
    { format: "pharmacode_reader", config: { adjacentLineChecks: 2 } }
  ]
}
```

Omit the decoder setting to keep each [reader's default](../reference/configuration.md#decoder-adjacent-line-checks).
When you call `Quagga.setReaders()`, the decoder setting still applies to the
new list. Include any individual overrides in the new reader entries.
If a count is invalid or a replacement reader fails to initialize,
`setReaders()` throws and keeps the previous readers active.

## EAN and UPC Supplements {#ean-supplements}

Use `supplements` with EAN-13, UPC-A or UPC-E. To read codes with and without
an add-on, list the same reader twice. Try the instance that requires a
supplement first so the plain reader doesn't take the main code and skip the add-on.

```javascript
decoder: {
  readers: [
    {
      format: "ean_reader",
      config: {
        supplements: ["ean_5_reader", "ean_2_reader"]
      }
    },
    "ean_reader"
  ]
}
```

For UPC-A or UPC-E, change both reader names to `upc_reader` or `upc_e_reader`,
respectively. Keep the same supplement names.

For EAN-8, use `"ean_8_reader"` on its own. It ignores the supplement setting.

## Best Practices {#best-practices}

1. **Only enable needed readers** - More readers = slower performance
2. **Order by frequency** - Put most common formats first
3. **Test thoroughly** - Some formats can conflict

## Related {#related}

- [Supported Barcode Types](../reference/readers.md) - Complete reader documentation
- [Configuration Reference](../reference/configuration.md) - All configuration options

---

[← Back to How-To Guides](index.md)
