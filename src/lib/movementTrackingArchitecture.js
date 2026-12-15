/**
 * RehabCare Camera-Based Movement Monitoring Architecture
 *
 * Current status:
 * - Opt-in local WebRTC camera mirror (`navigator.mediaDevices.getUserMedia`) works
 *   entirely in-browser with zero video storage or server upload.
 * - Automated landmark/joint-angle detection is NOT active because `@mediapipe/tasks-vision`
 *   is not installed in `package.json`. RehabCare never fabricates posture scores or rep counts.
 */

export const MEDIAPIPE_SETUP_GUIDE = {
  packageName: '@mediapipe/tasks-vision',
  installed: false,
  installCommand: 'npm install @mediapipe/tasks-vision',
  wasmBasePath: '/mediapipe/wasm (or CDN FilesetResolver.forVisionTasks)',
  models: {
    hand: 'HandLandmarker (21 3D hand landmarks for finger tendon glides, thumb opposition, and wrist angles)',
    pose: 'PoseLandmarker (33 3D upper-body landmarks for shoulder, elbow, wrist, and seated posture)',
  },
  loopContract:
    'Run detectForVideo(videoEl, performance.now()) inside requestAnimationFrame, compute joint angles via computeJointAngleDegrees(), and keep raw camera frames strictly local in memory.',
}

function isFinitePoint(point) {
  return (
    point &&
    Number.isFinite(Number(point.x)) &&
    Number.isFinite(Number(point.y)) &&
    (point.z === undefined || Number.isFinite(Number(point.z)))
  )
}

/**
 * Computes the interior angle (0..180 degrees) at vertex `b` formed by segments `b->a` and `b->c`.
 * Supports 2D ({x, y}) or 3D ({x, y, z}) normalized landmarks from MediaPipe.
 */
export function computeJointAngleDegrees(pointA, pointB, pointC) {
  if (!isFinitePoint(pointA) || !isFinitePoint(pointB) || !isFinitePoint(pointC)) {
    return null
  }

  const az = Number(pointA.z ?? 0)
  const bz = Number(pointB.z ?? 0)
  const cz = Number(pointC.z ?? 0)

  const v1x = Number(pointA.x) - Number(pointB.x)
  const v1y = Number(pointA.y) - Number(pointB.y)
  const v1z = az - bz

  const v2x = Number(pointC.x) - Number(pointB.x)
  const v2y = Number(pointC.y) - Number(pointB.y)
  const v2z = cz - bz

  const mag1 = Math.hypot(v1x, v1y, v1z)
  const mag2 = Math.hypot(v2x, v2y, v2z)
  if (mag1 === 0 || mag2 === 0) return null

  const dot = v1x * v2x + v1y * v2y + v1z * v2z
  const cosine = Math.min(1, Math.max(-1, dot / (mag1 * mag2)))
  return Math.round((Math.acos(cosine) * 180) / Math.PI)
}

/**
 * Computes normalized Euclidean distance between two landmarks (e.g., thumb-to-finger pinch).
 */
export function computeNormalizedDistance(pointA, pointB) {
  if (!isFinitePoint(pointA) || !isFinitePoint(pointB)) return null
  const dz = Number(pointA.z ?? 0) - Number(pointB.z ?? 0)
  return Math.hypot(Number(pointA.x) - Number(pointB.x), Number(pointA.y) - Number(pointB.y), dz)
}

