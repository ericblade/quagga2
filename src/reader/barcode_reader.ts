/* eslint-disable no-unused-vars */
/* eslint-disable class-methods-use-this */
import ArrayHelper from '../common/array_helper';
import type { AdjacentLineOptions, QuaggaJSResultObject } from '../../type-definitions/quagga';
import type ImageWrapper from '../common/image_wrapper';

// for some reason this throws a shadow error on itself?!
// eslint-disable-next-line no-shadow
export enum BarcodeDirection {
    Forward = 1,
    Reverse = -1,
}

export type BarcodeReaderType = string;
export type BarcodeFormat = string;

export interface BarcodeReaderConfig {
    adjacentLineChecks?: number,
    normalizeBarSpaceWidth?: boolean,
    supplements?: BarcodeReaderType[],
}

export interface BarcodeCorrection {
    bar: number,
    space: number,
}

export interface BarcodePosition {
    end: number,
    endCounter?: number,
    error?: number,
    start: number,
    startCounter?: number
}

export interface BarcodeInfo extends BarcodePosition {
    code: number,
    correction?: BarcodeCorrection,
}

export interface Barcode {
    code: string,
    codeset?: number,
    correction?: BarcodeCorrection,
    decodedCodes?: (string | BarcodeInfo | BarcodePosition)[],
    direction?: BarcodeDirection,
    end: number,
    endInfo?: BarcodePosition,
    format: BarcodeFormat,
    pattern?: string,
    start: number,
    startInfo: BarcodePosition,
    supplement?: Barcode,
}

export abstract class BarcodeReader {
    _row: number[] = [];

    config: BarcodeReaderConfig = {};

    supplements: BarcodeReader[] = [];

    /** Required when this reader is used as an EAN/UPC supplement. */
    readonly supplementLength?: number;

    SINGLE_CODE_ERROR = 0;

    FORMAT: BarcodeFormat = 'unknown';

    CONFIG_KEYS: BarcodeReaderConfig = {};
    // TODO: should add ALPHABETH_STRING, ALPHABET, CHARACTER_ENCODINGS to base class, if they
    // are useful in most readers.

    public abstract decode(row?: number[], start?: BarcodePosition | number): Barcode | null;

    static get Exception() {
        return {
            StartNotFoundException: 'Start-Info was not found!',
            CodeNotFoundException: 'Code could not be found!',
            PatternNotFoundException: 'Pattern could not be found!',
        };
    }

    // Reader-specific adjacent-line validation threshold (0 => disabled)
    static defaultAdjacentLineChecks = 0;

    static readonly adjacentLineOptions: AdjacentLineOptions = {};

    constructor(config: BarcodeReaderConfig, supplements?: BarcodeReader[]) {
        this._row = [];
        this.config = config || {};
        if (supplements) {
            this.supplements = supplements;
        }
    }

    protected _nextUnset(line: readonly number[], start = 0): number {
        for (let i = start; i < line.length; i++) {
            if (!line[i]) return i;
        }
        return line.length;
    }

    protected _matchPattern(
        counter: readonly number[],
        code: readonly number[],
        maxSingleError = this.SINGLE_CODE_ERROR || 1,
    ): number {
        let error = 0;
        let singleError = 0;
        let sum = 0;
        let modulo = 0;
        let barWidth = 0;
        let count = 0;
        let scaled = 0;

        for (let i = 0; i < counter.length; i++) {
            sum += counter[i];
            modulo += code[i];
        }
        // Normalized widths can sum to 8.999999999999998 for a 9-module pattern.
        // Allow for floating-point rounding before rejecting an undersized pattern.
        if (sum < modulo - 1e-9) {
            return Number.MAX_VALUE;
        }

        barWidth = sum / modulo;
        // eslint-disable-next-line no-param-reassign
        maxSingleError *= barWidth;
        for (let i = 0; i < counter.length; i++) {
            count = counter[i];
            scaled = code[i] * barWidth;
            singleError = Math.abs(count - scaled) / scaled;
            if (singleError > maxSingleError) {
                return Number.MAX_VALUE;
            }
            error += singleError;
        }
        return error / modulo;
    }

    protected _nextSet(line: readonly number[], offset = 0) {
        for (let i = offset; i < line.length; i++) {
            if (line[i]) return i;
        }
        return line.length;
    }

    protected _correctBars(counter: number[], correction: number, indices: number[]) {
        let { length } = indices;
        let tmp = 0;
        while (length--) {
            tmp = counter[indices[length]] * (1 - ((1 - correction) / 2));
            if (tmp > 1) {
                // eslint-disable-next-line no-param-reassign
                counter[indices[length]] = tmp;
            }
        }
    }

    public decodePattern(pattern: number[]) {
        // console.warn('* decodePattern', pattern);
        this._row = pattern;
        // console.warn('* decodePattern calling decode', typeof this, this.constructor, this.FORMAT,
        //     JSON.stringify(this));
        let result = this.decode();
        // console.warn('* first result=', result);
        if (result === null) {
            this._row.reverse();
            result = this.decode();
            // console.warn('* reversed result=', result);
            if (result) {
                result.direction = BarcodeDirection.Reverse;
                result.start = this._row.length - result.start;
                result.end = this._row.length - result.end;
            } else {
                // The next reader shares this pattern and expects the original scan direction.
                this._row.reverse();
            }
        } else {
            result.direction = BarcodeDirection.Forward;
        }
        if (result) {
            result.format = this.FORMAT;
        }
        // console.warn('* returning', result);
        return result;
    }

    protected _matchRange(start: number, end: number, value: number) {
        // eslint-disable-next-line no-param-reassign
        start = start < 0 ? 0 : start;
        let i;
        for (i = start; i < end; i++) {
            if (this._row[i] !== value) {
                return false;
            }
        }
        return true;
    }

    protected _fillCounters(
        offset: number = this._nextUnset(this._row),
        end: number = this._row.length,
        isWhite = true,
    ) {
        const counters: number[] = [];
        let counterPos = 0;
        counters[counterPos] = 0;
        for (let i = offset; i < end; i++) {
            if (this._row[i] ^ (isWhite ? 1 : 0)) {
                counters[counterPos]++;
            } else {
                counterPos++;
                counters[counterPos] = 1;
                // eslint-disable-next-line no-param-reassign
                isWhite = !isWhite;
            }
        }
        return counters;
    }

    // Fill the caller’s reusable counter buffer so each symbol needs no new allocation.
    protected _toCounters(start: number, counters: Uint16Array | number[]) {
        const numCounters = counters.length;
        const end = this._row.length;
        let isWhite = !this._row[start];
        let counterPos = 0;

        ArrayHelper.init(counters, 0);
        for (let i = start; i < end; i++) {
            if (this._row[i] ^ (isWhite ? 1 : 0)) {
                // eslint-disable-next-line no-param-reassign
                counters[counterPos]++;
            } else {
                counterPos++;
                if (counterPos === numCounters) {
                    break;
                } else {
                    // eslint-disable-next-line no-param-reassign
                    counters[counterPos] = 1;
                    isWhite = !isWhite;
                }
            }
        }
        return counters;
    }

    // override/implement this in your custom readers.
    protected decodeImage(
        imageWrapper: ImageWrapper,
    ): QuaggaJSResultObject | null | Promise<QuaggaJSResultObject | null> {
        // eslint-disable-next-line no-void
        void imageWrapper;
        return null;
    }
}

export default BarcodeReader;
