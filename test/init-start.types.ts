import Quagga, { ImageWrapper, QuaggaJSConfigObject } from '../type-definitions/quagga';

// Compile-only checks for the declarations shipped to TypeScript consumers.
function check<T>(_value: T): void {}

export function checkInitAndStart(
    config: QuaggaJSConfigObject,
    wrapper: ImageWrapper,
    maybeCallback?: (error?: Error) => void,
): void {
    const callback = (_error?: Error): void => {};
    check<Promise<void>>(Quagga.init(config));
    check<Promise<void>>(Quagga.init(config, undefined));
    check<void>(Quagga.init(config, callback));
    check<void>(Quagga.init(config, callback, wrapper));
    check<Promise<void>>(Quagga.init(config, undefined, wrapper));
    check<Promise<void> | void>(Quagga.init(config, maybeCallback));

    check<Promise<void>>(Quagga.start(config));
    check<Promise<void>>(Quagga.start(config, undefined));
    check<void>(Quagga.start(config, callback));
    check<Promise<void> | void>(Quagga.start(config, maybeCallback));
    const started = Quagga.start();
    check<Promise<void> | void>(started);
    // @ts-expect-error A single frame may decode asynchronously.
    check<void>(started);
    // @ts-expect-error A live stream starts synchronously.
    check<Promise<void>>(started);
}
