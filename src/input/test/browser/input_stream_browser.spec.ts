import { expect } from 'chai';
import { describe, it } from 'mocha';
import sinon from 'sinon';
import inputStreamFactory from '../../input_stream/input_stream_browser';

describe('InputStreamBrowser diagnostics', () => {
    it('logs video and live stream creation at debug level', () => {
        const debug = sinon.stub(console, 'debug');
        const warn = sinon.stub(console, 'warn');
        const setAttribute = sinon.stub();
        const video = { setAttribute } as unknown as HTMLVideoElement;

        try {
            const videoStream = inputStreamFactory.createVideoStream(video);
            expect(videoStream.getFrame()).to.equal(video);
            expect(debug.calledOnceWithExactly('**** InputStreamBrowser createVideoStream')).to.equal(true);
            expect(warn.called).to.equal(false);

            debug.resetHistory();
            const liveStream = inputStreamFactory.createLiveStream(video);
            expect(liveStream.getFrame()).to.equal(video);
            expect(liveStream.ended()).to.equal(false);
            expect(setAttribute.calledOnceWithExactly('autoplay', 'true')).to.equal(true);
            expect(debug.getCalls().map((call) => call.args)).to.deep.equal([
                ['**** InputStreamBrowser createLiveStream'],
                ['**** InputStreamBrowser createVideoStream'],
            ]);
            expect(warn.called).to.equal(false);
        } finally {
            debug.restore();
            warn.restore();
        }
    });
});
