import { Barcode } from './barcode_reader';
import EANReader from './ean_reader';

class UPCReader extends EANReader {
    FORMAT = 'upc_a';

    decode(): Barcode | null {
        const result = EANReader.prototype.decode.call(this);

        if (result && result.code && result.code.length === 13 && result.code.startsWith('0')) {
            result.code = result.code.substring(1);
            return result;
        }
        return null;
    }
}

export default UPCReader;
