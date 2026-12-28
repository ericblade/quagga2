import { type DecoderFixture, runDecoderTestBothHalfSample, generateConfig } from '../helpers';

describe('Code 32 Decoder Tests', () => {
    const code32TestSet: DecoderFixture[] = [
        { name: 'image-1.jpg', result: 'A123456788', format: 'code_32_reader' },
        {
            name: 'image-2.jpg', result: 'A931028462', format: 'code_32_reader',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 1280 } },
        },
        {
            name: 'image-3.jpg', result: 'A931028462', format: 'code_32_reader',
            settings: halfSample => halfSample ? { inputStream: { size: 1280 } } : {},
        },
        {
            name: 'image-4.jpg', result: 'A935776043', format: 'code_32_reader',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 1280 } },
        },
        { name: 'image-5.jpg', result: 'A935776043', format: 'code_32_reader' },
        {
            name: 'image-6.jpg', result: 'A012745182', format: 'code_32_reader',
            settings: halfSample => halfSample ? { inputStream: { size: 1280 } } : {},
        },
        {
            name: 'image-7.jpg', result: 'A029651039', format: 'code_32_reader',
            settings: halfSample => halfSample ? {} : { inputStream: { size: 1600 } },
        },
        {
            name: 'image-8.jpg', result: 'A029651039', format: 'code_32_reader',
            settings: halfSample => ({
                inputStream: { size: halfSample ? 1280 : 1024 },
                locator: { patchSize: 'small' },
            }),
        },
        {
            name: 'image-9.jpg', result: 'A015896018', format: 'code_32_reader',
            settings: halfSample => halfSample ? { inputStream: { size: 1280 } } : {},
        },
        {
            name: 'image-10.jpg', result: 'A015896018', format: 'code_32_reader',
            settings: halfSample => halfSample ? { inputStream: { size: 1280 } } : {},
        },
    ];
    runDecoderTestBothHalfSample('code_32', (halfSample) => generateConfig({
        locator: {
            patchSize: 'large',
            halfSample,
        },
        numOfWorkers: 4,
        decoder: {
            readers: ['code_32_reader']
        }
    }), code32TestSet);
});
