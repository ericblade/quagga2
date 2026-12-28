import { expect } from 'chai';
import { describe, it } from 'mocha';
import Cluster from '../cluster';
import { cluster } from '../cv_utils';

function bar(degrees) {
    const rad = (degrees * Math.PI) / 180;
    return { rad, vec: [Math.cos(rad), Math.sin(rad)] };
}

describe('Bar orientation clusters', () => {
    it('keeps the cluster horizontal when bars straddle the 0°/180° boundary', () => {
        const group = Cluster.create(Cluster.createPoint(bar(178), 0, 'rad'), 0.90);
        group.add(Cluster.createPoint(bar(2), 1, 'rad'));

        expect(group.fits(Cluster.createPoint(bar(0), 2, 'rad'))).to.equal(true);
        expect(group.fits(Cluster.createPoint(bar(90), 3, 'rad'))).to.equal(false);
    });

    it('keeps all three bars together after a quarter turn', () => {
        // Orientations measured in a patch of code_39/image-011.jpg.
        [[90, 91.4, 90], [180, 1.4, 180]].forEach((angles) => {
            const groups = cluster(angles.map(bar), 0.90);
            expect(groups).to.have.length(1);
            expect(groups[0].getPoints()).to.have.length(3);
        });
    });
});
