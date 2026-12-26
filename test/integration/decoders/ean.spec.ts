import { runDecoderTest, runDecoderTestBothHalfSample, generateConfig } from '../helpers';

describe('EAN Decoder Tests', () => {
    const eanTestSet = [
        { 'name': 'image-001.jpg', 'result': '3574660239843', format: 'ean_13' },
        { 'name': 'image-002.jpg', 'result': '8032754490297', format: 'ean_13' },
        { 'name': 'image-004.jpg', 'result': '9002233139084', format: 'ean_13' },
        { 'name': 'image-003.jpg', 'result': '4006209700068', format: 'ean_13' },
        { 'name': 'image-005.jpg', 'result': '8004030044005', format: 'ean_13' },
        { 'name': 'image-006.jpg', 'result': '4003626011159', format: 'ean_13' },
        { 'name': 'image-007.jpg', 'result': '2111220009686', format: 'ean_13' },
        { 'name': 'image-008.jpg', 'result': '9000275609022', format: 'ean_13' },
        { 'name': 'image-009.jpg', 'result': '9004593978587', format: 'ean_13' },
        { 'name': 'image-010.jpg', 'result': '9002244845578', format: 'ean_13' },
    ];
    runDecoderTestBothHalfSample('ean', (halfSample) => generateConfig({ locator: { halfSample } }), eanTestSet);

    describe('Small barcode on a tall puzzle box (#562)', () => {
        const sample = { name: 'issue-562.png', result: '4005555007753', format: 'ean_13' };
        const settings = [
            { size: 2600, patchSize: 'small', halfSample: false, thresholding: 'global' },
            { size: 2600, patchSize: 'x-small', halfSample: true, thresholding: 'patch' },
            { size: 3200, patchSize: 'x-small', halfSample: false, thresholding: 'global' },
        ] as const;

        settings.forEach(({ size, patchSize, halfSample, thresholding }) => {
            const config = generateConfig({
                locate: true,
                inputStream: { size },
                locator: { patchSize, halfSample, thresholding },
            });
            const label = `size: ${size}, patchSize: ${patchSize}, halfSample: ${halfSample}, thresholding: ${thresholding}`;
            runDecoderTest('ean', config, [sample], label);
        });

        // Both scan lines can produce checksum-valid misreads with adaptive thresholds.
        for (const [size, thresholding] of [[1800, 'global'], [1819, 'patch']] as const) {
            runDecoderTest('ean', generateConfig({
                locate: true,
                inputStream: { size },
                locator: { patchSize: 'x-small', halfSample: true, thresholding },
                decoder: { scanlineProcessors: ['midpoint'] },
            }), [sample], `midpoint at size ${size}`);
        }

        runDecoderTest('ean', generateConfig({
            locate: true,
            inputStream: { size: 1819 },
            locator: { patchSize: 'x-small', halfSample: true, thresholding: 'patch' },
            decoder: { scanlineProcessors: ['otsu'] },
        }), [sample], 'Otsu on the original scan line');

        runDecoderTest('ean', generateConfig({
            locate: true,
            inputStream: { size: 1800 },
            locator: { patchSize: 'x-small', halfSample: true, thresholding: 'global' },
            decoder: { scanlineProcessors: ['otsu', 'midpoint'] },
        }), [sample], 'midpoint after Otsu misses');
    });
});
