/**
 * Central schematic physical constants and thresholds.
 * Note: Junior-high CH2 uses proportional / schematic units so relative changes,
 * directions, and ratios remain exact and clearly observable.
 */

export const EPSILON = 1e-6;

// 2-1 Magnet & Magnetization
export const MAGNET_CONSTANTS = {
  POLE_STRENGTH: 18,          // Schematic pole strength q_m
  SOFTENING: 0.28,            // Prevents singularity right on pole tip
  NULL_FIELD_THRESHOLD: 0.08, // Below this |B|, compass direction is indeterminate
  IRON_MAG_THRESHOLD: 0.55,   // Minimum |B| to visibly magnetize paperclip
  IRON_SATURATION: 4.5,
  IRON_DECAY_RATE: 2.2,       // Soft iron demagnetizes quickly when magnet leaves (1/s)
  IRON_PICKUP_MIN_M: 0.28,    // Below this magnetization, lower clips fall off
  STEEL_COERCIVE_B: 1.4,      // Field needed to permanently magnetize steel nail
  STEEL_MAX_REMANENT: 0.85,
  DEFAULT_HALF_LENGTH: 1.65,
  U_ARM_HALF_SEP: 1.15,
  INTERACT_RANGE: 5.8,        // Finite cutoff distance (world units) for magnet-magnet attraction/repulsion
  INTERACT_FORCE_K: 0.048,    // Scales pole-pole force into smooth visible acceleration
  INTERACT_TORQUE_K: 0.055,   // Scales pole-pole torque into smooth alignment rotation
  LINEAR_DAMPING: 2.4,
  ANGULAR_DAMPING: 3.8,
  MAX_LINEAR_SPEED: 6.5,
  MAX_ANGULAR_SPEED: 4.5,
};

// 2-2 Current Magnetic Effect
export const CURRENT_CONSTANTS = {
  EARTH_FIELD: 1.0,           // Normalized Earth horizontal B_N = 1.0 (schematic units)
  WIRE_K: 0.58,               // B_wire = WIRE_K * I / r (at r=1: 1 cell≈30°, 2 cells≈49°, 3 cells≈60°)
  CURRENT_PER_CELL: 1.0,      // 1 battery cell = 1.0 A (schematic)
  WIRE_MIN_R: 0.35,
  SOLENOID_K: 0.22,           // B_solenoid = SOLENOID_K * I * (N/L) * (1 + CORE_GAIN * ins)
  CORE_GAIN: 2.4,             // Soft iron core boosts field by up to 3.4x when fully inserted
  NULL_FIELD_THRESHOLD: 0.04,
};

// 2-3 Force on Wire & DC Motor
export const FORCE_MOTOR_CONSTANTS = {
  RAIL_FORCE_K: 2.6,          // F = RAIL_FORCE_K * I * B * sin(angle)
  RAIL_ROD_MASS: 0.45,
  RAIL_DAMPING: 1.85,
  RAIL_LIMIT_X: 3.4,          // Rail stops at [-3.4, +3.4]
  MOTOR_TORQUE_K: 5.5,
  MOTOR_INERTIA: 0.38,
  MOTOR_DAMPING: 0.95,
  MOTOR_GAP_DEG: 8,           // Commutator insulation gap around 90° and 270°
  MOTOR_STOP_OMEGA: 0.015,
};

// 2-4 Electromagnetic Induction & Generator
export const INDUCTION_CONSTANTS = {
  COIL_RADIUS: 1.15,          // Effective coil radius for mutual flux
  MAGNET_HALF_LENGTH: 1.5,
  FLUX_K: 1.0,                // Schematic flux scale per turn
  EMF_SCALE: 0.42,            // Scales -N * dPhi/dt into schematic mA
  GALVO_MAX_MA: 50,           // Full-scale ±50 schematic mA
  GEN_AREA_B: 1.0,            // Schematic B * A for generator
  GEN_EMF_SCALE: 0.45,
  GEN_GAP_COS: 0.03,          // Small split-ring commutation gap near 90°/270°
};

export const STATUS = {
  ACTIVE: 'active',
  ZERO: 'zero',
  STOPPED: 'stopped',
  UNMODELED: 'unmodeled',
};
