import { type DecoderFixture, runDecoderTestBothHalfSample, runDecoderTest, runNoCodeTest, generateConfig } from '../helpers';

const verticalVIN = { name: 'image-012.jpg', result: 'JHLRD77874C026456', format: 'code_39_vin' };

describe('Code 39 VIN Decoder Tests', () => {
    const code39VinTestSet: DecoderFixture[] = [
        { name: 'image-001.jpg', result: '2HGFG1B86BH501831', format: 'code_39_vin' },
        { name: 'image-002.jpg', result: 'JTDKB20U887718156', format: 'code_39_vin' },
        {
            name: 'image-003.jpg', result: 'JM1BK32G071773697', format: 'code_39_vin',
            settings: () => ({ inputStream: { size: 2200 } }),
        },
        { name: 'image-004.jpg', result: 'WDBTK75G94T028954', format: 'code_39_vin' },
        { name: 'image-005.jpg', result: '3VW2K7AJ9EM381173', format: 'code_39_vin' },
        { name: 'image-006.jpg', result: 'JM1BL1H4XA1335663', format: 'code_39_vin' },
        // Otsu reads the Honda label at the default size with either halfSample setting.
        {
            name: 'image-007.jpg', result: 'JHMGE8H42AS021233', format: 'code_39_vin',
            settings: () => ({ decoder: { scanlineProcessors: ['otsu'] } }),
        },
        // Images 008, 009 and 010 are different photographs of the same VIN.
        {
            name: 'image-008.jpg', result: 'WMEEJ3BA4DK652562', format: 'code_39_vin',
            settings: () => ({ inputStream: { size: 2200 } }),
        },
        {
            name: 'image-009.jpg', result: 'WMEEJ3BA4DK652562', format: 'code_39_vin',
            settings: halfSample => ({ inputStream: { size: halfSample ? 1200 : 2200 } }),
        },
        {
            name: 'image-010.jpg', result: 'WMEEJ3BA4DK652562', format: 'code_39_vin',
            settings: () => ({ inputStream: { size: 2200 } }),
        },
        { name: 'image-011.jpg', result: '5FNRL38488B411196', format: 'code_39_vin' },
        verticalVIN,
    ];
    runDecoderTestBothHalfSample('code_39_vin', (halfSample) => generateConfig({
        inputStream: {
            sequence: false,
        },
        locator: {
            halfSample,
        },
        decoder: {
            readers: ['code_39_vin_reader'],
        },
    }), code39VinTestSet);

    describe('Issue #303: vertical VIN on the left edge of the original portrait photo', () => {
        const decoder = { readers: ['code_39_vin_reader' as const] };

        // The centered portrait crop excludes the bars. The landscape crop cuts off both ends
        // of the VIN when applied to the original photo without rotating or reframing it.
        const portrait = { top: '3%', right: '35%', bottom: '3%', left: '35%' };
        const landscape = { top: '30%', right: '3%', bottom: '30%', left: '3%' };
        Object.entries({ portrait, landscape }).forEach(([label, area]) => {
            runNoCodeTest(`code_39_vin (${label} crop)`, generateConfig({
                locate: false,
                inputStream: { area },
                decoder,
            }), [{ ...verticalVIN, result: null }], 'code_39_vin');
        });

        runDecoderTest('code_39_vin', generateConfig({
            locate: true,
            inputStream: { area: { top: '0%', right: '70%', bottom: '0%', left: '0%' } },
            decoder,
        }), [verticalVIN], 'left edge');
    });
});
