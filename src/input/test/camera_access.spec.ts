import { expect } from 'chai';
import { describe, it } from 'mocha';
import { pickConstraints } from '../camera_access';

// The DOM declarations omit these camera controls from MediaTrackConstraintSet.
interface CameraConstraints extends MediaTrackConstraints {
    advanced: (MediaTrackConstraintSet & { torch?: boolean; zoom?: number })[];
}

describe('pickConstraints', () => {
    it('should return the given constraints if no facingMode is defined', () => {
        const givenConstraints = { width: 180 };
        const actualConstraints = pickConstraints(givenConstraints);
        expect(actualConstraints.video).to.deep.equal(givenConstraints);
    });

    it('should return the given constraints if deviceId is defined', () => {
        const givenConstraints = { width: 180, deviceId: '4343' };
        const actualConstraints = pickConstraints(givenConstraints);
        expect(actualConstraints.video).to.deep.equal(givenConstraints);
    });

    it('should remove facingMode if deviceId is defined', () => {
        const givenConstraints = { deviceId: 'dummy', facingMode: 'user' };
        const actualConstraints = pickConstraints(givenConstraints);
        expect(actualConstraints.video).to.deep.equal({ deviceId: 'dummy' });
    });

    it('should pass through advanced constraints with zoom', () => {
        const givenConstraints: CameraConstraints = {
            width: 640,
            height: 480,
            advanced: [{ zoom: 2 }],
        };
        const actualConstraints = pickConstraints(givenConstraints);
        expect(actualConstraints.video).to.deep.equal(givenConstraints);
    });

    it('should pass through frameRate constraints', () => {
        const givenConstraints = {
            width: 640,
            height: 480,
            frameRate: { ideal: 30, max: 60 },
        };
        const actualConstraints = pickConstraints(givenConstraints);
        expect(actualConstraints.video).to.deep.equal(givenConstraints);
    });

    it('should pass through multiple advanced constraints', () => {
        const givenConstraints: CameraConstraints = {
            width: 640,
            height: 480,
            facingMode: 'environment',
            advanced: [{ zoom: 2 }, { torch: true }],
        };
        const actualConstraints = pickConstraints(givenConstraints);
        expect(actualConstraints.video).to.deep.equal(givenConstraints);
    });
});
