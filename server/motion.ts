/**
 * The simulated robot's motion: a smooth, looping "pick and place"-like pattern.
 *
 * Each joint follows a sine wave with a different period, so together they never
 * line up and the movement looks organic. In a real deployment this file is the
 * piece you would replace with readings from the actual robot (e.g. a serial port,
 * ROS topic or PLC), and nothing else would need to change.
 */
export type JointFrame = { t: number; base: number; shoulder: number; elbow: number; wrist: number };

/**
 * Joint angles (degrees) at time `ms` (epoch milliseconds). Always inside the joint limits.
 * `phase` (seconds) shifts the pattern, so several robots running the same program are out of step,
 * like real cells that started at different times.
 */
export function motionAt(ms: number, phase = 0): JointFrame {
  const t = ms / 1000 + phase;
  return {
    t: ms, // timestamp, so the client can measure latency
    base: 90 * Math.sin(t * 0.5), // ±90°, slow sweep
    shoulder: 30 + 25 * Math.sin(t), // 5°…55°
    elbow: -60 + 40 * Math.sin(t * 1.3), // −100°…−20°
    wrist: 120 * Math.sin(t * 0.7), // ±120° gripper roll
  };
}