export const CATEGORY_MOVEMENT_SPECS = {
  'Hand and Finger Exercises': {
    engine: 'HandLandmarker',
    primaryJoints: ['MCP (knuckle)', 'PIP (middle joint)', 'DIP (distal joint)'],
    landmarks: 'Wrist (0), Index (5-8), Middle (9-12), Ring (13-16), Pinky (17-20)',
    framingTip: 'Position your forearm supported on a table with your open palm or side profile clearly lit.',
    romChecklist: [
      'Keep wrist neutral and forearm supported on a flat surface',
      'Move smoothly between hook, tabletop, and straight-fist angles without forcing',
      'Watch for equal, controlled finger curl across joints',
    ],
  },
  'Wrist Exercises': {
    engine: 'HandLandmarker + PoseLandmarker',
    primaryJoints: ['Wrist Flexion / Extension', 'Forearm Pronation / Supination'],
    landmarks: 'Elbow (13/14), Wrist (0 / 15-16), Middle MCP (9)',
    framingTip: 'Place the camera to the side of your supported forearm so up-and-down wrist motion is visible.',
    romChecklist: [
      'Rest forearm on a cushioned table edge while hand moves freely',
      'Lift and lower smoothly within a pain-free range without shoulder shrugging',
      'Pause 2-3 seconds at gentle end-range before returning to neutral',
    ],
  },
  'Elbow Exercises': {
    engine: 'PoseLandmarker',
    primaryJoints: ['Elbow Flexion / Extension Angle'],
    landmarks: 'Shoulder (11/12), Elbow (13/14), Wrist (15/16)',
    framingTip: 'Sit facing or angled 45° to the camera with your entire upper arm and forearm in frame.',
    romChecklist: [
      'Keep upper arm relaxed along your torso without hiking the shoulder',
      'Bend smoothly toward the shoulder and lower under full control',
      'Maintain steady breathing throughout each repetition',
    ],
  },
  'Shoulder and Arm Exercises': {
    engine: 'PoseLandmarker',
    primaryJoints: ['Shoulder Abduction / Flexion Elevation', 'Trunk Alignment'],
    landmarks: 'Hip (23/24), Shoulder (11/12), Elbow (13/14), Wrist (15/16)',
    framingTip: 'Step back so both shoulders, hips, and your exercising arm are visible from head to waist.',
    romChecklist: [
      'Support your torso securely with your non-exercising hand if leaning forward',
      'Let gravity assist relaxed circles without tensing your neck or upper trapezius',
      'Avoid leaning sideways to substitute for shoulder elevation',
    ],
  },
  'Fine Motor Skills': {
    engine: 'HandLandmarker',
    primaryJoints: ['Thumb-to-Finger Opposition Pinch Aperture'],
    landmarks: 'Thumb Tip (4) vs Index (8), Middle (12), Ring (16), Pinky (20)',
    framingTip: 'Angle the camera toward your palm and fingertips against a plain, high-contrast background.',
    romChecklist: [
      'Form a rounded "O" pad-to-pad contact rather than hyperextending fingertip joints',
      'Open fingers gently between each thumb-to-finger touch',
      'Keep grip pressure light and shoulders relaxed',
    ],
  },
  'Activities of Daily Living (ADL)': {
    engine: 'PoseLandmarker + HandLandmarker',
    primaryJoints: ['Functional Reach Trajectory', 'Wrist Stability', 'Grasp Aperture'],
    landmarks: 'Shoulders (11/12), Elbows (13/14), Wrists (15/16), Hand (0, 4, 8)',
    framingTip: 'Frame your seated torso and table workspace so reach targets remain unobstructed.',
    romChecklist: [
      'Keep trunk upright on a stable chair while transferring lightweight practice objects',
      'Use smooth two-handed or supported control during lift and placement',
      'Release grasp completely between repetitions to prevent fatigue',
    ],
  },
  'General Rehabilitation Exercises': {
    engine: 'PoseLandmarker',
    primaryJoints: ['Bilateral Shoulder Level', 'Scapular Retraction & Seated Posture'],
    landmarks: 'Ears (7/8), Shoulders (11/12), Hips (23/24)',
    framingTip: 'Center your upper body in frame so both shoulders and head alignment are clearly visible.',
    romChecklist: [
      'Sit tall with feet flat on the floor and shoulders relaxed down',
      'Draw shoulder blades gently back and down without arching the lower back',
      'Avoid holding your breath during posture holds',
    ],
  },
}

export function getMovementSpecForCategory(category) {
  return (
    CATEGORY_MOVEMENT_SPECS[category] ||
    CATEGORY_MOVEMENT_SPECS['General Rehabilitation Exercises']
  )
}

/**
 * Adapter factory defining the runtime contract for future MediaPipe integration.
 * Returns an honest unavailable state until `@mediapipe/tasks-vision` is installed.
 */
export function createMovementTrackerAdapter(category) {
  const spec = getMovementSpecForCategory(category)
  return {
    ready: false,
    engine: spec.engine,
    reason: `${MEDIAPIPE_SETUP_GUIDE.packageName} is not installed in package.json.`,
    analyzeFrame() {
      return {
        available: false,
        angles: {},
        repCount: null,
        postureScore: null,
      }
    },
    dispose() {},
  }
}
