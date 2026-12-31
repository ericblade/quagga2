import { type DecoderFixture, runDecoderTestBothHalfSample, generateConfig } from '../helpers';

describe('Interleaved 2 of 5 Decoder Tests', () => {
    const i2of5TestSet: DecoderFixture[] = [
        {
            name: 'image-001.jpg', result: '2167361334', format: 'i2of5',
            settings: halfSample => halfSample ? { inputStream: { size: 0 } } : {},
        },
        {
            name: 'image-002.jpg', result: '2167361334', format: 'i2of5',
            settings: halfSample => halfSample ? { inputStream: { size: 0 } } : {},
        },
        { 'name': 'image-003.jpg', 'result': '2167361334', format: 'i2of5' },
        {
            name: 'image-004.jpg', result: '2167361334', format: 'i2of5',
            settings: halfSample => halfSample ? { inputStream: { size: 0 } } : {},
        },
        {
            name: 'image-005.jpg', result: '2167361334', format: 'i2of5',
            settings: halfSample => halfSample ? { inputStream: { size: 0 } } : {},
        },
    ];
    for (const normalizeBarSpaceWidth of [false, true]) {
        describe(`normalizeBarSpaceWidth: ${normalizeBarSpaceWidth}`, () => {
            runDecoderTestBothHalfSample('i2of5', (halfSample) => generateConfig({
                inputStream: { singleChannel: false },
                locator: {
                    patchSize: 'small',
                    halfSample,
                },
                decoder: {
                    readers: [{
                        format: 'i2of5_reader',
                        config: { normalizeBarSpaceWidth },
                    }],
                },
            }), i2of5TestSet);
        });
    }
});
