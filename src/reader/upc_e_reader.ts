import {
    Barcode, BarcodeDirection, BarcodeInfo, BarcodePosition,
} from './barcode_reader';
import EANReader, { CODE_G_START } from './ean_reader';

function wideStopGuard(result: Barcode): boolean {
    const codes = result.decodedCodes;
    const stop = codes?.[codes.length - 1];
    // The stop guard spans six modules, less than any of the six seven-module digits.
    return !!stop && typeof stop !== 'string' && (stop.end - stop.start) * 6 > stop.start - result.startInfo.end;
}

function patternError(result: Barcode): number {
    return (result.decodedCodes ?? []).reduce((sum, part) => (
        sum + (typeof part === 'string' ? 0 : part.error ?? 0)
    ), result.startInfo.error ?? 0);
}

function convertToUPCA(result: number[]) {
    let upca = [result[0]];
    const lastDigit = result[result.length - 2];

    if (lastDigit <= 2) {
        upca = upca.concat(result.slice(1, 3))
            .concat([lastDigit, 0, 0, 0, 0])
            .concat(result.slice(3, 6));
    } else if (lastDigit === 3) {
        upca = upca.concat(result.slice(1, 4))
            .concat([0, 0, 0, 0, 0])
            .concat(result.slice(4, 6));
    } else if (lastDigit === 4) {
        upca = upca.concat(result.slice(1, 5))
            .concat([0, 0, 0, 0, 0, result[5]]);
    } else {
        upca = upca.concat(result.slice(1, 6))
            .concat([0, 0, 0, 0, lastDigit]);
    }

    upca.push(result[result.length - 1]);
    return upca;
}

class UPCEReader extends EANReader {
    CODE_FREQUENCY = [
        [56, 52, 50, 49, 44, 38, 35, 42, 41, 37],
        [7, 11, 13, 14, 19, 25, 28, 21, 22, 26]];
    STOP_PATTERN = [(1 / 6) * 7, (1 / 6) * 7, (1 / 6) * 7, (1 / 6) * 7, (1 / 6) * 7, (1 / 6) * 7];
    FORMAT = 'upc_e';

    protected readonly baseLength = 8;

    public decodePattern(pattern: number[]): Barcode | null {
        const first = super.decodePattern(pattern);
        if (!first || first.direction === BarcodeDirection.Reverse || !wideStopGuard(first)) {
            return first;
        }

        // Backwards, half the stop guard can pass as the start and both checksums can
        // be valid. Only switch to a better match of the same span, keeping ties as read.
        this._row.reverse();
        const other = this.decode();
        if (other && other.code !== first.code && other.start === pattern.length - first.end
            && other.end === pattern.length - first.start && !wideStopGuard(other)
            && patternError(other) < patternError(first)) {
            other.direction = BarcodeDirection.Reverse;
            other.start = first.end;
            other.end = first.start;
            return other;
        }
        this._row.reverse();
        return first;
    }

    protected _decodePayload(
        inCode: BarcodePosition,
        result: number[],
        decodedCodes: BarcodePosition[],
    ): BarcodeInfo | null {
        let outCode: BarcodeInfo | BarcodePosition | null = { ...inCode };
        let codeFrequency = 0x0;

        for (let i = 0; i < 6; i++) {
            outCode = this._decodeCode(outCode.end);
            if (!outCode) {
                return null;
            }
            if ((outCode as BarcodeInfo).code >= CODE_G_START) {
                (outCode as BarcodeInfo).code = (outCode as BarcodeInfo).code - CODE_G_START;
                codeFrequency |= (1 << (5 - i));
            }
            result.push((outCode as BarcodeInfo).code);
            decodedCodes.push(outCode);
        }
        if (!this._determineParity(codeFrequency, result)) {
            return null;
        }
        return outCode as BarcodeInfo;
    }

    protected _determineParity(codeFrequency: number, result: number[]) {
        for (let nrSystem = 0; nrSystem < this.CODE_FREQUENCY.length; nrSystem++) {
            for (let i = 0; i < this.CODE_FREQUENCY[nrSystem].length; i++) {
                if (codeFrequency === this.CODE_FREQUENCY[nrSystem][i]) {
                    result.unshift(nrSystem);
                    result.push(i);
                    return true;
                }
            }
        }
        return false;
    }

    protected _checksum(result: number[]): boolean {
        return super._checksum(convertToUPCA(result));
    }

    protected _findEnd(offset: number): BarcodePosition | null {
        return super._findEnd(offset, true);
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
}

export default UPCEReader;
