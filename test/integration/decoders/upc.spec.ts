import { type DecoderFixture, runDecoderTestBothHalfSample, generateConfig } from '../helpers';

describe('UPC-A Decoder Tests', () => {
    const upcTestSet: DecoderFixture[] = [
        {
            name: 'image-001.jpg', result: '882428015268', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 0 } },
        },
        {
            name: 'image-002.jpg', result: '882428015268', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 0 } },
        },
        { 'name': 'image-003.jpg', 'result': '882428015084', format: 'upc_a' },
        { 'name': 'image-004.jpg', 'result': '882428015343', format: 'upc_a' },
        { 'name': 'image-005.jpg', 'result': '882428015343', format: 'upc_a' },
        {
            name: 'image-006.jpg', result: '882428015046', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 0 }, locator: { patchSize: 'small' } },
        },
        {
            name: 'image-007.jpg', result: '882428015084', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 0 } },
        },
        {
            name: 'image-008.jpg', result: '882428015046', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 0 } },
        },
        {
            name: 'image-009.jpg', result: '039047013551', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 0 } },
        },
        {
            name: 'image-010.jpg', result: '039047013551', format: 'upc_a',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 480 } },
        },
    ];
    runDecoderTestBothHalfSample('upc', (halfSample) => generateConfig({
        locator: {
            halfSample,
        },
        decoder: {
            readers: ['upc_reader']
        }
    }), upcTestSet);
});
