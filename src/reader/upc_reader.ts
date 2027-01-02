import { Barcode } from './barcode_reader';
import EANReader from './ean_reader';

class UPCReader extends EANReader {
    FORMAT = 'upc_a';

    decode(): Barcode | null {
        const result = EANReader.prototype.decode.call(this);

        // With supplements configured, the code also holds the 2 or 5 supplement digits.
        if (result?.code.startsWith('0')) {
            result.code = result.code.substring(1);
            return result;
        }
        return null;
    }
}

export default UPCReader;
