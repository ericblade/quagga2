import type { Barcode, QuaggaJSResultObject } from '../../type-definitions/quagga';

type CodeResult = QuaggaJSResultObject['codeResult'];

// Abbreviated reader results, checked with strict null checks by test/tsconfig.json.
export const examples: CodeResult[] = [
    { code: 'image', format: 'test' },
    { code: 'CODE39', format: 'code_39', decodedCodes: ['C', 'O', 'D', 'E', '3', '9'] },
    {
        code: '7',
        format: 'pharmacode',
        pattern: 'NNN',
        decodedCodes: [{ code: 0, start: 0, end: 0, error: 0 }],
    },
    {
        code: 'FANAVF14617104',
        format: 'code_128',
        codeset: 100,
        startInfo: { start: 61, end: 86, code: 104, error: 0.0718 },
        decodedCodes: [
            { start: 61, end: 86, code: 104, correction: { bar: 0.5, space: 0.412 } },
            { start: 86, end: 110, code: 38, error: 0.0305 },
        ],
    },
    {
        code: '42191605',
        format: 'ean_8',
        decodedCodes: [{ start: 21, end: 31 }, { code: 4, start: 31, end: 56, error: 0.08 }],
    },
];

export function checkResult(result: CodeResult, barcode: Barcode) {
    const shared: CodeResult = barcode;
    shared.supplement?.code.toUpperCase();
    // @ts-expect-error Whole-image readers can omit decodedCodes.
    result.decodedCodes.length;
    // @ts-expect-error Most readers do not report a Code 128 codeset.
    result.codeset.toFixed();
    // @ts-expect-error A reader need not return a stop pattern.
    result.endInfo.end.toFixed();

    for (const entry of result.decodedCodes ?? []) {
        // @ts-expect-error Characters and guards have no numeric code.
        entry.code.toFixed();
        if (typeof entry === 'string') {
            entry.toUpperCase();
        } else {
            entry.error?.toFixed(3);
            if ('code' in entry) {
                entry.code.toFixed();
                entry.correction?.bar.toFixed();
            }
        }
    }
}
