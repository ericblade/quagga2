# Supported Barcode Types {#supported-barcode-types}

Quagga2 supports a wide variety of 1D barcode formats. This page lists all available barcode readers and how to configure them.

## Available Readers {#available-readers}

Quagga2 includes built-in readers for the following barcode formats:

| Reader Name | Barcode Format | Common Uses |
|-------------|----------------|-------------|
| `code_128_reader` | [Code 128](https://en.wikipedia.org/wiki/Code_128), [GS1-128](https://en.wikipedia.org/wiki/GS1-128) | General purpose, shipping, packaging, supply chain |
| `ean_reader` | [EAN-13](https://en.wikipedia.org/wiki/International_Article_Number) | Retail products worldwide |
| `ean_8_reader` | [EAN-8](https://en.wikipedia.org/wiki/EAN-8) | Small retail products |
| `code_39_reader` | [Code 39](https://en.wikipedia.org/wiki/Code_39) | Automotive, defense, healthcare |
| `code_39_vin_reader` | [Code 39 VIN](#code-39-vin-barcodes) | Vehicle Identification Numbers (1981 and later) |
| `codabar_reader` | [Codabar](https://en.wikipedia.org/wiki/Codabar) | Libraries, blood banks, logistics |
| `upc_reader` | [UPC-A](https://en.wikipedia.org/wiki/Universal_Product_Code) | Retail products (North America) |
| `upc_e_reader` | [UPC-E](https://en.wikipedia.org/wiki/Universal_Product_Code#UPC-E) | Small retail products |
| `i2of5_reader` | [Interleaved 2 of 5](https://en.wikipedia.org/wiki/Interleaved_2_of_5) | Warehouse, distribution |
| `2of5_reader` | [Standard 2 of 5](https://en.wikipedia.org/wiki/Two-out-of-five_code) | Industrial, airline tickets |
| `code_93_reader` | [Code 93](https://en.wikipedia.org/wiki/Code_93) | Logistics, retail |
| `code_32_reader` | [Code 32](https://en.wikipedia.org/wiki/Pharmacode#Code_32) | Italian pharmaceuticals |
| `pharmacode_reader` | [Pharmacode](https://en.wikipedia.org/wiki/Pharmacode) | Pharmaceutical packaging |

## Basic Configuration {#basic-configuration}

Specify which barcode types to detect in the `decoder.readers` array:

```javascript
Quagga.init({
  decoder: {
    readers: ["code_128_reader"]  // Only detect Code 128
  }
}, function(err) {
  if (err) {
    console.error(err);
    return;
  }
  Quagga.start();
});
```

### Multiple Readers {#multiple-readers}

You can enable multiple readers to detect different barcode types:

```javascript
Quagga.init({
  decoder: {
    readers: [
      "code_128_reader",
      "ean_reader",
      "upc_reader"
    ]
  }
});
```

## Important Considerations {#important-considerations}

### Reader Priority and Order {#reader-priority-and-order}

**Quagga follows the `readers` order within each stage, trying scan lines before whole-image decoding.** The first reader whose result passes any required [nearby line confirmation](configuration.md#decoder-adjacent-line-checks) wins.

This allows you to prioritize certain formats over others when multiple formats might match the same barcode pattern:

```javascript
decoder: {
    // EAN-13 checked first, then UPC formats
    readers: ['ean_reader', 'upc_reader', 'upc_e_reader']
}
```

**Why order matters:**

- Readers are processed sequentially, not in parallel
- Some readers may return false positives for other formats
- Example: EAN-13 and UPC-A/UPC-E share similar patterns and can clash
- The first successful reader wins on each line. [Scan-line processors](configuration.md#decoder-scanline-processors) keep that order on every pass. In multiple mode, retries continue independently for each undecoded box.

**Best practice**: List your most commonly expected barcode types first for best accuracy and performance.

### Don't Enable All Readers {#dont-enable-all-readers}

**Why not enable all readers by default?**

- More readers = more processing time
- Increased chance of false positives
- Some formats overlap and can interfere

**Best practice**: Only enable the barcode formats you actually need to scan.

### Format Conflicts {#format-conflicts}

Some barcode formats are subsets or extensions of others:

- **UPC-A** is a subset of **EAN-13**
- **EAN-8** is shorter version of **EAN-13**
- **Code 39** and **Code 39 VIN** share similar patterns

Be careful when enabling multiple related formats together.

## Code 39 VIN Barcodes {#code-39-vin-barcodes}

The `code_39_vin_reader` reads a Code 39 barcode only if it holds a 17-character Vehicle Identification Number (VIN):

- The letters `I`, `O` and `Q` are not allowed in a VIN. A code with one of them inside the 17 characters is not returned.
- The reader accepts an optional `I` before the VIN. It rejects any other extra characters, including spaces.
- The check digit is not checked.

After a successful VIN scan, `result.codeResult.code` contains only the 17-character VIN. Check the first character in `decodedCodes` to see whether the barcode included the prefix.

```js
const hasPrefix = result.codeResult.decodedCodes[0] === 'I';
```

For vehicles made before 1981, use `code_39_reader` and parse the result yourself. Their VINs may have a different length.

## GS1-128 Barcodes {#gs1-128-barcodes}

[GS1-128](https://en.wikipedia.org/wiki/GS1-128) (formerly known as EAN-128 or UCC-128) is a subset of Code 128 used extensively in supply chain and logistics. It uses special FNC1 (Function Code 1) characters to separate variable-length data fields called Application Identifiers (AIs).

### How GS1-128 Works {#gs1-128-how-it-works}

GS1-128 barcodes encode structured data using standardized Application Identifiers. For example:
- **AI 01** = GTIN (Global Trade Item Number)
- **AI 10** = Batch/Lot Number
- **AI 17** = Expiration Date
- **AI 21** = Serial Number

The FNC1 character acts as a field separator between variable-length AIs, allowing decoders to know where one field ends and another begins.

### FNC1 Character Handling {#fnc1-character-handling}

When the `code_128_reader` decodes a GS1-128 barcode, FNC1 characters are represented as ASCII 29 (Group Separator, `\x1D` or `\u001d`). This follows the GS1 standard for representing FNC1 in decoded data.

```javascript
Quagga.decodeSingle({
  src: 'gs1-128-barcode.jpg',
  decoder: {
    readers: ['code_128_reader']
  }
}, function(result) {
  if (result && result.codeResult) {
    const code = result.codeResult.code;
    // FNC1 characters appear as ASCII 29 (Group Separator)
    const GS = String.fromCharCode(29);  // '\x1D'
    
    // Split on Group Separator to get individual AI fields
    const fields = code.split(GS);
    console.log('Fields:', fields);
    // Example output: ["", "01034531200000111719050810ABCD1234", ...]
    
    // Or check for GS1-128 format (starts with FNC1)
    if (code.startsWith(GS)) {
      console.log('This is a GS1-128 barcode');
    }
  }
});
```

### Parsing GS1-128 Data {#parsing-gs1-128-data}

Once decoded, you can parse the GS1-128 data using the Application Identifier structure:

```javascript
function parseGS1(code) {
  const GS = String.fromCharCode(29);
  // Remove leading FNC1 if present
  const data = code.startsWith(GS) ? code.substring(1) : code;
  
  // Split by FNC1 separator
  const segments = data.split(GS);
  
  // Parse each segment for its AI
  // (A full implementation would use a complete AI table)
  return segments;
}
```

For full GS1 parsing, consider using a dedicated library like [gs1-barcode-parser](https://www.npmjs.com/package/gs1-barcode-parser) after decoding with Quagga2.

## Accented Characters in Code 128 {#code-128-fnc4}

Code 128 can also hold the upper half of ISO 8859-1 (`é`, `ü`, `ñ`, `ß` and so on). The barcode marks these characters with FNC4 (Function Code 4). The `code_128_reader` applies FNC4 and returns the real characters, so a barcode made from `München` gives `München`. FNC4 itself is not part of the result.

## EAN and UPC Extensions {#ean-extensions}

### EAN-2 and EAN-5 Supplements {#ean-supplements}

EAN-13, UPC-A and UPC-E can carry an extra two digits (EAN-2) or five digits
(EAN-5). The meaning of those digits depends on the publication.

- **Magazines and periodicals**: The main barcode identifies the publication, while the supplement denotes issue numbers or publication dates
- **Books with ISBN**: The 5-digit supplement often encodes the suggested retail price

Supplements are off by default. Configure `supplements` on the reader you want to use.
For UPC-E, use `upc_e_reader`. For example, UPC-E `02725617` with add-on `09`
returns `0272561709` with format `upc_e`.

UPC-A can also be read as EAN-13 with an extra leading zero. For the same
UPC-A symbol `070989106604` with add-on `26`, the reader determines the result.

| Reader | `codeResult.format` | `codeResult.code` | `codeResult.supplement.code` |
| --- | --- | --- | --- |
| `upc_reader` | `upc_a` | `07098910660426` | `26` |
| `ean_reader` | `ean_13` | `007098910660426` | `26` |

To enable supplement decoding:

```javascript
Quagga.init({
  decoder: {
    readers: [{
      format: "ean_reader",
      config: {
        supplements: [
          'ean_5_reader',  // 5-digit supplement
          'ean_2_reader'   // 2-digit supplement
        ]
      }
    }]
  }
});
```

#### Supplement Result Structure {#supplement-result-structure}

When a barcode with a supplement is decoded, the result includes a `supplement` property:

```javascript
{
  codeResult: {
    code: "419871600890101",    // Combined: main barcode + supplement
    format: "ean_13",          // Main barcode format
    supplement: {
      code: "01",              // Supplement digits only
      format: "ean_2"          // "ean_2" or "ean_5"
    }
  }
}
```

The main `codeResult.code` contains the full combined value, while `codeResult.supplement` provides the supplement details separately.

### Important Notes About Supplements {#supplements-notes}

EAN-13, UPC-A and UPC-E use the same supplemental add-ons. You may configure
`ean_2_reader`, `ean_5_reader`, or both for any of these formats.
The output format in `codeResult.supplement.format` will be either `ean_2` or `ean_5`.

Quagga checks the main code and the add-on separately. The main code contains
13 digits for EAN-13, 12 for UPC-A, or 8 for UPC-E. Each supplement
reader must declare a fixed `supplementLength` in digits. If the length is missing
or the decoded string has the wrong length, Quagga tries the next supplement
reader. Leading zeros count, so `09` is a valid two-digit value.

Between consecutive add-on digits, Quagga checks the width of the separating
space and bar. This helps reject printed text that resembles a barcode.

**EAN-8** has no add-ons. The `ean_8_reader` ignores configured supplements
and returns only the eight digits, even if an add-on appears beside the symbol.
See [GS1 General Specifications, section 5.2.2.1](https://ref.gs1.org/standards/genspecs/10.0.0/#page=194).

**Supplement order matters**: The reader stops when it finds the first matching supplement. List `ean_5_reader` before `ean_2_reader` if you want to prioritize 5-digit extensions.

**Reading codes with and without supplements**

A reader configured with a nonempty `supplements` list requires a matching add-on.
To read both kinds of codes, list the reader twice. Put the instance with
supplements first. A plain reader can accept the main barcode before Quagga
tries to read the add-on.

```javascript
Quagga.init({
  decoder: {
    readers: [
      {
        format: "ean_reader",
        config: {
          supplements: ['ean_5_reader', 'ean_2_reader']
        }
      },
      "ean_reader"  // Fall back to the main EAN-13 code
    ]
  }
});
```

For UPC-A, replace both occurrences of `ean_reader` with `upc_reader`.
For UPC-E, use `upc_e_reader` in both places.

## External Readers {#external-readers}

Quagga2 supports external reader modules for additional barcode formats not built into the core library.

### QR Code Reader {#qr-code-reader}

For QR code support, see [quagga2-reader-qr](https://github.com/ericblade/quagga2-reader-qr).

External readers extend Quagga2's capabilities beyond 1D barcodes:

```javascript
import Quagga from '@ericblade/quagga2';
import QRReader from 'quagga2-reader-qr';

// Register external reader
Quagga.registerReader('qr', QRReader);

Quagga.init({
  decoder: {
    readers: ['qr']  // Use external QR reader
  }
});
```

### External Reader Priority {#external-reader-priority}

Quagga tries scan-line readers in `readers` order. If no scan line succeeds or
the locator finds no boxes, it tries [whole-image readers](../how-to-guides/external-readers.md#image-based-readers)
in the same order. With [`multiple: true`](configuration.md#decoder-multiple),
it always tries all whole-image readers after the scan-line stage.

```javascript
// Register external reader first
Quagga.registerReader('my_custom_reader', MyCustomReader);

// Use in config - position determines priority
Quagga.init({
  decoder: {
    // Try the external scan-line reader first
    readers: ['my_custom_reader', 'ean_reader', 'code_128_reader']
  }
});
```

**Key points:**
- External readers must be registered via `registerReader()` before use
- Within each stage, external and built-in readers follow the same priority rules

### Creating Custom Readers {#creating-custom-readers}

You can create your own barcode reader implementations by extending the `BarcodeReader` prototype exported by Quagga2. See [How-To: Create External Readers](../how-to-guides/external-readers.md) for details.

## Reader Performance {#reader-performance}

Different readers have different performance characteristics:

**Fastest readers**:

- `code_128_reader` - Optimized, widely used
- `ean_reader` - Fast and reliable

**Slower readers**:

- `code_39_reader` - More complex pattern
- `i2of5_reader` - Requires more validation

**Resource intensive**:

- Multiple readers enabled simultaneously
- Readers with supplements configured

## Scanning circular Interleaved 2 of 5 {#circular-i2of5}

**Use `locate: false` for circular barcodes.** Automatic localization is
unreliable for concentric rings. It can miss the symbol entirely or draw
separate boxes around parts of the same circle. Guide users to center the
rings in the viewfinder or in the area set by `inputStream.area`. Keep the
whole symbol visible.

```javascript
const result = await Quagga.decodeSingle({
  src: "circular-label.png",
  locate: false,
  decoder: {
    circular: true,
    readers: ["i2of5_reader"]
  }
});
```

Quagga reads from the outside toward the center, like tracing a wheel's
spokes inward. By default, three different spokes must agree. If narrow
rings blur together, move closer or try a larger `inputStream.size`.

**Check the expected length and value in your application.** Circular mode
accepts a single pair of digits and allows smaller gaps around the symbol.
Unrelated markings can resemble a short code. Keep leading zeros when
comparing values. See [circular decoder settings](configuration.md#decoder-circular)
for the scan and confirmation options.

## Scanning Pharmacode reliably {#pharmacode-scan-lines}

Automatic localization is unreliable for Pharmacode. Design your application
to use `locate: false` and guide users to center the barcode in a designated
area of the image or viewfinder. A horizontal scan line through that area
should cross every bar, with clear space at both ends.

**Warning: A backward scan can return a different valid value.** For example,
the Pharmacode in `test/fixtures/pharmacode/image-005.jpg` reads as `64`
upright and `95` when rotated 180°. Show users which way to hold the package.
The reader's `direction` field cannot tell you whether the package is upright.

For patterns with both narrow and wide bars, the reader also checks the
largest gap against the widest bar. This helps reject unrelated marks that
look like a two-bar code. A single gap can pass a spacing consistency check
because there are no other gaps to compare it with.

Pharmacode has no check digit. To help reject partial reads, the decoder
checks up to three parallel lines on each side of the original scan line.
By default, two must agree on the value, start position and reading direction. A backward
scan can pass this check because all three lines can read the same reversed pattern.

### Bar width errors {#pharmacode-width-errors}

Each entry in `decodedCodes` describes one bar. Its `code` is `0` for a narrow
bar and `1` for a wide bar. Its `error` is the absolute difference between the
measured and expected width, divided by the expected width.

Each bar spans samples from `start` (inclusive) to `end` (exclusive) in
decoding order. These positions cover the original dark run before smoothing
and exclude the spaces on either side. For a reverse read, the corresponding
range on the original scan line of length `n` is `[n - end, n - start)`.

Pharmacode fits a narrow width and a wide-to-narrow ratio to the smoothed
scan line. It measures each bar's error **before smoothing** against the
width for its decoded class. For example, three narrow bars measuring
`10, 11, 10` pixels smooth to `10, 10, 10`. Their errors are `0, 0.10, 0`.
Doubling all widths in this example gives the same errors.

The fit uses the bars themselves. Short patterns and patterns with only
one bar width can fit closely even when the value is wrong. These errors
describe width variation only and use a different scale from other readers.

## Validation {#validation}

EAN-13, EAN-8, UPC-A and UPC-E require one additional matching scan line by
default. Pharmacode requires two. You can [change this count](configuration.md#decoder-adjacent-line-checks)
for all readers or for a single reader. Setting it to zero leaves check digit validation in place.

Some barcode formats include check digits for validation:

- **EAN-13/EAN-8**: Built-in check digit
- **Code 128**: Built-in check digit
- **UPC-A/UPC-E**: Built-in check digit

For additional validation in your application, consider using [barcode-validator](https://github.com/ericblade/barcode-validator).

## Related {#related}

- [Configuration Reference](configuration.md) - Complete config options
- [API Documentation](api.md) - How to use Quagga2 methods
- [Pattern errors by reader](api.md#pattern-error) explains what `decodedCodes` contains.
- [Handling false positives](../how-to-guides/handle-difficult-barcodes.md#handling-false-positives) covers validation, error scores and repeated reads.

---

[← Back to Reference](index.md)
