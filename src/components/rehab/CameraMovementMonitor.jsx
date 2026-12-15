import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Camera,
  CameraOff,
  CheckCircle2,
  FlipHorizontal2,
  Info,
  Lock,
  ScanLine,
  Wrench,
} from 'lucide-react'
import {
  createMovementTrackerAdapter,
  getMovementSpecForCategory,
  MEDIAPIPE_SETUP_GUIDE,
} from '../../lib/movementTrackingArchitecture'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card, CardBody, CardHeader } from '../ui/Card'

function mapCameraError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in your browser site settings and click Retry if you want to use the local mirror.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera device was detected on this system. You can continue using the written guide and manual session timer.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera appears to be in use by another application. Close the other video app and try again.'
  }
  return err?.message || 'Unable to start the local camera preview.'
}

export function CameraMovementMonitor({ exerciseCategory, exerciseTitle = '', className = '' }) {
  const spec = useMemo(() => getMovementSpecForCategory(exerciseCategory), [exerciseCategory])
  const adapter = useMemo(
    () => createMovementTrackerAdapter(exerciseCategory),
    [exerciseCategory]
  )

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const unmountedRef = useRef(false)

  const [cameraActive, setCameraActive] = useState(false)
  const [starting, setStarting] = useState(false)
  const [mirrored, setMirrored] = useState(true)
  const [cameraError, setCameraError] = useState('')
  const [showArchitecture, setShowArchitecture] = useState(false)

  const stopStream = useCallback(() => {
    const stream = streamRef.current
    if (stream) {
      stream.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }, [])

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      stopStream()
      adapter.dispose()
    }
  }, [stopStream, adapter])

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current
    }
  }, [cameraActive])

  async function handleStartCamera() {
    if (starting) return
    setCameraError('')

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError(
        'Browser WebRTC camera access (navigator.mediaDevices.getUserMedia) is not supported in this environment.'
      )
      return
    }

    setStarting(true)
    try {
      stopStream()
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      })
      if (unmountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      setCameraActive(true)
    } catch (err) {
      if (unmountedRef.current) return
      stopStream()
      setCameraError(mapCameraError(err))
    } finally {
      if (!unmountedRef.current) {
        setStarting(false)
      }
    }
  }

  return (
    <Card className={className}>
      <CardHeader
        title="Camera Movement Preview & ROM Guide"
        subtitle={
          exerciseTitle
            ? `Optional local WebRTC visual check for ${exerciseTitle}`
            : 'Optional local WebRTC mirror and joint alignment reference'
        }
        action={
          <Badge tone={cameraActive ? 'teal' : 'slate'}>
            <ScanLine className="h-3 w-3" aria-hidden="true" />
            {cameraActive
              ? 'Live Mirror Ready — Landmark Engine Not Installed'
              : 'Local Camera Off (Opt-In)'}
          </Badge>
        }
      />

      <CardBody className="space-y-4">
        {/* Privacy Guarantee */}
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-200/80 bg-sky-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-sky-950">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
          <span>
            <strong>Strict Local Privacy:</strong> Your camera stream stays 100% inside your
            browser for visual self-checking. No video frames are recorded, uploaded, or stored, and
            no automated posture score is fabricated.
          </span>
        </div>

        {/* Camera Viewport / Opt-In Control */}
        {cameraActive ? (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`aspect-video w-full object-cover ${mirrored ? '-scale-x-100' : ''}`}
              />
              <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                <Badge tone="emerald">Local Stream Active</Badge>
                <Badge tone="slate">{spec.engine} (Pending Package)</Badge>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setMirrored((prev) => !prev)}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  {mirrored ? 'Mirror: On' : 'Mirror: Off'}
                </Button>
                <Button variant="ghost" size="sm" onClick={stopStream}>
                  <CameraOff className="h-3.5 w-3.5" />
                  Stop Camera
                </Button>
              </div>
              <p className="text-[11px] text-slate-500">{spec.framingTip}</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-7 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-teal-700 shadow-xs">
              <Camera className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              Optional Visual Self-Check Camera
            </p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-600">
              {spec.framingTip}
            </p>
            <div className="mt-4">
              <Button
                variant="teal"
                size="md"
                onClick={handleStartCamera}
                disabled={starting}
              >
                <Camera className="h-4 w-4" />
                {starting ? 'Requesting Camera...' : 'Enable Local Camera Preview'}
              </Button>
            </div>
          </div>
        )}

        {cameraError && (
          <div
            role="alert"
            className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{cameraError}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={handleStartCamera}>
              Retry
            </Button>
          </div>
        )}

        {/* Category Joint & ROM Alignment Checklist */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-900">
              {exerciseCategory || 'Rehabilitation'} — Alignment &amp; Joint Reference
            </p>
            <Badge tone="blue">{spec.engine}</Badge>
          </div>
          <p className="text-[11px] text-slate-600">
            <strong>Target Joints:</strong> {spec.primaryJoints.join(' • ')}
          </p>
          <p className="text-[11px] text-slate-500">
            <strong>Landmark Mapping:</strong> {spec.landmarks}
          </p>
          <ul className="space-y-1.5 pt-1">
            {spec.romChecklist.map((cue) => (
              <li key={cue} className="flex items-start gap-2 text-xs text-slate-700">
                <CheckCircle2
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600"
                  aria-hidden="true"
                />
                <span>{cue}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Transparent MediaPipe Setup & Architecture Disclosure */}
        <div className="rounded-xl border border-slate-200/80 bg-white">
          <button
            type="button"
            aria-expanded={showArchitecture}
            onClick={() => setShowArchitecture((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <span className="inline-flex items-center gap-2">
              <Wrench className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              MediaPipe Pose / Hand Landmark Setup Architecture
            </span>
            <span className="text-[11px] font-medium text-sky-700">
              {showArchitecture ? 'Hide details' : 'View details'}
            </span>
          </button>

          {showArchitecture && (
            <div className="space-y-2 border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-600">
              <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-700">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                <span>
                  Automated joint-angle overlays and rep counting are currently inactive because{' '}
                  <code className="font-mono font-semibold">{MEDIAPIPE_SETUP_GUIDE.packageName}</code>{' '}
                  is not installed in <code className="font-mono">package.json</code>. Vector math
                  helpers (<code className="font-mono">computeJointAngleDegrees</code>) and category
                  specs are ready in{' '}
                  <code className="font-mono">src/lib/movementTrackingArchitecture.js</code>.
                </span>
              </div>
              <p>
                <strong>1. Install:</strong>{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px]">
                  {MEDIAPIPE_SETUP_GUIDE.installCommand}
                </code>
              </p>
              <p>
                <strong>2. Models:</strong> {MEDIAPIPE_SETUP_GUIDE.models.hand};{' '}
                {MEDIAPIPE_SETUP_GUIDE.models.pose}.
              </p>
              <p>
                <strong>3. Runtime Loop:</strong> {MEDIAPIPE_SETUP_GUIDE.loopContract}
              </p>
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  )
}
