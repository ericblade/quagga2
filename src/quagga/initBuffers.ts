import { vec2 } from 'gl-matrix';
import ImageWrapper from '../common/image_wrapper';
import BarcodeLocator from '../locator/barcode_locator';
import type { QuaggaJSConfigObject } from '../../type-definitions/quagga';
import type { InputStream } from '../input/input_stream/input_stream.d';

export default function initBuffers(
    inputStream: InputStream | null | undefined,
    imageWrapper: ImageWrapper | undefined,
    locator: QuaggaJSConfigObject['locator'],
) {
    let inputImageWrapper = imageWrapper;
    if (!inputImageWrapper) {
        if (!inputStream) return null;
        inputImageWrapper = new ImageWrapper({
            x: inputStream.getWidth(),
            y: inputStream.getHeight(),
            type: 'XYSize',
        });
    }

    if (typeof ENV !== 'undefined' && ENV.development && locator?.debug?.showImageDetails) {
        console.log(`image wrapper size ${inputImageWrapper.size.x}x${inputImageWrapper.size.y}`);
    }
    const boxSize = [
        vec2.clone([0, 0]),
        vec2.clone([0, inputImageWrapper.size.y]),
        vec2.clone([inputImageWrapper.size.x, inputImageWrapper.size.y]),
        vec2.clone([inputImageWrapper.size.x, 0]),
    ];
    BarcodeLocator.init(inputImageWrapper, locator);
    return { inputImageWrapper, boxSize };
}
