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
            // Keep the original normalization regression cases at 1375px.
            // At 800px Node still misreads image-002 as 2167361339 with halfSample off.
            const fixtures = normalizeBarSpaceWidth
                ? i2of5TestSet.map(sample => ({ ...sample, settings: () => ({ inputStream: { size: 1375 } }) }))
                : i2of5TestSet;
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
            }), fixtures);
        });
    }
});
