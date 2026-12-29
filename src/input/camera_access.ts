// TODO: when this file was written years ago, HTMLMediaElement.play() did not return a useful value
// to let us know when the video started playing.  Now, it does.  So, we shouldn't need to run this
// odd waitForVideo() function that polls to see if the video has started.
import { createError, ErrorCode } from '../quagga/Exception';
import omit from 'lodash/omit';
import { getUserMedia, enumerateDevices } from '../common/mediaDevices';
import type {
    MediaTrackConstraintsWithDeprecated,
    QuaggaJSCameraAccess as CameraAccessType,
} from '../../type-definitions/quagga.d';

let streamRef: MediaStream | null;

function waitForVideo(video: HTMLVideoElement): Promise<void> {
    return new Promise((resolve, reject) => {
        let attempts = 10;

        function checkVideo(): void {
            if (attempts > 0) {
                if (video.videoWidth > 10 && video.videoHeight > 10) {
                    if (typeof ENV !== 'undefined' && ENV.development) {
                        console.log(`* dev: checkVideo found ${video.videoWidth}px x ${video.videoHeight}px`);
                    }
                    resolve();
                } else {
                    window.setTimeout(checkVideo, 500);
                }
            } else {
                reject(createError(ErrorCode.CAMERA_UNAVAILABLE, 'Unable to play video stream. Is webcam working?'));
            }
            attempts--;
        }
        checkVideo();
    });
}

/**
 * Tries to attach the camera-stream to a given video-element
 * and calls the callback function when the content is ready
 * @param {Object} constraints
 * @param {Object} video
 */
async function initCamera(video: HTMLVideoElement | null, constraints: MediaStreamConstraints): Promise<void> {
    const stream = await getUserMedia(constraints);
    streamRef = stream;
    if (video) {
        video.setAttribute('autoplay', 'true');
        video.setAttribute('muted', 'true');
        video.setAttribute('playsinline', 'true'); // not listed on MDN...
        // eslint-disable-next-line no-param-reassign
        video.srcObject = stream;
        video.addEventListener('loadedmetadata', () => {
            video.play().catch((err) => {
                console.warn('* Error while trying to play video stream:', err);
            });
        });
        return waitForVideo(video);
    }
    return Promise.resolve();
}

function deprecatedConstraints(videoConstraints: MediaTrackConstraintsWithDeprecated): MediaTrackConstraints {
    // Remove deprecated properties (facing, minAspectRatio, maxAspectRatio) while
    // preserving all valid MediaTrackConstraints including advanced, zoom, torch, etc.
    const normalized: MediaTrackConstraints = omit(videoConstraints, ['facing', 'minAspectRatio', 'maxAspectRatio']);

    if (typeof videoConstraints.minAspectRatio !== 'undefined'
            && videoConstraints.minAspectRatio > 0) {
        normalized.aspectRatio = videoConstraints.minAspectRatio;
        console.log('WARNING: Constraint \'minAspectRatio\' is deprecated; Use \'aspectRatio\' instead');
    }
    if (typeof videoConstraints.facing !== 'undefined') {
        normalized.facingMode = videoConstraints.facing;
        console.log('WARNING: Constraint \'facing\' is deprecated. Use \'facingMode\' instead\'');
    }
    return normalized;
}

// TODO: #192 I don't think there's any good reason pickConstraints should return a Promise,
// I think it was just that way so it could be chained to other functions that did return a Promise.
// That's not necessary with async functions being a thing, so that should be fixed.
export function pickConstraints(videoConstraints: MediaTrackConstraintsWithDeprecated = {}): Promise<MediaStreamConstraints> {
    const video = deprecatedConstraints(videoConstraints);

    if (video && video.deviceId && video.facingMode) {
        delete video.facingMode;
    }
    return Promise.resolve({ audio: false, video });
}

/**
 * Enumerates video input devices, optionally filtering by constraints.
 * @param videoConstraints Optional constraints to filter devices.
 * When provided, only devices that satisfy the given constraints will be returned.
 * This works by attempting to get a media stream for each device with the constraints
 * and returning only the devices that succeed.
 * @returns Promise resolving to an array of MediaDeviceInfo for video input devices.
 */
async function enumerateVideoDevices(
    videoConstraints?: MediaTrackConstraintsWithDeprecated,
): Promise<Array<MediaDeviceInfo>> {
    const devices = await enumerateDevices();
    const videoDevices = devices.filter((device: MediaDeviceInfo) => device.kind === 'videoinput');

    // If no constraints are provided, return all video devices
    if (!videoConstraints) {
        return videoDevices;
    }

    // Filter devices based on constraints by trying to get a media stream for each
    const constrainedDevices: Array<MediaDeviceInfo> = [];

    // Process constraints but exclude deviceId since we'll set it ourselves for each device
    const processedConstraints = deprecatedConstraints(videoConstraints);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { deviceId: _, ...constraintsWithoutDeviceId } = processedConstraints;

    for (const device of videoDevices) {
        try {
            const constraints: MediaStreamConstraints = {
                audio: false,
                video: {
                    ...constraintsWithoutDeviceId,
                    deviceId: { exact: device.deviceId },
                },
            };
            const stream = await getUserMedia(constraints);
            // Stop all tracks immediately after testing
            stream.getTracks().forEach((track) => track.stop());
            constrainedDevices.push(device);
        } catch {
            // Device doesn't support the constraints, skip it.
            // This catch is intentionally empty as we're using getUserMedia to test if
            // each device supports the constraints. Errors here indicate the device
            // doesn't meet the requirements (OverconstrainedError) or other issues
            // that mean we should exclude this device from the results.
        }
    }

    return constrainedDevices;
}

