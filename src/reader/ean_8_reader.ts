import { BarcodePosition, BarcodeInfo } from './barcode_reader';
import EANReader, { CODE_G_START, MIDDLE_PATTERN } from './ean_reader';

class EAN8Reader extends EANReader {
    FORMAT = 'ean_8';

    protected readonly baseLength = 8;

    // GS1 defines add-ons for EAN-13, UPC-A and UPC-E only.
    protected readonly supportsSupplements = false;

    protected _decodePayload(
        inCode: BarcodePosition,
        result: number[],
        decodedCodes: BarcodePosition[],
    ): BarcodeInfo | null {
        let code: BarcodeInfo | BarcodePosition | null = inCode;

        // The first half has L patterns only. When the symbol is read backwards it has G patterns
        // there, and each of them would be taken for the closest L digit.
        let gCount = 0;

        for (let i = 0; i < 4; i++) {
            const start: number = code.end;
            code = this._decodeCode(start);
            if (code && (code as BarcodeInfo).code >= CODE_G_START) {
                gCount++;
                code = this._decodeCode(start, CODE_G_START);
            }
            if (!code) {
                return null;
            }
            result.push((code as BarcodeInfo).code);
            decodedCodes.push(code);
        }

        // One or two G matches can come from a blurry line, more mean the wrong direction.
        if (gCount > 2) {
            return null;
        }

        code = this._findPattern(MIDDLE_PATTERN, code.end, true, false);
        if (code === null) {
            return null;
        }
        decodedCodes.push(code);

        for (let i = 0; i < 4; i++) {
            code = this._decodeCode(code.end, CODE_G_START);
            if (!code) {
                return null;
            }
            decodedCodes.push(code);
            result.push((code as BarcodeInfo).code);
        }

        return code as BarcodeInfo;
    }
}

export default EAN8Reader;
