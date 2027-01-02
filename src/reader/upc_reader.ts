import { Barcode } from './barcode_reader';
import EANReader from './ean_reader';

class UPCReader extends EANReader {
    FORMAT = 'upc_a';

    decode(): Barcode | null {
        const result = EANReader.prototype.decode.call(this);

        // UPC-A uses an EAN-13 base with a leading zero, followed by any validated add-on.
        const supplementLength = result?.supplement?.code.length ?? 0;
        if (!result?.code.startsWith('0') || result.code.length !== this.baseLength + supplementLength) {
            return null;
        }
        result.code = result.code.substring(1);
        return result;
    }
}

export default UPCReader;
