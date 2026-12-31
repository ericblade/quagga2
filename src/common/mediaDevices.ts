import { createError, ErrorCode } from '../quagga/Exception';

const ERROR_DESC = 'This may mean that the user has declined camera access,'
    + ' or the browser does not support media APIs.'
    + ' If you are running in iOS, you must use Safari.';

export function enumerateDevices(): Promise<MediaDeviceInfo[]> {
    try {
        return navigator.mediaDevices.enumerateDevices();
    } catch (err) {
        const error: Error = createError(
            ErrorCode.CAMERA_UNAVAILABLE,
            `enumerateDevices is not defined. ${ERROR_DESC}`,
        );
        return Promise.reject(error);
    }
}

export function getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream> {
    try {
        return navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
        const error: Error = createError(ErrorCode.CAMERA_UNAVAILABLE, `getUserMedia is not defined. ${ERROR_DESC}`);
        return Promise.reject(error);
    }
}
