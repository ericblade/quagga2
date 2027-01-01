// TODO: i2of5_reader and 2of5_reader share very similar code, make use of that

import merge from 'lodash/merge';
import verifyCounterLength from './2of5_utils';
import BarcodeReader, {
    BarcodeReaderConfig,
    BarcodeInfo,
    BarcodePosition,
    Barcode,
} from './barcode_reader';

const N = 1;
const W = 3;

class I2of5Reader extends BarcodeReader {
    // Circular reads allow short payloads and small quiet zones. By default
    // require the same value on two additional spokes.
    static defaultCircularLineChecks = 2;

    SINGLE_CODE_ERROR = 0.78;
    AVG_CODE_ERROR = 0.38;

    START_PATTERN = [N, N, N, N];
    STOP_PATTERN = [N, N, W];
    CODE_PATTERN = [
        [N, N, W, W, N],
        [W, N, N, N, W],
        [N, W, N, N, W],
        [W, W, N, N, N],
        [N, N, W, N, W],
        [W, N, W, N, N],
        [N, W, W, N, N],
        [N, N, N, W, W],
        [W, N, N, W, N],
        [N, W, N, W, N],
    ];
    MAX_CORRECTION_FACTOR = 5;
    FORMAT = 'i2of5';

    constructor(opts: BarcodeReaderConfig) {
        super(merge({ normalizeBarSpaceWidth: false }, opts));
        if (opts.normalizeBarSpaceWidth) {
            this.SINGLE_CODE_ERROR = 0.38;
            this.AVG_CODE_ERROR = 0.09;
        }
        this.config = opts;
    }

    // Only start and stop patterns alternate between bars and spaces.
    private _matchGuardPattern(counter: readonly number[], code: readonly number[]): number {
        if (this.config.normalizeBarSpaceWidth) {
            const counterSum = [0, 0];
            const codeSum = [0, 0];
            const correction = [0, 0];
            const correctionRatio = this.MAX_CORRECTION_FACTOR;
            const correctionRatioInverse = 1 / correctionRatio;

            for (let i = 0; i < counter.length; i++) {
                counterSum[i % 2] += counter[i];
                codeSum[i % 2] += code[i];
            }
            correction[0] = codeSum[0] / counterSum[0];
            correction[1] = codeSum[1] / counterSum[1];

            correction[0] = Math.max(Math.min(correction[0], correctionRatio), correctionRatioInverse);
            correction[1] = Math.max(Math.min(correction[1], correctionRatio), correctionRatioInverse);
            return this._matchPattern(counter.map((value, i) => value * correction[i % 2]), code);
        }
        return this._matchPattern(counter, code);
    }

    protected _findPattern(
        pattern: readonly number[],
        offset?: number,
        startsWhite = false,
        tryHarder = false,
    ): BarcodePosition | null {
        const counter = new Array<number>(pattern.length).fill(0);
        let counterPos = 0;
        const bestMatch: BarcodePosition = {
            error: Number.MAX_VALUE,
            start: 0,
            end: 0,
        };

        const epsilon = this.AVG_CODE_ERROR;

        // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- Zero also means find the first bar.
        const scanStart = offset || this._nextSet(this._row);
        let isWhite = startsWhite;

        for (let i = scanStart; i < this._row.length; i++) {
            if (this._row[i] ^ (isWhite ? 1 : 0)) {
                counter[counterPos]++;
            } else {
                if (counterPos === counter.length - 1) {
                    const sum = counter.reduce((prev, next) => prev + next, 0);
                    const error = this._matchGuardPattern(counter, pattern);
                    if (error < epsilon) {
                        bestMatch.error = error;
                        bestMatch.start = i - sum;
                        bestMatch.end = i;
                        return bestMatch;
                    }
                    if (tryHarder) {
                        for (let j = 0; j < counter.length - 2; j++) {
                            counter[j] = counter[j + 2];
                        }
                        counter[counter.length - 2] = 0;
                        counter[counter.length - 1] = 0;
                        counterPos--;
                    } else {
                        return null;
                    }
                } else {
                    counterPos++;
                }
                counter[counterPos] = 1;
                isWhite = !isWhite;
            }
        }
        return null;
    }

    protected _findStart(): BarcodePosition | null {
        let leadingWhitespaceStart = 0;
        let offset = this._nextSet(this._row);
        let startInfo: BarcodePosition | null = null;
        let narrowBarWidth = 1;

        while (!startInfo) {
            startInfo = this._findPattern(this.START_PATTERN, offset, false, true);
            if (!startInfo) {
                return null;
            }
            narrowBarWidth = Math.floor((startInfo.end - startInfo.start) / 4);
            leadingWhitespaceStart = startInfo.start - narrowBarWidth * 10;
            if (leadingWhitespaceStart >= 0) {
                if (this._matchRange(leadingWhitespaceStart, startInfo.start, 0)) {
                    return startInfo;
                }
            }
            offset = startInfo.end;
            startInfo = null;
        }
        return null;
    }

    protected _verifyTrailingWhitespace(endInfo: BarcodePosition): BarcodePosition | null {
        const trailingWhitespaceEnd = endInfo.end + ((endInfo.end - endInfo.start) / 2);
        if (trailingWhitespaceEnd < this._row.length) {
            if (this._matchRange(endInfo.end, trailingWhitespaceEnd, 0)) {
                return endInfo;
            }
        }
        return null;
    }

