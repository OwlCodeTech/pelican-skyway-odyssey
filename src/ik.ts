/**
 * Analytical 2-bone Inverse Kinematics solver for the pelican's legs
 * locking both webbed feet onto the rotating bicycle pedals at every frame.
 *
 * Coordinate convention (bicycle local frame):
 *   +Z = forward (toward front wheel)
 *   +Y = up
 *   +X = rider's left
 */

export interface IK2DResult {
  kneeY: number;
  kneeZ: number;
  hipPitch: number;
  kneeBend: number;
  dist: number;
  ankleWorldAngle: number;
}

/**
 * Solves a 2-bone leg in the YZ sagittal plane (hip -> knee -> ankle).
 * For a bird perched upright on a bicycle saddle, `bendForward = +1` keeps
 * the visible tibiotarsus-tarsometatarsus joint bent nicely forward like a
 * human/stylized avian cyclist knee so thighs never clip inside the frame!
 */
export function solveTwoBoneIKYZ(
  hipY: number,
  hipZ: number,
  targetY: number,
  targetZ: number,
  upperLen: number,
  lowerLen: number,
  bendForward = 1
): IK2DResult {
  const dy = targetY - hipY;
  const dz = targetZ - hipZ;
  const rawDist = Math.hypot(dy, dz);
  const minDist = Math.max(0.04, Math.abs(upperLen - lowerLen) + 0.015);
  const maxDist = upperLen + lowerLen - 0.008;
  const dist = Math.min(Math.max(rawDist, minDist), maxDist);

  // Law of cosines for shoulder/hip offset angle
  const cosAngle = (upperLen * upperLen + dist * dist - lowerLen * lowerLen) / (2 * upperLen * dist);
  const clampedCos = Math.min(1, Math.max(-1, cosAngle));
  const offsetAngle = Math.acos(clampedCos);

  const baseAngle = Math.atan2(dz, dy); // angle from +Y toward +Z
  const hipAngle = baseAngle + bendForward * offsetAngle;

  const kneeY = hipY + Math.cos(hipAngle) * upperLen;
  const kneeZ = hipZ + Math.sin(hipAngle) * upperLen;

  const cosKnee = (upperLen * upperLen + lowerLen * lowerLen - dist * dist) / (2 * upperLen * lowerLen);
  const clampedKnee = Math.min(1, Math.max(-1, cosKnee));
  const kneeInterior = Math.acos(clampedKnee);
  const kneeBend = Math.PI - kneeInterior;

  // Ankle aims gently forward along the pedal surface
  const ankleWorldAngle = Math.atan2(targetZ - kneeZ, targetY - kneeY);

  return {
    kneeY,
    kneeZ,
    hipPitch: hipAngle,
    kneeBend,
    dist,
    ankleWorldAngle,
  };
}
