import { expect } from 'chai';
import { describe, it } from 'mocha';
import { stub } from 'sinon';
import EAN2Reader from '../ean_2_reader';
import EAN5Reader from '../ean_5_reader';
import EAN8Reader from '../ean_8_reader';
import EANReader from '../ean_reader';
import UPCEReader from '../upc_e_reader';
import UPCReader from '../upc_reader';
import type { BarcodePosition } from '../barcode_reader';

const MODULE = 4;
const QUIET = 40;
const L_WIDTHS = [
    [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
    [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
];
const G_WIDTHS = L_WIDTHS.map((widths) => [...widths].reverse());

// Module widths of digits. `parity` tells for each digit if it uses the L or the G pattern.
function digitWidths(digits: string, parity: string): number[][] {
    return digits.split('').map((digit, i) => (parity[i] === 'G' ? G_WIDTHS : L_WIDTHS)[Number(digit)]);
}

// The 12 digits that have bars. For UPC-A the parity of the left half is always LLLLLL.
function mainWidths(digits: string, parity = 'LLLLLL'): number[] {
    return [
        1, 1, 1, ...digitWidths(digits.slice(0, 6), parity).flat(),
        1, 1, 1, 1, 1, ...digitWidths(digits.slice(6), 'LLLLLL').flat(), 1, 1, 1,
    ];
}

function supplementWidths(digits: string, parity: string, separators: Record<number, number[]> = {}): number[] {
    return [1, 1, 2, ...digitWidths(digits, parity).flatMap((widths, i) => {
        const separator = separators[i] ?? [1, 1];
        return i ? [...separator, ...widths] : widths;
    })];
}

// Scanline (1 = bar, 0 = space) with a quiet zone around each symbol.
function toRow(...symbols: number[][]): number[] {
    const widths = [QUIET, ...symbols.flatMap((symbol) => [...symbol.map((width) => width * MODULE), QUIET])];
    return widths.reduce<number[]>((row, width, i) => row.concat(new Array<number>(width).fill(i % 2)), []);
}

const upcE = [1, 1, 1, ...digitWidths('425261', 'GLGGLL').flat(), 1, 1, 1, 1, 1, 1];

describe('EAN-5 separator widths', () => {
    const main = mainWidths('036000291452');
    // At four pixels per module, the accepted range is 4 through 12 pixels.
    for (const position of [1, 4]) {
        for (const pixels of [3, 4, 12, 13]) {
            const accepted = pixels === 4 || pixels === 12;
            it(`${accepted ? 'accepts' : 'rejects'} a ${pixels}-pixel separator after digit ${position}`, () => {
                const space = Math.floor(pixels / 2);
                const supplement = supplementWidths('52495', 'GLGLL', {
                    [position]: [space / MODULE, (pixels - space) / MODULE],
                });
                const reader = new UPCReader({}, [new EAN5Reader()]);
                const result = reader.decodePattern(toRow(main, supplement));
                if (accepted) {
                    expect(result?.supplement?.code).to.equal('52495');
                } else {
                    expect(result).to.equal(null);
                }
            });
        }
    }
});

describe('EAN and UPC base lengths', () => {
    const cases = [
        { Reader: EANReader, symbol: mainWidths('036000291452'), length: 13 },
        {
            Reader: EAN8Reader,
            symbol: [1, 1, 1, ...digitWidths('8245', 'LLLL').flat(), 1, 1, 1, 1, 1,
                ...digitWidths('8072', 'LLLL').flat(), 1, 1, 1],
            length: 8,
        },
        { Reader: UPCEReader, symbol: upcE, length: 8 },
    ];

    cases.forEach(({ Reader, symbol, length }) => {
        class PayloadReader extends Reader {
            digitCount = length;

            protected _decodePayload(start: BarcodePosition, digits: number[], parts: BarcodePosition[]) {
                const end = super._decodePayload(start, digits, parts);
                // Zeros pass the real checksum at any length, isolating the base-length check.
                digits.splice(0, digits.length, ...new Array<number>(this.digitCount).fill(0));
                return end;
            }
        }

        it(`rejects short and long ${new Reader().FORMAT} payloads even when the checksum passes`, () => {
            const reader = new PayloadReader();
            expect(reader.decodePattern(toRow(symbol))?.code).to.equal('0'.repeat(length));
            reader.digitCount = length - 1;
            expect(reader.decodePattern(toRow(symbol))).to.equal(null);
            reader.digitCount = length + 1;
            expect(reader.decodePattern(toRow(symbol))).to.equal(null);
        });
    });
});

describe('EAN and UPC supplement validation', () => {
    const ean5 = supplementWidths('52495', 'GLGLL');
    const cases = [
        { Reader: EANReader, symbol: mainWidths('036000291452'), base: '0036000291452' },
        { Reader: UPCReader, symbol: mainWidths('036000291452'), base: '036000291452' },
        { Reader: UPCEReader, symbol: upcE, base: '04252614' },
    ];

    cases.forEach(({ Reader, symbol, base }) => {
        it(`rejects a truncated EAN-5 result on ${base}`, () => {
            const supplement = new EAN5Reader();
            const reader = new Reader({}, [supplement]);
            expect(reader.decodePattern(toRow(symbol, ean5))?.code).to.equal(`${base}52495`);
            const decode = supplement.decode.bind(supplement);
            stub(supplement, 'decode').callsFake((row, start) => {
                const result = decode(row, start);
                return result && { ...result, code: '52' };
            });
            expect(reader.decodePattern(toRow(symbol, ean5))).to.equal(null);
        });
    });
});

describe('UPC-A Reader', () => {
    const upcA = mainWidths('036000291452');
    const ean2 = supplementWidths('05', 'LG');
    const ean5 = supplementWidths('52495', 'GLGLL');
    const withSupplements = () => new UPCReader({}, [new EAN5Reader(), new EAN2Reader()]);

    it('skips a reader that declares no supplement length', () => {
        const mainReader = new EANReader();
        const decode = stub(mainReader, 'decode');
        const reader = new UPCReader({}, [mainReader, new EAN2Reader()]);
        expect(reader.decodePattern(toRow(upcA, ean2))?.code).to.equal('03600029145205');
        expect(decode.called).to.equal(false);
    });

    it('rejects a wrong-length supplement even when another configured reader allows that length', () => {
        const short = new EAN2Reader();
        const decode = short.decode.bind(short);
        stub(short, 'decode').callsFake((row, start) => {
            const result = decode(row, start);
            return result && { ...result, code: '12345' };
        });
        const reader = new UPCReader({}, [new EAN5Reader(), short]);
        expect(reader.decodePattern(toRow(upcA, ean2))).to.equal(null);
        const fallback = new UPCReader({}, [short, new EAN2Reader()]);
        expect(fallback.decodePattern(toRow(upcA, ean2))?.code).to.equal('03600029145205');
    });

    it('requires 13 digits before the add-on even when the combined length looks valid', () => {
        const result = new EANReader({}, [new EAN5Reader()]).decodePattern(toRow(upcA, ean5))!;
        const decode = stub(EANReader.prototype, 'decode').returns({ ...result, code: `0${result.code.slice(4)}` });
        try {
            expect(withSupplements().decode()).to.equal(null);
        } finally {
            decode.restore();
        }
    });

    it('decodes a code', () => {
        const result = new UPCReader().decodePattern(toRow(upcA));
        expect(result).to.include({ code: '036000291452', format: 'upc_a' });
    });

    it('decodes a code with a 2-digit supplement', () => {
        const result = withSupplements().decodePattern(toRow(upcA, ean2));
        expect(result).to.include({ code: '03600029145205', format: 'upc_a' });
        expect(result?.supplement).to.include({ code: '05', format: 'ean_2' });
    });

    it('decodes a code with a 5-digit supplement', () => {
        const result = withSupplements().decodePattern(toRow(upcA, ean5));
        expect(result).to.include({ code: '03600029145252495', format: 'upc_a' });
        expect(result?.supplement).to.include({ code: '52495', format: 'ean_5' });
    });

    it('does not decode an EAN-13 code with a supplement', () => {
        // 9771234567898
        const ean13 = mainWidths('771234567898', 'LGGLGL');
        expect(withSupplements().decodePattern(toRow(ean13, ean2))).to.equal(null);
    });
});
