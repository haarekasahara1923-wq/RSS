'use client'
import { useEffect, useRef, useState } from 'react'

interface CameraCaptureModalProps {
  open: boolean
  onClose: () => void
  onCapture: (dataUrl: string) => void
  maxSize?: number
  title?: string
}

export default function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  maxSize = 300,
  title = '📷 Take Photo (Camera)',
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryCount, setRetryCount] = useState(0)

  const handleNativeCameraFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let w = img.width
        let h = img.height
        if (w > h) {
          if (w > maxSize) {
            h = Math.round((h * maxSize) / w)
            w = maxSize
          }
        } else {
          if (h > maxSize) {
            w = Math.round((w * maxSize) / h)
            h = maxSize
          }
        }
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0, w, h)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
        stopStream()
        onCapture(dataUrl)
        onClose()
      }
      img.src = ev.target?.result as string
    }
    reader.readAsDataURL(file)
  }

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }

  useEffect(() => {
    if (!open) {
      stopStream()
      return
    }

    let cancelled = false
    const startCamera = async () => {
      setLoading(true)
      setError('')
      stopStream()

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('Camera API is not supported in this browser. Please use HTTPS or upload from Gallery.')
        setLoading(false)
        return
      }

      try {
        let stream: MediaStream
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
            audio: false,
          })
        } catch {
          // Fallback to any available camera (e.g. desktop webcam)
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }

        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play().catch(() => {})
        }
      } catch (err: any) {
        setError(
          err?.name === 'NotAllowedError'
            ? 'Camera permission denied. Please allow camera access in your browser.'
            : err?.name === 'NotFoundError'
              ? 'No camera device found on this device.'
              : err?.message || 'Unable to access camera.'
        )
      }
      setLoading(false)
    }

    startCamera()

    return () => {
      cancelled = true
      stopStream()
    }
  }, [open, facingMode, retryCount])

  if (!open) return null

  const handleSnap = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return

    const canvas = document.createElement('canvas')
    let w = video.videoWidth
    let h = video.videoHeight
    if (w > h) {
      if (w > maxSize) {
        h = Math.round((h * maxSize) / w)
        w = maxSize
      }
    } else {
      if (h > maxSize) {
        w = Math.round((w * maxSize) / h)
        h = maxSize
      }
    }
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0, w, h)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
    stopStream()
    onCapture(dataUrl)
    onClose()
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.8)',
        zIndex: 1300,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: '18px',
          width: '100%',
          maxWidth: '460px',
          overflow: 'hidden',
          boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: 'var(--text-primary)' }}>
            {title}
          </h3>
          <button
            type="button"
            onClick={() => {
              stopStream()
              onClose()
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: '20px',
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>

        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              width: '100%',
              aspectRatio: '4 / 3',
              background: '#0f172a',
              borderRadius: '12px',
              overflow: 'hidden',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {loading && !error && (
              <div style={{ color: '#94a3b8', fontSize: '13px', textAlign: 'center' }}>
                Starting camera...
              </div>
            )}
            {error && (
              <div style={{ color: '#f87171', fontSize: '13px', textAlign: 'center', padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                <div>⚠️ {error}</div>
                <div style={{ fontSize: '11px', color: '#cbd5e1', lineHeight: 1.5, background: 'rgba(255,255,255,0.05)', padding: '10px 12px', borderRadius: '8px', textAlign: 'left' }}>
                  <strong>Camera Allow kaise karein (Android / PWA):</strong><br />
                  1. Phone <strong>Settings → Apps → Chrome / RSS School → Permissions → Camera → Allow</strong> karein.<br />
                  2. Ya Chrome browser me site kholkar address bar ke <strong>⚙️ / 🔒 Icon → Permissions → Camera → Allow</strong> karein.<br />
                  <span style={{ color: '#94a3b8' }}>(Note: Jab tak Android/Browser me Camera permission Allow nahi hogi, Phone Camera bhi Gallery hi open karega.)</span>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <label
                    className="btn btn-primary"
                    style={{
                      background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                      fontSize: '12px',
                      fontWeight: '800',
                      padding: '8px 14px',
                      cursor: 'pointer',
                      margin: 0,
                    }}
                  >
                    📷 Open Phone Camera
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleNativeCameraFile}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setRetryCount((c) => c + 1)}
                    className="btn btn-secondary"
                    style={{ fontSize: '12px', padding: '8px 12px' }}
                  >
                    🔄 Retry Live Camera
                  </button>
                </div>
              </div>
            )}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: error || loading ? 'none' : 'block',
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
              className="btn btn-secondary"
              style={{ fontSize: '12px', padding: '8px 12px' }}
            >
              🔄 Switch Camera
            </button>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  stopStream()
                  onClose()
                }}
                className="btn btn-secondary"
                style={{ fontSize: '12px', padding: '8px 14px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading || !!error}
                onClick={handleSnap}
                className="btn btn-primary"
                style={{
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  fontSize: '13px',
                  fontWeight: '800',
                  padding: '8px 16px',
                }}
              >
                📸 Capture Photo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
