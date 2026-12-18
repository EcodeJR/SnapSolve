import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Dialog, ErrorNotice } from '../app/ui';
export default function CameraCapture({ onCapture, onClose }) {
  const video = useRef(null),
    stream = useRef(null),
    [facing, setFacing] = useState('environment'),
    [error, setError] = useState(''),
    [ready, setReady] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let canceled = false;
    setReady(false);
    setError('');
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error(
            'Camera needs a supported browser and a secure HTTPS connection. Choose a file instead.',
          );
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        });
        if (canceled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = media;
        video.current.srcObject = media;
        await video.current.play();
        if (!canceled) setReady(true);
      } catch (err) {
        stream.current?.getTracks().forEach((track) => track.stop());
        stream.current = null;
        if (!canceled)
          setError(
            err.name === 'NotAllowedError'
              ? 'Camera permission was denied. Allow it in browser settings or choose a file.'
              : err.message || 'Camera unavailable. Choose a file instead.',
          );
      }
    };
    start();
    return () => {
      canceled = true;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
  }, [facing, retry]);
  const capture = () => {
    const node = video.current;
    if (!node?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = node.videoWidth;
    canvas.height = node.videoHeight;
    canvas.getContext('2d').drawImage(node, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError('Could not capture this frame. Try again.');
          return;
        }
        stream.current?.getTracks().forEach((track) => track.stop());
        onCapture(new File([blob], 'question.jpg', { type: 'image/jpeg' }));
        onClose();
      },
      'image/jpeg',
      0.85,
    );
  };
  return (
    <Dialog title="Capture your question" onClose={onClose}>
      <p className="muted">Keep one question inside the frame. Use good light and hold steady.</p>
      <div className="viewfinder">
        <video ref={video} playsInline muted autoPlay aria-label="Live camera preview" />
        <div className="camera-guide" aria-hidden="true" />
      </div>
      <ErrorNotice error={error} />
      <div className="button-row">
        <button
          className="button"
          onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')}
        >
          Switch camera
        </button>
        <button className="button primary" disabled={!ready} onClick={capture}>
          Take photo
        </button>
        {error && (
          <button className="button" onClick={() => setRetry(retry + 1)}>
            Retry
          </button>
        )}
        <button className="text-button" onClick={onClose}>
          Choose a file instead
        </button>
      </div>
    </Dialog>
  );
}
CameraCapture.propTypes = {
  onCapture: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
