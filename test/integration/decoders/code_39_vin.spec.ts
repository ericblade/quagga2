import Quagga from '../../../src/quagga';
import { type DecoderFixture, runDecoderTestBothHalfSample, generateConfig } from '../helpers';

describe('Code 39 VIN Decoder Tests', () => {
    const code39VinTestSet: DecoderFixture[] = [
        { name: 'image-001.jpg', result: '2HGFG1B86BH501831', format: 'code_39_vin' },
        // midpoint(88) raises the brightness cutoff by 88 on the 0 to 255 scale.
        // This counts lighter gray pixels in the Toyota label's faint bars as dark.
        {
            name: 'image-002.jpg', result: 'JTDKB20U887718156', format: 'code_39_vin',
            settings: () => ({ decoder: { scanlineProcessors: [Quagga.ScanlineProcessors.midpoint(88)] } }),
        },
        {
            name: 'image-003.jpg', result: 'JM1BK32G071773697', format: 'code_39_vin',
            settings: () => ({ inputStream: { size: 2200 } }),
        },
        {
            name: 'image-004.jpg', result: 'WDBTK75G94T028954', format: 'code_39_vin',
            settings: () => ({ inputStream: { size: 0 } }),
        },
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
});
