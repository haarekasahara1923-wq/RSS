export interface CameraRequestResult {
  stream: MediaStream | null
  error: string
}

/**
 * Request a camera MediaStream directly inside a user-click gesture
 * so mobile browsers & PWAs prompt for permission immediately.
 */
export async function requestCameraStream(
  facingMode: 'environment' | 'user' = 'environment'
): Promise<CameraRequestResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      stream: null,
      error: 'Camera API is not supported in this browser/app. Please open in Chrome over HTTPS.',
    }
  }

  try {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
    } catch {
      // Fallback to any available camera without constraints
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
    }
    return { stream, error: '' }
  } catch (err: any) {
    const name = err?.name || 'Error'
    const msg = err?.message || ''
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return {
        stream: null,
        error: `Camera permission denied (${name}${msg ? `: ${msg}` : ''}).`,
      }
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return { stream: null, error: 'No camera device found on this device.' }
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return { stream: null, error: 'Camera is busy in another app. Close other camera apps and retry.' }
    }
    return { stream: null, error: `${name}: ${msg || 'Unable to access camera.'}` }
  }
}
