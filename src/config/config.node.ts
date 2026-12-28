import { QuaggaJSConfigObject } from '../../type-definitions/quagga.d';

const NodeConfig: QuaggaJSConfigObject = {
    inputStream: {
        type: 'ImageStream',
        sequence: false,
        size: 800,
        area: {
            top: '0%',
            right: '0%',
            left: '0%',
            bottom: '0%',
        },
        singleChannel: false, // true: only the red color-channel is read
    },
    locate: true,
    canvas: {
        createOverlay: true, // set to false to skip creating overlay canvas (drawingBuffer)
    },
    decoder: {
        readers: [
            'code_128_reader',
        ],
    },
    locator: {
        halfSample: true,
        refineOnMiss: false,
        patchSize: 'medium', // x-small, small, medium, large, x-large
        thresholding: 'global', // global, patch
    },
};

export default NodeConfig;
