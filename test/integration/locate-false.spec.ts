// Decodes real barcode images with locate: false, where the whole frame is the one bounding box.
import { expect } from 'chai';
import Quagga from '../../src/quagga';
import { generateConfig } from './helpers';

const cases = [
    { name: 'image-003.jpg', fixture: 'ean', reader: 'ean_reader', result: '4006209700068', format: 'ean_13', size: 640 },
    { name: 'image-008.jpg', fixture: 'ean', reader: 'ean_reader', result: '9000275609022', format: 'ean_13', size: 640 },
    { name: 'image-005.jpg', fixture: 'code_128', reader: 'code_128_reader', result: '419055603900009001012999', format: 'code_128', size: 1280 },
];

describe('Decoding a full image with locate: false', () => {
    cases.forEach((sample) => {
        it(`reads ${sample.result} from ${sample.fixture}/${sample.name}`, async function() {
            this.timeout(20000); // image decoding is slow on low power machines
            const result = await Quagga.decodeSingle({
                ...generateConfig({
                    locate: false,
                    inputStream: { size: sample.size },
                    decoder: { readers: [sample.reader] },
                }),
                src: `${typeof window !== 'undefined' ? '/' : ''}test/fixtures/${sample.fixture}/${sample.name}`,
            });

            expect(result.codeResult.code).to.equal(sample.result);
            expect(result.codeResult.format).to.equal(sample.format);
            expect(result.boxes).to.have.lengthOf(1);
            expect(result.boxes[0]).to.have.lengthOf(4);
            expect(result.boxes[0].map((corner) => corner.length)).to.deep.equal([2, 2, 2, 2]);
        });
    });
});
