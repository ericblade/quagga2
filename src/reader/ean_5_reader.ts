import { Barcode, BarcodeInfo } from './barcode_reader';
import EANReader, { CODE_G_START, validSupplementSeparator } from './ean_reader';

const CHECK_DIGIT_ENCODINGS = [24, 20, 18, 17, 12, 6, 3, 10, 9, 5];

function determineCheckDigit(codeFrequency: number) {
    for (let i = 0; i < 10; i++) {
        if (codeFrequency === CHECK_DIGIT_ENCODINGS[i]) {
            return i;
        }
    }
    return null;
}

function extensionChecksum(result: number[]) {
    const { length } = result;
    let sum = 0;

    for (let i = length - 2; i >= 0; i -= 2) {
        sum += result[i];
    }
    sum *= 3;
    for (let i = length - 1; i >= 0; i -= 2) {
        sum += result[i];
    }
    sum *= 3;
    return sum % 10;
}

class EAN5Reader extends EANReader {
    FORMAT = 'ean_5';

    readonly supplementLength = 5;

    public decode(row?: number[], start?: number): Barcode | null {
        if (start === undefined) {
            return null;
        }

        if (row) {
            this._row = row;
        }

        let codeFrequency = 0;
        let offset = start;
        const end = this._row.length;
        let code: BarcodeInfo | null = null;
        const result = [];
        const decodedCodes = [];

        const lastDigit = this.supplementLength - 1;
        for (let i = 0; i <= lastDigit && offset < end; i++) {
            code = this._decodeCode(offset);
            if (!code) {
                return null;
            }
            decodedCodes.push(code);
            result.push(code.code % 10);
            if (code.code >= CODE_G_START) {
                codeFrequency |= 1 << (lastDigit - i);
            }
            if (i !== lastDigit) {
                offset = this._nextSet(this._row, code.end);
                offset = this._nextUnset(this._row, offset);
                if (!validSupplementSeparator(code, offset)) {
                    return null;
                }
            }
        }

        if (result.length !== this.supplementLength) {
            return null;
        }

        if (extensionChecksum(result) !== determineCheckDigit(codeFrequency)) {
            return null;
        }

        const startInfo = this._findStart();

        return {
            code: result.join(''),
            decodedCodes,
            end: (code!).end,
            format: this.FORMAT,
            startInfo: startInfo!,
            start: (startInfo!).start,
        };
    }
}

export default EAN5Reader;
