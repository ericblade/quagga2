import { expect } from 'chai';
import ImageWrapper from '../../common/image_wrapper';
import BarcodeDecoder from '../barcode_decoder';
import clipScanline from '../clip_scanline';

describe('Scan-line image boundaries', () => {
    const size = { x: 64, y: 32, type: 'XYSize' as const };

    // Encode the row (or column) in each pixel so a wrapped read is visible
    // even if the underlying array index still exists.
    function sampleBox(box: number[][], slices: number, vertical = false) {
        const image = new ImageWrapper(size);
        for (let i = 0; i < image.data.length; i++) {
            image.data[i] = vertical ? i % size.x : Math.floor(i / size.x);
        }
        const rows: number[][] = [];
        const decoder = BarcodeDecoder.create({
            readers: ['ean_reader'],
            debug: {},
            scanlineExtensions: [0, 0.1, 0.35, 0.4, 1].map((extension) => ({ extension, slices })),
            scanlineProcessors: [({ line }: { line: number[] }) => {
                rows.push(line);
                return { line: line.map(() => 0) };
            }],
        }, image);
        decoder.decodeFromBoundingBox(box);
        return rows;
    }

    [1, 2, 3, 8, 16].forEach((slices) => {
        it(`keeps ${slices} full-frame slices in their own rows and columns`, () => {
            [false, true].forEach((vertical) => {
                const box = vertical ? [[0, 0], [64, 0], [64, 32], [0, 32]] : [[0, 0], [0, 32], [64, 32], [64, 0]];
                const rows = sampleBox(box, slices, vertical);
                expect(rows).to.have.length(5 * slices);
                expect(new Set(rows.map((line) => line[0])).size).to.equal(slices);
                rows.forEach((line) => {
                    expect(line).to.have.length(vertical ? size.y : size.x);
                    expect(line[0]).to.be.a('number');
                    expect(line.every((value) => value === line[0])).to.equal(true);
                });
            });
        });
    });

    it('clips a diagonal at both edges without changing its slope', () => {
        const line = clipScanline([{ x: -12, y: -4 }, { x: 84, y: 44 }], size);
        if (!line) throw new Error('Expected a clipped scan line');
        const [a, b] = line;
        expect(a).to.deep.equal({ x: 0, y: 2 });
        expect(b.y).to.be.lessThan(size.y);
        expect(b.y).to.be.closeTo(32, 1e-10);
        expect((b.y - a.y) / (b.x - a.x)).to.be.closeTo(0.5, 1e-10);
        const rows = sampleBox([[-4, -6], [-12, 10], [52, 42], [60, 26]], 8);
        expect(rows.length).to.be.greaterThan(0);
        expect(rows.every((row) => row.every(Number.isFinite))).to.equal(true);
    });

    it('skips entirely outside and zero-length slices', () => {
        expect(sampleBox([[0, 32], [0, 40], [64, 40], [64, 32]], 8)).to.have.length(0);
        expect(sampleBox([[5, 1], [5, 8], [5, 8], [5, 1]], 8)).to.have.length(0);
    });
});
