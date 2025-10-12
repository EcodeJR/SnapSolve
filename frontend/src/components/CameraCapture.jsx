import { useState, useRef, useEffect } from 'react';
import PropTypes from 'prop-types';
import { IoClose } from "react-icons/io5";
import { MdCameraswitch, MdPhotoCamera } from "react-icons/md";

const CameraCapture = ({ onCapture, onClose, darkMode }) => {
    const [stream, setStream] = useState(null);
    const [facingMode, setFacingMode] = useState('user');
    const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
    const [error, setError] = useState(null);
    const [isCapturing, setIsCapturing] = useState(false);
    const videoRef = useRef(null);

    // Check for available cameras
    useEffect(() => {
        navigator.mediaDevices.enumerateDevices()
            .then(devices => {
                const cameras = devices.filter(device => device.kind === 'videoinput');
                setHasMultipleCameras(cameras.length > 1);
            })
            .catch(err => console.error("Error checking cameras:", err));
    }, []);

    const startCamera = async () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        try {
            const constraints = {
                video: {
                    facingMode: facingMode,
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                }
            };

            const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            setStream(mediaStream);
            
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
                // Wait for video to be ready
                await new Promise((resolve) => {
                    videoRef.current.onloadedmetadata = () => {
                        resolve();
                    };
                });
                await videoRef.current.play();
            }
        } catch (err) {
            console.error("Error accessing camera:", err);
            setError("Failed to access camera. Please check permissions.");
            // Fallback to any available camera if specific mode fails
            try {
                const mediaStream = await navigator.mediaDevices.getUserMedia({
                    video: true
                });
                setStream(mediaStream);
                setError(null);
                if (videoRef.current) {
                    videoRef.current.srcObject = mediaStream;
                }
            } catch (fallbackErr) {
                console.error("Camera access completely failed:", fallbackErr);
                setError("Camera access denied. Please allow camera permissions and try again.");
            }
        }
    };

    const stopCamera = () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            setStream(null);
        }
    };

    const switchCamera = async () => {
        await stopCamera();
        setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
    };

    const capturePhoto = async () => {
        if (isCapturing) return;
        
        const video = videoRef.current;
        if (!video || video.readyState !== 4) {
            setError("Camera not ready. Please wait a moment and try again.");
            return;
        }

        setIsCapturing(true);
        setError(null);

        try {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error("Failed to get canvas context");
            }

            // Flip horizontally if using front camera
            if (facingMode === 'user') {
                ctx.scale(-1, 1);
                ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
            } else {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            }
            
            canvas.toBlob(blob => {
                if (blob && blob.size > 0) {
                    const file = new File([blob], `camera-capture-${Date.now()}.jpg`, { 
                        type: "image/jpeg",
                        lastModified: Date.now()
                    });
                    onCapture([file]);
                    stopCamera();
                    onClose();
                } else {
                    setError("Failed to capture photo. Please try again.");
                    setIsCapturing(false);
                }
            }, 'image/jpeg', 0.9);
        } catch (err) {
            console.error("Error capturing photo:", err);
            setError("Failed to capture photo. Please try again.");
            setIsCapturing(false);
        }
    };

    useEffect(() => {
        startCamera();
        return () => stopCamera();
    }, [facingMode]);

    return (
        <div className={`fixed inset-0 z-50 ${darkMode ? 'bg-gray-900' : 'bg-gray-50'}`}>
            <div className="relative h-full flex flex-col">
                {/* Error Display */}
                {error && (
                    <div className="absolute top-4 left-4 right-4 z-20 bg-red-500 text-white p-4 rounded-lg shadow-lg">
                        <div className="flex items-center justify-between">
                            <span className="text-sm">{error}</span>
                            <button
                                onClick={() => setError(null)}
                                className="ml-4 text-white hover:text-gray-200"
                            >
                                <IoClose className="text-xl" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Camera Controls */}
                <div className="absolute top-4 right-4 z-10 flex gap-2">
                    {hasMultipleCameras && (
                        <button
                            onClick={switchCamera}
                            className="p-3 rounded-full bg-gray-800/50 text-white hover:bg-gray-800/70 transition-colors"
                            disabled={isCapturing}
                        >
                            <MdCameraswitch className="text-2xl" />
                        </button>
                    )}
                    <button
                        onClick={onClose}
                        className="p-3 rounded-full bg-red-500/50 text-white hover:bg-red-500/70 transition-colors"
                    >
                        <IoClose className="text-2xl" />
                    </button>
                </div>

                {/* Video Stream */}
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`h-full w-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                />

                {/* Camera Status */}
                {!stream && !error && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <div className="text-white text-center">
                            <div className="w-8 h-8 border-2 border-white border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                            <p>Starting camera...</p>
                        </div>
                    </div>
                )}

                {/* Capture Button */}
                <div className="absolute bottom-8 left-0 right-0 flex justify-center">
                    <button
                        onClick={capturePhoto}
                        disabled={isCapturing || !stream || error}
                        className={`p-6 rounded-full shadow-lg transition-all duration-200 ${
                            isCapturing || !stream || error
                                ? 'bg-gray-400 cursor-not-allowed'
                                : 'bg-white hover:bg-gray-100 hover:scale-105'
                        }`}
                    >
                        {isCapturing ? (
                            <div className="w-8 h-8 border-2 border-gray-600 border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                            <MdPhotoCamera className="text-3xl text-gray-800" />
                        )}
                    </button>
                </div>

                {/* Instructions */}
                <div className="absolute bottom-20 left-0 right-0 text-center">
                    <p className="text-white bg-black/50 px-4 py-2 rounded-lg text-sm">
                        {isCapturing ? 'Capturing...' : 'Tap the camera button to take a photo'}
                    </p>
                </div>
            </div>
        </div>
    );
};

CameraCapture.propTypes = {
    onCapture: PropTypes.func.isRequired,
    onClose: PropTypes.func.isRequired,
    darkMode: PropTypes.bool.isRequired
};

export default CameraCapture;