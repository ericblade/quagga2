import { expect } from 'chai';
import { describe, it } from 'mocha';
import Quagga from '../../../src/quagga';

describe('UPC supplements', () => {
    for (const format of ['upc_reader', 'ean_reader']) {
        it(`rejects the printed text above Batman's five-digit add-on with ${format} and EAN-2`, async function() {
            this.timeout(20000);
            const prefix = typeof window === 'undefined' ? '' : '/';
            const result = await Quagga.decodeSingle({
                src: `${prefix}test/fixtures/upc_extended/upc-a-06311.png`,
                locate: false,
                decoder: { readers: [{ format, config: { supplements: ['ean_2_reader'] } }] },
            });
            expect(result?.codeResult?.code).to.equal(undefined);
        });
    }

    const cases = [
        ['upc-a-26.png', 'upc_reader', 'upc_a', '070989106604', '26', 'ean_2'],
        ['upc-a-26.png', 'ean_reader', 'ean_13', '0070989106604', '26', 'ean_2'],
        ['upc-a-06311.png', 'upc_reader', 'upc_a', '761941341828', '06311', 'ean_5'],
        ['upc-a-06311.png', 'ean_reader', 'ean_13', '0761941341828', '06311', 'ean_5'],
        ['upc-a-52495.png', 'upc_reader', 'upc_a', '036000291452', '52495', 'ean_5'],
        ['upc-a-52495.png', 'ean_reader', 'ean_13', '0036000291452', '52495', 'ean_5'],
        ['upc-e-09.png', 'upc_e_reader', 'upc_e', '02725617', '09', 'ean_2'],
        ['upc-e-87654.png', 'upc_e_reader', 'upc_e', '04252614', '87654', 'ean_5'],
    ] as const;

    for (const [image, reader, format, main, supplement, supplementFormat] of cases) {
        it(`decodes ${image} with ${reader}`, async function() {
            this.timeout(20000);
            const prefix = typeof window === 'undefined' ? '' : '/';
            const result = await Quagga.decodeSingle({
                src: `${prefix}test/fixtures/upc_extended/${image}`,
                // Scan across both symbols, including the add-on beyond the main barcode.
                locate: false,
                decoder: {
                    readers: [{
                        format: reader,
                        config: { supplements: ['ean_5_reader', 'ean_2_reader'] },
                    }],
                },
            });
            expect(result?.codeResult).to.include({ code: main + supplement, format });
            expect(result?.codeResult?.supplement).to.include({ code: supplement, format: supplementFormat });
        });
    }
});
