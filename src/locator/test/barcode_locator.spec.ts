if (typeof (globalThis as any).ENV === 'undefined') {
    (globalThis as any).ENV = { production: true, development: false, node: true };
}

import BarcodeLocator from '../barcode_locator';
import QuaggaConfig from '../../config/config';
import merge from 'lodash/merge';
import sinon, {SinonSpy} from 'sinon';
import { expect } from 'chai';
import { QuaggaJSConfigObject } from '../../../type-definitions/quagga';

declare interface AreaConfig {
    area: {
        top: string,
        right: string,
        bottom: string,
        left: string,
    }
};

describe('Barcode Locator', () => {

    describe('checkImageConstraints', function() {
        let config: QuaggaJSConfigObject;
        let imageSize = { x: 0, y: 0 };
        let inputStream = {
            getWidth: function() {
                return imageSize.x;
            },
            getHeight: function() {
                return imageSize.y;
            },
            setWidth: function(width: number) {},
            setHeight: function(height: number) {},
            setTopRight: function() {},
            setCanvasSize: function() {},
            getConfig: function() {
                return streamConfig;
            },
        };

        let streamConfig: AreaConfig | {} = { };

        beforeEach(function() {
            imageSize = {
                x: 640, y: 480,
            };
            config = merge({}, QuaggaConfig);
            inputStream = {
                getWidth: function() {
                    return imageSize.x;
                },
                getHeight: function() {
                    return imageSize.y;
                },
                setWidth: function() {},
                setHeight: function() {},
                setTopRight: function() {},
                setCanvasSize: function() {},
                getConfig: function() {
                    return streamConfig;
                },
            };
            sinon.stub(inputStream, 'setWidth').callsFake((width) => {
                imageSize.x = width;
            });
            sinon.stub(inputStream, 'setHeight').callsFake((height) => {
                imageSize.y = height;
            });
            sinon.stub(inputStream, 'setTopRight');
            sinon.stub(inputStream, 'setCanvasSize');
        });

        afterEach(function() {
            ((inputStream.setWidth) as SinonSpy).restore();
            ((inputStream.setHeight) as SinonSpy).restore();
        });

        it('should not adjust the image-size if not needed', function() {
            // console.warn('* image size=', JSON.stringify(imageSize));
            var expected = {x: imageSize.x, y: imageSize.y};
            // console.warn('* inputStream before=', inputStream.getWidth(), inputStream.getHeight());
            BarcodeLocator.checkImageConstraints(inputStream, config.locator);
            // console.warn('* inputStream after=', inputStream.getWidth(), inputStream.getHeight());
            expect(inputStream.getWidth()).to.be.equal(expected.x);
            expect(inputStream.getHeight()).to.be.equal(expected.y);
        });

        it('should adjust the image-size', function() {
            var expected = {x: imageSize.x, y: imageSize.y};

            config.locator!.halfSample = true;
            imageSize.y += 1;
            BarcodeLocator.checkImageConstraints(inputStream, config.locator);
            expect(inputStream.getWidth()).to.be.equal(expected.x);
            expect(inputStream.getHeight()).to.be.equal(expected.y);
        });

        it('should adjust the image-size', function() {
            var expected = {x: imageSize.x, y: imageSize.y};

            imageSize.y += 1;
            config.locator!.halfSample = false;
            BarcodeLocator.checkImageConstraints(inputStream, config.locator);
            expect(inputStream.getHeight()).to.be.equal(expected.y);
            expect(inputStream.getWidth()).to.be.equal(expected.x);
        });

        it('should take the defined area into account', function() {
            var expectedSize = {
                    x: 420,
                    y: 315,
                },
                expectedTopRight = {
                    x: 115,
                    y: 52,
                },
                expectedCanvasSize = {
                    x: 640,
                    y: 480,
                };

            // @ts-ignore
            streamConfig.area = {
                top: '11%',
                right: '15%',
                bottom: '20%',
                left: '18%',
            };

            config.locator!.halfSample = false;
            BarcodeLocator.checkImageConstraints(inputStream, config.locator);
            expect(inputStream.getHeight()).to.be.equal(expectedSize.y);
            expect(inputStream.getWidth()).to.be.equal(expectedSize.x);
            expect(((inputStream.setTopRight) as SinonSpy).getCall(0).args[0]).to.deep.equal(expectedTopRight);
            expect(((inputStream.setCanvasSize) as SinonSpy).getCall(0).args[0]).to.deep.equal(expectedCanvasSize);
        });

        it('should return the original size if set to full image', function() {
            var expectedSize = {
                    x: 640,
                    y: 480,
                },
                expectedTopRight = {
                    x: 0,
                    y: 0,
                },
                expectedCanvasSize = {
                    x: 640,
                    y: 480,
                };

            // @ts-ignore
            streamConfig.area = {
                top: '0%',
                right: '0%',
                bottom: '0%',
                left: '0%',
            };

            config.locator!.halfSample = false;
            BarcodeLocator.checkImageConstraints(inputStream, config.locator);
            expect(inputStream.getHeight()).to.be.equal(expectedSize.y);
            expect(inputStream.getWidth()).to.be.equal(expectedSize.x);
            expect(((inputStream.setTopRight) as SinonSpy).getCall(0).args[0]).to.deep.equal(expectedTopRight);
            expect(((inputStream.setCanvasSize) as SinonSpy).getCall(0).args[0]).to.deep.equal(expectedCanvasSize);
        });

        // Test for issue #218: calculatePatchSize now returns fallback instead of null
        // checkImageConstraints should succeed with unusual dimensions
        it('should succeed with unusual dimensions using fallback patch size', function() {
            // Use unusual dimensions that previously caused calculatePatchSize to return null
            imageSize = { x: 7, y: 11 };  // Small prime dimensions

            config.locator!.halfSample = false;

            // This should succeed now that calculatePatchSize returns a fallback
            expect(() => BarcodeLocator.checkImageConstraints(inputStream, config.locator))
                .to.not.throw();
        });
    });

    describe('locate', () => {
        [
            [480, 240, 288, 48],
            [240, 480, 48, 288],
        ].forEach(([width, height, left, top]) => {
            it(`keeps the box tight after rotating vertical bars in a ${width}x${height} image`, () => {
                // Six 24px patches per side, beyond the shorter image dimension.
                const data = new Uint8Array(width * height).fill(255);
                for (let y = top; y < top + 144; y++) {
                    for (let x = left; x < left + 144; x++) {
                        data[y * width + x] = x % 6 < 3 ? 0 : 255;
                    }
                }
                const image = { size: { x: width, y: height }, data };
                const config = merge({}, QuaggaConfig.locator, { patchSize: 'medium', halfSample: false });
                BarcodeLocator.init(image, config);
                const boxes = BarcodeLocator.locate() ?? [];
                expect(boxes).to.have.lengthOf(1);
                const xs = boxes[0].map((point: number[]) => Math.round(point[0]));
                const ys = boxes[0].map((point: number[]) => Math.round(point[1]));
                expect([Math.min(...xs), Math.max(...xs)]).to.deep.equal([left, left + 144]);
                expect([Math.min(...ys), Math.max(...ys)]).to.deep.equal([top, top + 144]);
            });
        });
    });

    describe('init', function() {
        // Test for issue #95: Invalid typed array length when using resolution 1920+
        // Fixed by commit 35614bc - dynamically calculates buffer size instead of fixed 64KB
        it('should initialize without error for large image sizes (1920+)', function() {
            // Create a mock ImageWrapper that simulates a high-resolution image
            const largeImageWrapper = {
                size: { x: 1920, y: 1080 },
                data: new Uint8Array(1920 * 1080),
            };

            const locatorConfig = merge({}, QuaggaConfig.locator, {
                patchSize: 'large',  // large patch size combined with large image triggered the issue
                halfSample: false,   // no half sampling = larger buffer needed
                debug: {
                    showCanvas: false,
                    showPatches: false,
                    showFoundPatches: false,
                    showSkeleton: false,
                    showLabels: false,
                    showPatchLabels: false,
                    showRemainingPatchLabels: false,
                    boxFromPatches: {
                        showTransformed: false,
                        showTransformedBox: false,
                        showBB: false,
                    },
                },
            });

            // This should not throw an error with the fix in place
            // Before the fix, this would throw "Invalid typed array length" error
            expect(() => BarcodeLocator.init(largeImageWrapper, locatorConfig)).to.not.throw();
        });

        it('should initialize without error for very large image sizes (4K resolution)', function() {
            // Create a mock ImageWrapper that simulates a 4K resolution image
            const largeImageWrapper = {
                size: { x: 3840, y: 2160 },
                data: new Uint8Array(3840 * 2160),
            };

            const locatorConfig = merge({}, QuaggaConfig.locator, {
                patchSize: 'x-large',  // x-large patch creates bigger buffers
                halfSample: false,
                debug: {
                    showCanvas: false,
                    showPatches: false,
                    showFoundPatches: false,
                    showSkeleton: false,
                    showLabels: false,
                    showPatchLabels: false,
                    showRemainingPatchLabels: false,
                    boxFromPatches: {
                        showTransformed: false,
                        showTransformedBox: false,
                        showBB: false,
                    },
                },
            });

            // This should not throw an error with the fix in place
            expect(() => BarcodeLocator.init(largeImageWrapper, locatorConfig)).to.not.throw();
        });

        // Test for issue #218: calculatePatchSize now returns fallback instead of null
        // init should succeed with unusual dimensions using fallback patch size
        it('should succeed with unusual dimensions using fallback patch size', function() {
            // Create an image with unusual dimensions that previously caused calculatePatchSize to return null
            // Prime numbers are difficult to find common divisors for
            const unusualImageWrapper = {
                size: { x: 7, y: 11 },  // Small prime dimensions that are hard to divide
                data: new Uint8Array(7 * 11),
            };

            const locatorConfig = merge({}, QuaggaConfig.locator, {
                patchSize: 'medium',
                halfSample: false,
                debug: {
                    showCanvas: false,
                    showPatches: false,
                    showFoundPatches: false,
                    showSkeleton: false,
                    showLabels: false,
                    showPatchLabels: false,
                    showRemainingPatchLabels: false,
                    boxFromPatches: {
                        showTransformed: false,
                        showTransformedBox: false,
                        showBB: false,
                    },
                },
            });

            // This should succeed now that calculatePatchSize returns a fallback
            expect(() => BarcodeLocator.init(unusualImageWrapper, locatorConfig))
                .to.not.throw();
        });
    });
});
