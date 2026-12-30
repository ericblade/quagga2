interface QuaggaBuildEnvironment {
    development?: boolean;
    node?: boolean;
}

// injected by the build system
declare const ENV: QuaggaBuildEnvironment;

declare module 'ndarray-pixels' {
    // ndarray-pixels exposes getPixels as a named export.
    // eslint-disable-next-line import/prefer-default-export
    export function getPixels(data: Uint8Array, mimeType: string): Promise<import('ndarray').NdArray<Uint8Array>>;
}