    protected _findEnd(): BarcodePosition | null {
        this._row.reverse();
        const endInfo = this._findPattern(this.STOP_PATTERN);
        this._row.reverse();

        if (endInfo === null) {
            return null;
        }

        // reverse numbers
        const tmp = endInfo.start;
        endInfo.start = this._row.length - endInfo.end;
        endInfo.end = this._row.length - tmp;

        return endInfo !== null ? this._verifyTrailingWhitespace(endInfo) : null;
    }

    protected _decodePair(counterPair: number[][]): BarcodeInfo[] | null {
        const codes: BarcodeInfo[] = [];

        for (let i = 0; i < counterPair.length; i++) {
            const code = this._decodeCode(counterPair[i]);
            if (!code) {
                return null;
            }
            codes.push(code);
        }
        return codes;
    }

    protected _decodeCode(counter: number[]): BarcodeInfo | null {
        const epsilon = this.AVG_CODE_ERROR;

        const bestMatch: BarcodeInfo = {
            error: Number.MAX_VALUE,
            code: -1,
            start: 0,
            end: 0,
        };

        for (let code = 0; code < this.CODE_PATTERN.length; code++) {
            const error = this._matchPattern(counter, this.CODE_PATTERN[code]);
            if (error < bestMatch.error!) {
                bestMatch.code = code;
                bestMatch.error = error;
            }
        }
        if (bestMatch.error! < epsilon) {
            return bestMatch;
        }
        return null;
    }

    protected _decodePayload(
        counters: readonly number[],
        result: string[],
        decodedCodes: (BarcodeInfo | BarcodePosition)[],
    ): BarcodeInfo[] | null {
        let pos = 0;
        // Circular scans decode one pair per call. Continue after the last pair or the start guard.
        let offset = decodedCodes[decodedCodes.length - 1]?.end ?? 0;
        const counterLength = counters.length;
        const counterPair = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
        let codes: BarcodeInfo[] | null = null;

        while (pos < counterLength) {
            const start = offset;
            // Each digit is all bars or all spaces. The matcher scales each group
            // independently, so keep the relative widths within each group intact.
            for (let i = 0; i < 5; i++) {
                counterPair[0][i] = counters[pos];
                counterPair[1][i] = counters[pos + 1];
                offset += counters[pos] + counters[pos + 1];
                pos += 2;
            }
            codes = this._decodePair(counterPair);
            if (!codes) {
                return null;
            }
            // The bars and spaces encode two digits over the same ten runs.
            for (let i = 0; i < codes.length; i++) {
                codes[i].start = start;
                codes[i].end = offset;
                result.push(`${codes[i].code}`);
                decodedCodes.push(codes[i]);
            }
        }
        return codes;
    }

    // A spoke can start in artwork and end inside a dark hub. Match the
    // guards directly so no synthetic quiet-zone pixels enter the result.
    public decodeCircularPattern(pattern: number[]): Barcode | null {
        this._row = pattern;
        const first = this._nextSet(pattern);
        const widths = this._fillCounters(first, pattern.length, false);
        const positions = [first];
        for (const width of widths) positions.push(positions[positions.length - 1] + width);

        let match: Barcode | null = null;
        // I2of5 encodes pairs. Try a four-element start guard, one or more
        // ten-element pairs and a three-element stop guard, reading inward only.
        for (let i = 0; i + 17 <= widths.length; i += 2) {
            const start = positions[i];
            const dataStart = positions[i + 4];
            // Require a visible gap to neighboring artwork when present. Estimate
            // narrow width from the four narrow elements in the start guard.
            const gap = 1.5 * ((dataStart - start) / 4);
            if (i && widths[i - 1] < gap) continue;
            const error = this._matchGuardPattern(widths.slice(i, i + 4), this.START_PATTERN);
            if (error >= this.AVG_CODE_ERROR) continue;
            const startInfo = { start, end: dataStart, error };
            const digits: string[] = [];
            const decodedCodes: BarcodePosition[] = [startInfo];
            for (let stop = i + 14; stop + 3 <= widths.length; stop += 10) {
                // An invalid pair rules out every longer candidate with this start.
                if (!this._decodePayload(widths.slice(stop - 10, stop), digits, decodedCodes)) break;
                if (stop + 3 < widths.length - 1 && widths[stop + 3] < gap) continue;
                const stopError = this._matchGuardPattern(widths.slice(stop, stop + 3).reverse(), this.STOP_PATTERN);
                if (stopError >= this.AVG_CODE_ERROR) continue;
                if (match) return null; // Ambiguous boundaries on this spoke.
                const end = positions[stop + 3];
                const endInfo = { start: positions[stop], end, error: stopError };
                match = {
                    code: digits.join(''),
                    start,
                    end,
                    startInfo,
                    decodedCodes: [...decodedCodes, endInfo],
                    format: this.FORMAT,
                };
            }
        }
        return match;
    }

    public decode(): Barcode | null {
        const result = new Array<string>();
        const decodedCodes = new Array<BarcodePosition>();

        const startInfo = this._findStart();
        if (!startInfo) {
            return null;
        }
        decodedCodes.push(startInfo);

        const endInfo = this._findEnd();
        if (!endInfo) {
            return null;
        }

        const counters = this._fillCounters(startInfo.end, endInfo.start, false);
        if (!verifyCounterLength(counters)) {
            return null;
        }
        const code = this._decodePayload(counters, result, decodedCodes);
        if (!code) {
            return null;
        }
        if (result.length % 2 !== 0
                || result.length < 6) {
            return null;
        }

        decodedCodes.push(endInfo);
        return {
            code: result.join(''),
            start: startInfo.start,
            end: endInfo.end,
            startInfo,
            decodedCodes,
            format: this.FORMAT,
        };
    }
}

export default I2of5Reader;
