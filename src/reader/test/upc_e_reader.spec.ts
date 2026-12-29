import { expect } from 'chai';
import { describe, it } from 'mocha';
import { BarcodeDirection } from '../barcode_reader';
import UPCEReader from '../upc_e_reader';

// A scan of upc_e/image-001.jpg in #775. Both directions pass the checksum.
const captured = (
    '0000000000000000000000000000000000000000000011100111001110001100011111000000'
    + '0011100000111000000011100000000111110001111111111000111001111111100111000001'
    + '1100011111111000001110011100000000000000000000000000000000000000000000000000'
    + '00000'
).split('').map(Number);

// Independently encoded with ZXing-C++. The payload is between the three-module
// start guard and six-module stop guard, with ten modules of quiet space per side.
function scan(payload: string, stopWidth = 3): number[] {
    const sample = (bits: string, width: number) => bits.split('')
        .flatMap((bit) => new Array<number>(width).fill(Number(bit)));
    return [
        ...sample(`0000000000101${payload}`, 3),
        ...sample('010101', stopWidth),
        ...new Array<number>(30).fill(0),
    ];
}

describe('UPCEReader', () => {
    it('rejects a backwards reading even when its parity and checksum are valid', () => {
        const row = captured.slice();
        const result = new UPCEReader({}).decodePattern(row);
        expect(result).to.include({
            code: '04965802', direction: BarcodeDirection.Reverse, start: 178, end: 44,
        });
        expect(result?.startInfo).to.include({ start: 55, end: 63 });
        expect(row).to.deep.equal(captured.slice().reverse());
    });

    it('keeps the same code and scan line when the printed direction comes first', () => {
        const row = captured.slice().reverse();
        const result = new UPCEReader({}).decodePattern(row);
        expect(result).to.include({
            code: '04965802', direction: BarcodeDirection.Forward, start: 55, end: 189,
        });
        expect(row).to.deep.equal(captured.slice().reverse());
    });

    // Both number systems and all four ways of expanding the last payload digit.
    [
        ['04567802', '001110101110010101111011101100010010001101'],
        ['14567831', '010001101100010000101011101100010010100001'],
        ['04567840', '001110101110010000101011101101101110100011'],
        ['14567858', '010001101110010101111001000100010010110001'],
        ['11579612', '001100101100010010001001011101011110110011'],
    ].forEach(([code, payload]) => {
        it(`reads ${code} in both directions`, () => {
            const line = scan(payload);
            const reader = new UPCEReader({});
            expect(reader.decodePattern(line.slice())?.code).to.equal(code);
            expect(reader.decodePattern(line.slice().reverse())?.code).to.equal(code);
        });
    });

    it('keeps a valid forward scan with a stretched stop guard', () => {
        const row = scan('001110100101110101111011000100010010001101', 4);
        const original = row.slice();
        expect(new UPCEReader({}).decodePattern(row)).to.include({
            code: '04965802', direction: BarcodeDirection.Forward,
        });
        expect(row).to.deep.equal(original);
    });

    it('rejects a changed digit with the old check digit and restores the row', () => {
        const row = scan('010011100101110101111011000100010010001101');
        const original = row.slice();
        expect(new UPCEReader({}).decodePattern(row)).to.equal(null);
        expect(row).to.deep.equal(original);
    });
});
