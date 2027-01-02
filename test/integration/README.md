# Integration Tests

## Test Infrastructure

This directory contains integration tests for Quagga2's barcode decoder functionality. The tests have been organized into separate files per decoder type for better maintainability.

### File Structure

- `helpers.ts` - Shared test utilities and configuration functions
- `integration.spec.ts` - General integration tests (parallel decoding, edge cases)
- `decoders/` - Individual decoder test files:
  - `ean.spec.ts` - EAN-13 barcode tests
  - `ean_extended.spec.ts` - EAN with supplements (EAN-2, EAN-5)
  - `ean_8.spec.ts` - EAN-8 barcode tests
  - `upc.spec.ts` - UPC-A barcode tests
  - `upc_extended.spec.ts` - UPC-A and UPC-E supplements, including UPC-A read as EAN-13
  - `upc_e.spec.ts` - UPC-E barcode tests
  - `code_128.spec.ts` - Code 128 barcode tests
  - `code_39.spec.ts` - Code 39 barcode tests
  - `code_39_vin.spec.ts` - Code 39 VIN (Vehicle Identification Number) tests
  - `code_32.spec.ts` - Code 32 (Italian Pharmacode) tests
  - `code_93.spec.ts` - Code 93 barcode tests
  - `codabar.spec.ts` - Codabar barcode tests
  - `i2of5.spec.ts` - Interleaved 2 of 5 barcode tests
  - `2of5.spec.ts` - Standard 2 of 5 barcode tests
- `external-reader.spec.ts` - Tests for external reader functionality

## Adding a fixture

Put the image in `test/fixtures/<format>/` and add its filename, expected result and format
to the matching decoder spec. Use `runDecoderTestBothHalfSample` to exercise the locator
at both resolutions. Each case calls `decodeSingle` once and checks the exact code and
format. A missing or incorrect result fails the test in both Node and the browser.
Use `runNoCodeTest` for images where the reader should reject the pattern.

Leave `inputStream.size` unset to exercise the `decodeSingle` default (800 pixels
on the longest side). If a fixture fails, try `size: 0` to keep the original image
dimensions before choosing a specific scale. Verify the chosen setting in both
Node and the browser. Each test uses one size and never retries at another size.

Start with the settings shared by the decoder's fixtures. If one image needs different
settings, add a `settings` function to that fixture. It receives the current
`locator.halfSample` value. Return only the fields to change in `inputStream`, `locator`
or `decoder`. The helper merges each block separately, so changing the input size
preserves the configured reader. Arrays such as `scanlineProcessors` replace the suite's list.

```ts
const fixtures: DecoderFixture[] = [
    {
        name: 'image-005.jpg',
        result: '3261594101',
        format: '2of5',
        settings: halfSample => halfSample ? {} : { inputStream: { size: 640 } },
    },
];
```

## Diagnosing a missed read

When a fixture fails, `runDecoderTest` in [helpers.ts](helpers.ts) includes
one of these messages in the assertion error if there is no `codeResult`:

- `No candidate boxes` means the locator returned no regions to scan. Check the
  input size and locator patch size first.
- `No decode from 2 candidate boxes` means Quagga found two regions but could
  not read a code from either one. The number varies by image. Check that the
  boxes cover the full barcode at the right angle before changing processors.
  With `locate: false`, Quagga supplies the scan area directly.

If a reader returned a different code or format, the assertion shows the
actual and expected values. Check the printed digits and any supplement.

Try changes on the affected image and rerun both environments. Node and the browser
can sample pixels differently when resizing. Prefer shared settings where possible.
For an example of a low-contrast fixture, see the Toyota label in
[`code_39_vin.spec.ts`](decoders/code_39_vin.spec.ts). The default midpoint sequence now
includes the +88 offset that helps Quagga read the faint bars in this image.

## Running Tests

```bash
# Run all integration tests in Node
npx ts-mocha -p test/tsconfig.json "test/integration/**/*.spec.ts"

# Run all tests (including integration tests)
npm run test:node

# Run browser tests (requires Cypress)
npm run test:browser-all
```