function getActiveTrack(): MediaStreamTrack | null {
    if (!streamRef) {
        return null;
    }
    const tracks = streamRef.getVideoTracks();
    return tracks && tracks?.length ? tracks[0] : null;
}

// TypeScript's DOM declarations omit the image capture fields on video tracks.
type CameraCapabilities = MediaTrackCapabilities & {
    torch?: boolean | boolean[];
    zoom?: MediaSettingsRange;
};

type CameraSettings = MediaTrackSettings & {
    torch?: boolean;
    zoom?: number;
};

function getCameraTrack(): MediaStreamTrack | null {
    const track = getActiveTrack();
    return track?.readyState === 'ended' ? null : track;
}

function getCapabilities(): CameraCapabilities | undefined {
    return getCameraTrack()?.getCapabilities?.();
}

function getSettings(): CameraSettings | undefined {
    return getCameraTrack()?.getSettings?.();
}

function getZoomRange() {
    const range = getCapabilities()?.zoom;
    const { min, max } = range ?? {};
    return typeof min === 'number' && typeof max === 'number' && max > min
        ? { ...range, min, max }
        : null;
}

/**
 * Returns the active MediaStream, or null if no stream is active.
 * Use this when you need access to the full stream, for example to pass to WebRTC
 * or to clone the stream. For just the video track, use getActiveTrack() instead.
 * @returns The active MediaStream, or null if no camera is currently active.
 */
function getActiveStream(): MediaStream | null {
    return streamRef ?? null;
}

/**
 * Used for accessing information about the active stream track and available video devices.
 */
const QuaggaJSCameraAccess: CameraAccessType = {
    requestedVideoElement: null,
    async request(video: HTMLVideoElement | null, videoConstraints?: MediaTrackConstraintsWithDeprecated): Promise<any> {
        QuaggaJSCameraAccess.requestedVideoElement = video;
        const newConstraints = await pickConstraints(videoConstraints);
        return initCamera(video, newConstraints);
    },
    release(): Promise<void> {
        const tracks = streamRef && streamRef.getVideoTracks();
        if (QuaggaJSCameraAccess.requestedVideoElement !== null) {
            QuaggaJSCameraAccess.requestedVideoElement.pause();
        }
        streamRef = null;
        QuaggaJSCameraAccess.requestedVideoElement = null;
        return new Promise<void>((resolve) => {
            setTimeout(() => {
                if (tracks && tracks.length) {
                    tracks.forEach((track) => track.stop());
                }
                resolve();
            }, 0);
        });
    },
    enumerateVideoDevices,
    getActiveStream,
    getActiveStreamLabel(): string {
        const track = getActiveTrack();
        return track ? track.label : '';
    },
    getActiveTrack,
    hasTorch() {
        const torch = getCapabilities()?.torch;
        // Some browsers return a boolean. A list with only one state is fixed.
        return torch === true || (Array.isArray(torch) && torch.includes(true) && torch.includes(false));
    },
    getTorch() {
        return getSettings()?.torch ?? null;
    },
    hasZoom() {
        return getZoomRange() !== null;
    },
    getZoomRange,
    getZoom() {
        return getSettings()?.zoom ?? null;
    },
    async setZoom(zoom) {
        const track = getCameraTrack();
        if (track) {
            const constraint: MediaTrackConstraintSet & { zoom: number } = { zoom };
            await track.applyConstraints({ advanced: [constraint] });
        }
    },
    async disableTorch() {
        const track = getActiveTrack();
        // TODO: should we acquire camera access even if there's no current camera open?
        // TODO: what happens on iOS or another device where torch isn't supported at all? Should we throw an error?
        if (track) {
            try {
                await track.applyConstraints({ advanced: [{ torch: false }] } as MediaTrackConstraintSet);
            } catch (err) {
                if (err instanceof OverconstrainedError) {
                    console.warn('quagga2/CameraAccess: Torch not supported on this device');
                }
                throw err;
            }
        }
    },
    async enableTorch() {
        const track = getActiveTrack();
        // TODO: should we acquire camera access even if there's no current camera open?
        // TODO: what happens on iOS or another device where torch isn't supported at all? Should we throw an error?
        if (track) {
            try {
                await track.applyConstraints({ advanced: [{ torch: true }] } as MediaTrackConstraintSet);
            } catch (err) {
                if (err instanceof OverconstrainedError) {
                    console.warn('quagga2/CameraAccess: Torch not supported on this device');
                }
                throw err;
            }
        }
    },
};

export default QuaggaJSCameraAccess;
