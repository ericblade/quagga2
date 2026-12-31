import Quagga, {
    QuaggaJSDetectedResult,
    QuaggaJSProcessedResult,
    QuaggaJSResultObject,
} from '../../type-definitions/quagga';

// The event, callback and promise all need to accept frames with no decode.
export function checkResults(codeResult: QuaggaJSResultObject['codeResult']) {
    const hit = { codeResult };
    const miss = { box: [[0, 0], [0, 1], [1, 1], [1, 0]] };
    const processed: QuaggaJSProcessedResult[] = [null, { barcodes: [], boxes: [] }, [miss]];
    const detected: QuaggaJSDetectedResult[] = [hit, [miss, hit]];
    processed.push(...detected);
    // @ts-expect-error A frame with no detection only reaches onProcessed.
    detected.push(null);
    // @ts-expect-error A single detection always has a codeResult.
    detected.push(miss);
    // @ts-expect-error Nonempty barcodes are published as an array.
    processed.push({ barcodes: [hit] });

    function read(result: QuaggaJSProcessedResult) {
        if (!result) return;
        if (!Array.isArray(result) && result.barcodes) {
            const count: 0 = result.barcodes.length;
            count.toFixed();
        }
        for (const item of Array.isArray(result) ? result : [result]) {
            item.codeResult?.code?.trim();
            item.box?.[0][0].toFixed();
        }
    }
    Quagga.onProcessed(read);
    Quagga.offProcessed(read);
    Quagga.onProcessed(result => {
        // @ts-expect-error A frame may be null, a miss or an array.
        result.codeResult.code;
    });

    function onHit(result: QuaggaJSDetectedResult) {
        if (Array.isArray(result)) {
            // @ts-expect-error The first box can be a miss.
            result[0].codeResult.code;
        } else {
            result.codeResult.code?.trim();
            result.box?.[0][0].toFixed();
            // @ts-expect-error Whole-image readers can omit the scan line.
            result.line[0].x;
        }
    }
    Quagga.onDetected(onHit);
    Quagga.offDetected(onHit);
    Quagga.onDetected(result => {
        // @ts-expect-error Multiple detections are an array.
        result.codeResult.code;
    });

    const config = { src: 'barcode.jpg', decoder: { multiple: true } };
    Quagga.decodeSingle(config, read).then(read);
    Quagga.decodeSingle(config, result => {
        // @ts-expect-error The callback receives a processed frame.
        result.codeResult.code;
    }).then(result => {
        // @ts-expect-error The promise resolves to the same frame.
        result.codeResult.code;
    });
}
