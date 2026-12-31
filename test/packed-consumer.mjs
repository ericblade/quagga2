import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import Quagga from '@ericblade/quagga2';

const require = createRequire(import.meta.url);
const [, , mode, src] = process.argv;
const config = { src, decoder: { readers: ['code_128_reader'] } };

assert.equal(typeof Quagga.decodeSingle, 'function');

// Code 128 B encoding of "AB", supplied as a binary scan line without loading an image.
const widths = '211214' + '111323' + '131123' + '411131' + '2331112';
const quietZone = Array(20).fill(0);
const pattern = [...widths].flatMap((width, i) => Array(Number(width) * 2).fill(1 - (i % 2)));
const reader = new Quagga.Readers.Code128Reader();
assert.equal(reader.decodePattern([...quietZone, ...pattern, ...quietZone]).code, 'AB');

if (mode !== 'include') {
    if (mode === 'omit') {
        assert.throws(() => require.resolve('ndarray-pixels'), { code: 'MODULE_NOT_FOUND' });
    } else {
        require.resolve('ndarray-pixels');
    }
    const missing = (err) => {
        assert.equal(err.code, Quagga.ErrorCode.MISSING_DEPENDENCY);
        assert.match(err.message, /npm install ndarray-pixels sharp/);
        assert.match(err.cause.message, mode === 'omit' ? /ndarray-pixels/ : /sharp native module unavailable/);
        return true;
    };
    await assert.rejects(Quagga.decodeSingle(config), missing);
    await assert.rejects(Quagga.decodeSingle(config), missing);
} else {
    const result = await Quagga.decodeSingle(config);
    assert.equal(result.codeResult.code, '0001285112001000040801');
    assert.equal(result.codeResult.format, 'code_128');
    await assert.rejects(Quagga.decodeSingle({ ...config, src: 'data:image/jpeg;base64,AAAA' }), {
        code: Quagga.ErrorCode.IMAGE_DECODE_FAILED,
    });
}
