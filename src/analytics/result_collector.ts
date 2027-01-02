import ImageDebug from '../common/image_debug';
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
        let canvas: HTMLCanvasElement | undefined;
        let ctx: CanvasRenderingContext2D | undefined;
        const results: QuaggaJSCollectedResult[] = [];
        let capacity = config.capacity ?? 20;
        const capture = config.capture === true;

        function ensureCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
            if (!canvas || !ctx) {
                canvas = document.createElement('canvas');
                ctx = canvas.getContext('2d', { willReadFrequently: !!config.willReadFrequently })!;
            }
            return { canvas, ctx };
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
                        const target = ensureCanvas();
                        target.canvas.width = imageSize.x;
                        target.canvas.height = imageSize.y;
                        ImageDebug.drawImage(data, imageSize, target.ctx);
                        result.frame = target.canvas.toDataURL();
                    }
                    capacity--;
                    results.push(result);
                }
            },
            getResults(): QuaggaJSCollectedResult[] {
                return results;
            },
        };
    },
};
