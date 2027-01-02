import { Barcode, BarcodeInfo } from './barcode_reader';
import EANReader, { CODE_G_START, validSupplementSeparator } from './ean_reader';

class EAN2Reader extends EANReader {
    FORMAT = 'ean_2';

    readonly supplementLength = 2;

    public decode(row?: number[], start?: number): Barcode | null {
        if (row) {
            this._row = row;
        }

        let codeFrequency = 0;
        let offset = start;
        const end = this._row.length;
        const result = [];
        const decodedCodes = [];
        let code: BarcodeInfo | null = null;

        if (offset === undefined) {
            return null;
        }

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

        if (result.length !== this.supplementLength || (parseInt(result.join(''), 10) % 4) !== codeFrequency) {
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

export default EAN2Reader;
