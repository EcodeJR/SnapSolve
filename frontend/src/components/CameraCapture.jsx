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
    const [retryCount, setRetryCount] = useState(0);
    const [isMobile, setIsMobile] = useState(false);
    const videoRef = useRef(null);

    // Check for available cameras and permissions
    useEffect(() => {
        const checkCameraSetup = async () => {
            try {
                // Detect mobile device
                const mobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
                setIsMobile(mobile);

                // Check if mediaDevices API is supported
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    setError("Camera not supported on this device or browser.");
                    return;
                }

                // Check for available cameras
                const devices = await navigator.mediaDevices.enumerateDevices();
                const cameras = devices.filter(device => device.kind === 'videoinput');
                setHasMultipleCameras(cameras.length > 1);

                // Check permissions on mobile browsers
                if (navigator.permissions) {
                    try {
                        const permission = await navigator.permissions.query({ name: 'camera' });
                        console.log('Camera permission status:', permission.state);
                        
                        permission.onchange = () => {
                            console.log('Camera permission changed to:', permission.state);
                            if (permission.state === 'granted') {
                                setError(null);
                            } else if (permission.state === 'denied') {
                                setError("Camera access denied. Please allow camera permissions in your browser settings.");
                            }
                        };
                    } catch (permErr) {
                        console.log('Permission API not supported:', permErr);
                    }
                }
            } catch (err) {
                console.error("Error checking camera setup:", err);
            }
        };

        checkCameraSetup();
    }, []);

    const startCamera = async () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        // Check if we're on mobile
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        try {
            // Progressive constraint strategy for mobile compatibility
            const constraints = isMobile ? [
                // First try: Mobile-optimized constraints
                {
                    video: {
                        facingMode: facingMode,
                        width: { ideal: 1280, max: 1920 },
                        height: { ideal: 720, max: 1080 },
                        frameRate: { ideal: 30, max: 60 }
                    }
                },
                // Second try: Simpler constraints
                {
                    video: {
                        facingMode: facingMode,
                        width: { ideal: 640 },
                        height: { ideal: 480 }
                    }
                },
                // Third try: Basic constraints
                {
                    video: {
                        facingMode: facingMode
                    }
                },
                // Final fallback: Any camera
                { video: true }
            ] : [
                // Desktop constraints
                {
                    video: {
                        facingMode: facingMode,
                        width: { ideal: 1920 },
                        height: { ideal: 1080 }
                    }
                },
                // Fallback
                { video: true }
            ];

            let mediaStream = null;
            let lastError = null;

            // Try each constraint set until one works
            for (const constraint of constraints) {
                try {
                    console.log('Trying camera constraint:', constraint);
                    mediaStream = await navigator.mediaDevices.getUserMedia(constraint);
                    console.log('Camera access successful with constraint:', constraint);
                    break;
                } catch (err) {
                    console.log('Constraint failed:', constraint, err.message);
                    lastError = err;
                    continue;
                }
            }

            if (!mediaStream) {
                throw lastError || new Error('All camera constraints failed');
            }

            setStream(mediaStream);
            setError(null);
            
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
                
                // Enhanced video setup for mobile
                videoRef.current.setAttribute('playsinline', 'true');
                videoRef.current.setAttribute('webkit-playsinline', 'true');
                
                // Wait for video to be ready
                await new Promise((resolve, reject) => {
                    const timeout = setTimeout(() => {
                        reject(new Error('Video loading timeout'));
                    }, 10000); // 10 second timeout

                    videoRef.current.onloadedmetadata = () => {
                        clearTimeout(timeout);
                        resolve();
                    };

                    videoRef.current.onerror = () => {
                        clearTimeout(timeout);
                        reject(new Error('Video loading error'));
                    };
                });
                
                try {
                    await videoRef.current.play();
                    console.log('Video playback started successfully');
                } catch (playErr) {
                    console.warn('Video play() failed, but stream might still work:', playErr);
                    // Don't throw here, the stream might still work
                }
            }
        } catch (err) {
            console.error("Error accessing camera:", err);
            
            // Enhanced error messages for different scenarios
            let errorMessage = "Failed to access camera.";
            
            if (err.name === 'NotAllowedError') {
                errorMessage = "Camera access denied. Please allow camera permissions in your browser settings and refresh the page.";
            } else if (err.name === 'NotFoundError') {
                errorMessage = "No camera found on this device.";
            } else if (err.name === 'NotReadableError') {
                errorMessage = "Camera is being used by another application. Please close other camera apps and try again.";
            } else if (err.name === 'OverconstrainedError') {
                errorMessage = "Camera constraints not supported. Trying fallback mode...";
            } else if (err.message === 'Video loading timeout') {
                errorMessage = "Camera is taking too long to start. Please try again.";
            }
            
            setError(errorMessage);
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

    const retryCamera = async () => {
        setError(null);
        setRetryCount(prev => prev + 1);
        await startCamera();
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
                        <div className="space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">{error}</span>
                                <button
                                    onClick={() => setError(null)}
                                    className="ml-4 text-white hover:text-gray-200"
                                >
                                    <IoClose className="text-xl" />
                                </button>
                            </div>
                            
                            {/* Mobile-specific guidance */}
                            {isMobile && error.includes('denied') && (
                                <div className="text-xs bg-red-600 p-2 rounded">
                                    <p className="font-medium mb-1">Mobile Camera Access Tips:</p>
                                    <ul className="space-y-1 text-xs">
                                        <li>• Tap the camera icon in your browser's address bar</li>
                                        <li>• Select "Allow" for camera permissions</li>
                                        <li>• Refresh the page after granting permission</li>
                                        <li>• Make sure no other apps are using the camera</li>
                                    </ul>
                                </div>
                            )}
                            
                            {/* Retry button */}
                            <div className="flex gap-2">
                                <button
                                    onClick={retryCamera}
                                    className="px-3 py-1 bg-white text-red-500 rounded text-xs font-medium hover:bg-gray-100"
                                >
                                    Retry ({retryCount}/3)
                                </button>
                                {isMobile && (
                                    <button
                                        onClick={() => window.location.reload()}
                                        className="px-3 py-1 bg-white text-red-500 rounded text-xs font-medium hover:bg-gray-100"
                                    >
                                        Refresh Page
                                    </button>
                                )}
                            </div>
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
                    controls={false}
                    className={`h-full w-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
                    style={{
                        transform: facingMode === 'user' ? 'scaleX(-1)' : 'none'
                    }}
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
                        {isCapturing ? 'Capturing...' : 
                         error ? 'Camera access issue - see error above' :
                         'Tap the camera button to take a photo'}
                    </p>
                    {isMobile && !error && (
                        <p className="text-white bg-black/30 px-4 py-1 rounded-lg text-xs mt-2">
                            Make sure camera permissions are allowed
                        </p>
                    )}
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