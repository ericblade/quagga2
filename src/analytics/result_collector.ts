import ImageDebug from '../common/image_debug';
import { createError, ErrorCode } from '../quagga/Exception';
import type {
    QuaggaJSCodeResult,
    QuaggaJSCollectedResult,
    QuaggaJSResultCollector,
    QuaggaJSResultCollectorFilterFunction,
    XYSize,
    QuaggaImageData,
} from '../../type-definitions/quagga.d';

function contains(codeResult: QuaggaJSCodeResult, list?: QuaggaJSCodeResult[]): boolean {
    return list?.some((item) => {
        const keys = Object.keys(item) as (keyof QuaggaJSCodeResult)[];
        return keys.every((key) => item[key] === codeResult[key]);
    }) ?? false;
}

function passesFilter(
    codeResult: QuaggaJSCodeResult,
    filter: QuaggaJSResultCollectorFilterFunction | undefined,
): boolean {
    return typeof filter === 'function' ? filter(codeResult) : true;
}

interface ResultCollector {
    addResult: (data: QuaggaImageData, imageSize: XYSize, codeResult: QuaggaJSCodeResult) => void;
    getResults: () => QuaggaJSCollectedResult[];
}

export default {
    create(config: QuaggaJSResultCollector): ResultCollector {
        const results: QuaggaJSCollectedResult[] = [];
        let capacity = config.capacity ?? 20;
        const capture = config.capture === true;
        const willReadFrequently = !!config.willReadFrequently;
        let ctx: CanvasRenderingContext2D | null = null;

        if (capture && typeof document === 'undefined') {
            throw createError(ErrorCode.CANVAS_UNAVAILABLE, 'ResultCollector frame capture requires a browser canvas');
        }

        function captureFrame(data: QuaggaImageData, imageSize: XYSize): string {
            if (!ctx) {
                ctx = document.createElement('canvas').getContext('2d', { willReadFrequently });
                if (!ctx) {
                    throw createError(ErrorCode.CANVAS_UNAVAILABLE, 'Unable to get canvas context for ResultCollector');
                }
            }
            ctx.canvas.width = imageSize.x;
            ctx.canvas.height = imageSize.y;
            ImageDebug.drawImage(data, imageSize, ctx);
            return ctx.canvas.toDataURL();
        }

        function matchesConstraints(codeResult: QuaggaJSCodeResult): boolean {
            return !!capacity
                && codeResult
                && !contains(codeResult, config.blacklist)
                && passesFilter(codeResult, config.filter);
        }

        return {
            addResult(data: QuaggaImageData, imageSize: XYSize, codeResult: QuaggaJSCodeResult): void {
                if (matchesConstraints(codeResult)) {
                    const result: QuaggaJSCollectedResult = { codeResult };
                    if (capture) {
                        result.frame = captureFrame(data, imageSize);
                    }
                    results.push(result);
                    capacity--;
                }
            },
            getResults(): QuaggaJSCollectedResult[] {
                return results;
            },
        };
    },
};
