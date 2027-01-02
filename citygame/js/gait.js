// How a person moves: joint angles for a moment of a step. No graphics here.
export const LEG = { hip: 0.9, thigh: 0.42, shin: 0.41, sole: 0.07 };

// phase: 0..2pi is two steps; amp: 0 stands, 0.45 walks, 0.9 runs. Positive angles swing back.
export function gait(phase, amp) {
  const s = Math.sin(phase), run = Math.max(0, Math.min(1, (amp - 0.5) / 0.4));
  const leg = (sin, cos) => {
    const thigh = -sin * amp * (1 + run * 0.1) - run * 0.14;
    // the knee folds while the leg travels forward and gives a little under the weight
    return { thigh, knee: amp * (0.12 + (1.25 + run * 0.9) * Math.max(0, cos) ** 1.3) + 0.03, };
  };
  const L = leg(s, Math.cos(phase)), R = leg(-s, -Math.cos(phase));
  const reach = (g) => LEG.thigh * Math.cos(g.thigh) + LEG.shin * Math.cos(g.thigh + g.knee) + LEG.sole;
  // the body hangs so that the lower foot stands on the ground; a runner takes off for a moment
  const y = Math.max(reach(L), reach(R)) + run * 0.05 * Math.abs(Math.cos(phase));
  const foot = (g) => -(g.thigh + g.knee) * 0.75 - Math.max(0, g.knee - 0.5) * -0.3;
  L.foot = foot(L); R.foot = foot(R);
  const elbow = -(0.16 + amp * 0.35 + run * 1.05);
  return {
    y, L, R, lean: amp * 0.07 + run * 0.1, twist: s * amp * 0.16,
    armL: s * amp * 0.75 + 0.03, armR: -s * amp * 0.75 + 0.03, elbowL: elbow - Math.max(0, -s) * amp * 0.25, elbowR: elbow - Math.max(0, s) * amp * 0.25,
  };
}
