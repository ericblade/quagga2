/* eslint-disable class-methods-use-this */
import { Barcode } from './barcode_reader';
import Code39Reader from './code_39_reader';

// A VIN is 17 letters and digits, never I, O or Q. A barcode can put an "I" in front of it: the data
// identifier for a VIN in ANSI MH10.8.2, also read as "import". It is not part of the VIN.
const VIN_PATTERN = /^I?([A-HJ-NPR-Z0-9]{17})$/;

class Code39VINReader extends Code39Reader {
    FORMAT = 'code_39_vin';

    // TODO (this was todo in original repo, no text was there. sorry.)
    protected _checkChecksum(code: string): boolean {
        return !!code;
    }

    public decode(): Barcode | null {
        const result = super.decode();
        if (!result) {
            return null;
        }

        if (!result.code) {
            return null;
        }

        const match = VIN_PATTERN.exec(result.code.trim());

        if (!match) {
            if (typeof ENV !== 'undefined' && ENV.development) {
                console.log('Failed VIN pattern code:', result.code);
            }
            return null;
        }

        const code = match[1];

        if (!this._checkChecksum(code)) {
            return null;
        }

        result.code = code;
        return result;
    }
}

export default Code39VINReader;
