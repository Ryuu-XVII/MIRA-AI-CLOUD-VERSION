import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from "three";
import type { VRM, VRMHumanBoneName } from "@pixiv/three-vrm";
import type {
  Action,
  Mood,
  MotionAction,
  PerformanceCue,
  SpeechBeat,
  SpeechGesture,
} from "./performance";
import { neutralCue, timeSpeechBeats } from "./performance";
import { visemeNames, type Visemes } from "./voice";
import { createLimb } from "./limb";
import { desktopSeatDrop, pelvisClearance, sandboxBench, stageFloor } from "./stage";

export type Travel = {
  id: number;
  duration: number;
  direction: number;
  strides: number;
  distance: number;
  airborne: boolean;
};

const tau = 2 * Math.PI;
const clamp = MathUtils.clamp;
const ramp = (value: number, from: number, to: number) => MathUtils.smoothstep(value, from, to);
const seated = (action: MotionAction): action is "sit" | "cross" | "perch" | "doze" =>
  action === "sit" || action === "cross" || action === "perch" || action === "doze";
const fade = (time: number, length: number) =>
  ramp(time, 0, 0.24) * (1 - ramp(time, length - 0.35, length));
const faces = ["happy", "sad", "surprised", "relaxed", "angry"] as const;
const sides = [
  ["left", 1, 0],
  ["right", -1, 0.5],
] as const;
const fingers = ["Index", "Middle", "Ring", "Little"] as const;
const segments = ["Proximal", "Intermediate", "Distal"] as const;
const faceForMood: Partial<Record<Mood, (typeof faces)[number]>> = {
  happy: "happy",
  excited: "happy",
  sad: "sad",
  surprised: "surprised",
  concerned: "sad",
  annoyed: "angry",
};

export function createMotion(
  vrm: VRM,
  root: Object3D,
  skirt: ((bend: number, sway: number, crossed: number) => void) | undefined,
  sandbox = false,
) {
  const expressions = vrm.expressionManager;
  const bones = new Map<VRMHumanBoneName, Object3D | null>();
  const bone = (name: VRMHumanBoneName) => {
    if (!bones.has(name)) bones.set(name, vrm.humanoid.getNormalizedBoneNode(name));
    return bones.get(name);
  };
  const pelvis = bone("hips");
  const pelvisRest = pelvis?.getWorldPosition(new Vector3()) ?? new Vector3(0, 1.35, 0);
  const rigScale = pelvis?.getWorldScale(new Vector3()).y ?? 1;
  const pelvisRestLocalX = pelvis?.position.x ?? 0;
  const pelvisRestLocalZ = pelvis?.position.z ?? 0;
  const seatedZ = sandboxBench.sitZ - pelvisRest.z;
  const beforeSeatZ = sandboxBench.front + 0.3 - pelvisRest.z;
  const limbs = sides.map(([side]) => {
    const thigh = bone(`${side}UpperLeg`);
    const knee = bone(`${side}LowerLeg`);
    const foot = bone(`${side}Foot`);
    const upperArm = bone(`${side}UpperArm`);
    const forearm = bone(`${side}LowerArm`);
    const hand = bone(`${side}Hand`);
    return {
      leg: thigh && knee && foot ? createLimb(thigh, knee, foot) : undefined,
      thigh,
      ankle: foot?.getWorldPosition(new Vector3()) ?? new Vector3(0, 0.16, 0),
      toes: bone(`${side}Toes`)?.getWorldPosition(new Vector3()),
      arm: upperArm && forearm && hand ? createLimb(upperArm, forearm, hand) : undefined,
      shoulder: upperArm,
      wrist: hand,
      forearm,
    };
  });
  const position = new Vector3();
  const pole = new Vector3();
  const lap = new Vector3();
  const axisX = new Vector3();
  const axisY = new Vector3();
  const axisZ = new Vector3();
  const basis = new Matrix4();
  const rotation = new Quaternion();
  const angles = new Euler(0, 0, 0, "YXZ");
  const yaw = new Quaternion();
  const up = new Vector3(0, 1, 0);
  let action: Action = "stand";
  let travel: Travel | undefined;
  let started = performance.now();
  let settleUntil = 0;
  let cue = neutralCue;
  let moodUntil = 0;
  let replyStarted = 0;
  let replyEnd = 0;
  let speechBeats: SpeechBeat[] = [];
  let beatIndex = 0;
  let beatStrength = 1;
  let gestureStarted = 0;
  let gesture: MotionAction | SpeechGesture = "none";
  let gestureSide: 1 | -1 = 1;
  let nextBlink = started + 1000 + Math.random() * 2000;
  let blinkStarted = -1000;
  let walkOrigin = 0;
  let walkOriginZ = 0;
  let departureZ = 0;
  let walkDestination = 0;
  let walkDestinationZ = 0;
  let approachTime = 0;
  let departureTime = 0;
  let walkBlend = 0;
  let gaitPhase = 0;
  let crossSide = 1;
  let sitBlend = 0;
  let crossBlend = 0;
  let attention = "ready";
  let native = false;

  return {
    play(next: MotionAction, path?: Travel, preference = 0, extent = 1) {
      const now = performance.now();
      if (
        next === "walk" ||
        next === "jump" ||
        next === "perch" ||
        seated(next) ||
        next === "stand"
      ) {
        if (next === "cross" && action !== "cross" && crossBlend < 0.05) crossSide *= -1;
        if (sandbox && seated(action) && seated(next)) {
          action = next;
          settleUntil = Math.max(settleUntil, now + 1900);
          return;
        }
        action = next;
        travel = path;
        started = now;
        settleUntil =
          now + (path?.duration ?? (next === "walk" ? 1900 : next === "jump" ? 1000 : 0)) + 950;
        if (next === "cross") settleUntil += 800;
        if (!path) {
          walkOrigin = root.position.x;
          walkOriginZ = root.position.z;
          departureTime =
            sandbox && sitBlend > 0.05 && !seated(next) ? (crossBlend > 0.23 ? 1 : 0.69) : 0;
          departureZ = departureTime > 0 ? sandboxBench.front + 0.39 : walkOriginZ;
          walkDestination = next === "walk" ? (walkOrigin > 0.2 ? -0.62 : 0.62) : walkOrigin;
          if (sandbox && preference && (next === "walk" || next === "jump")) {
            walkDestination = clamp(
              walkOrigin + preference * (next === "walk" ? 0.86 : 0.43) * extent,
              -0.65,
              0.65,
            );
          }
          walkDestinationZ = sandbox && (next === "walk" || next === "jump") ? 0.22 : walkOriginZ;
          if (sandbox && seated(next)) {
            walkDestination = sandboxBench.x;
            walkDestinationZ = beforeSeatZ;
            approachTime = MathUtils.clamp(
              Math.hypot(walkDestination - walkOrigin, walkDestinationZ - walkOriginZ) / 0.83,
              0.38,
              1.55,
            );
          } else {
            approachTime = 0;
          }
          if (sandbox) settleUntil += approachTime * 1000 + departureTime * 1000 + 550;
        }
      } else if (next !== "none") {
        gesture = next;
        gestureStarted = now;
        gestureSide = 1;
        beatStrength = 1;
      }
    },
    react(next: PerformanceCue, reply = "", seconds?: number) {
      cue = next;
      replyStarted = performance.now();
      replyEnd = seconds ? replyStarted + seconds * 1000 : 0;
      speechBeats = timeSpeechBeats(next, reply, seconds);
      beatIndex = 0;
      moodUntil = Math.max(
        replyStarted + 2200,
        replyEnd + 700,
        replyStarted + (speechBeats.at(-1)?.at ?? 0) * 1000 + 1500,
      );
    },
    setAttention(state: string) {
      if (state !== "ready" && (gesture === "look" || gesture === "sigh")) gesture = "none";
      if ((state === "thinking" || state === "listening") && attention === "speaking") {
        speechBeats = [];
        moodUntil = Math.min(moodUntil, performance.now() + 500);
      }
      attention = state;
    },
    setNative(value: boolean) {
      native = value;
    },
    desktopSeatPoint(target: Vector3) {
      return target.set(
        pelvisRest.x,
        pelvisRest.y - desktopSeatDrop - pelvisClearance,
        pelvisRest.z,
      );
    },
    active(now: number) {
      return (
        now < settleUntil ||
        now < moodUntil ||
        now < gestureStarted + (gesture === "look" || gesture === "sigh" ? 2450 : 1900) ||
        attention !== "ready"
      );
    },
    update(now: number, dt: number, mouth: Visemes | undefined, reduced: boolean) {
      const elapsed = (now - started) / 1000;
      const time = now / 1000;
      const mood = now < moodUntil || attention === "speaking" ? cue.mood : "neutral";
      const strength = cue.intensity;
      const beat = speechBeats[beatIndex];
      if (beat && now >= replyStarted + 1000 * beat.at) {
        beatIndex++;
        if (!reduced && (!replyEnd || now <= replyEnd + 150)) {
          gesture = beat.gesture;
          gestureStarted = now;
          gestureSide = beat.gesture === "reassure" ? -1 : 1;
          beatStrength = beat.intensity;
        }
      }

      const duration = (travel?.duration ?? (action === "walk" ? 1900 : 1000)) / 1000;
      const segment = clamp((elapsed - departureTime) / duration, 0, 1);
      const approaching = sandbox && seated(action) && elapsed < approachTime;
      const turning =
        sandbox && seated(action) && approachTime > 0 && elapsed < approachTime + 0.27;
      const moving = (action === "walk" || action === "jump" || Boolean(travel)) && segment < 1;
      const jump = moving && elapsed >= departureTime && (travel?.airborne ?? action === "jump");
      const walking =
        approaching ||
        (moving && elapsed >= departureTime && !jump && (action === "walk" || Boolean(travel)));
      const stride =
        travel?.strides ??
        (approaching
          ? Math.max(0.8, approachTime * 1.3)
          : Math.abs(walkOrigin) > 0.3
            ? 2.35
            : 1.75);
      const approachProgress = approachTime > 0 ? clamp(elapsed / approachTime, 0, 1) : 1;
      const progress = approaching
        ? approachProgress
        : travel
          ? clamp((segment - 0.095) / 0.905, 0, 1)
          : segment;
      const groundProgress = progress * 0.62 + ramp(progress, 0, 1) * 0.38;
      if (walking) gaitPhase = groundProgress * stride;
      walkBlend = MathUtils.damp(
        walkBlend,
        walking ? ramp(progress, 0, 0.19) * (1 - ramp(progress, 0.8, 1)) : 0,
        15,
        dt,
      );
      const direction = travel?.direction || (native ? 0 : walkDestination < walkOrigin ? -1 : 1);
      const seatTime =
        elapsed - (sandbox ? approachTime + (approachTime > 0 ? 0.27 : 0) : travel ? duration : 0);
      const seating = seated(action) && !turning && seatTime >= 0;
      const crossing = seating && action === "cross";
      crossBlend = clamp(crossBlend + dt * (crossing && sitBlend > 0.92 ? 1.18 : -2.3), 0, 1);
      sitBlend = clamp(sitBlend + dt * (seating ? 1.55 : crossBlend < 0.23 ? -1.8 : 0), 0, 1);
      const sitting = ramp(sitBlend, 0, 1);
      const crossAmount = ramp(crossBlend, 0.22, 0.9);
      const crossLift = ramp(crossBlend, 0, 0.31) * (1 - ramp(crossBlend, 0.61, 1));
      const seatTransfer = Math.sin(Math.PI * sitting);
      const crouch = jump
        ? ramp(segment, 0, 0.13) * (1 - ramp(segment, 0.13, 0.28)) +
          0.75 * ramp(segment, 0.77, 0.89) * (1 - ramp(segment, 0.89, 1))
        : 0;
      const flight = jump ? clamp((segment - 0.19) / 0.62, 0, 1) : 0;
      const air = Math.sin(flight * Math.PI);
      const gestureTime = (now - gestureStarted) / 1000;
      const stretch = gesture === "stretch" ? fade(gestureTime, 1.85) : 0;
      const wave =
        gesture === "wave" || gesture === "greet" ? fade(gestureTime, 1.5) * beatStrength : 0;
      const doubt = gesture === "doubt" ? fade(gestureTime, 1.32) * beatStrength : 0;
      const shrug = gesture === "shrug" ? fade(gestureTime, 1.05) : 0.53 * doubt;
      const nod =
        gesture === "nod" || gesture === "affirm"
          ? Math.sin(gestureTime * 8) * fade(gestureTime, 1.05) * beatStrength
          : 0;
      const explanation = gesture === "explain" ? fade(gestureTime, 1.24) * beatStrength : 0;
      const reassurance = gesture === "reassure" ? fade(gestureTime, 1.52) * beatStrength : 0;
      const celebrate = gesture === "celebrate" ? fade(gestureTime, 1.42) * beatStrength : 0;
      const startle = gesture === "startle" ? fade(gestureTime, 1.1) * beatStrength : 0;
      const talking = explanation + reassurance * 0.66;
      const look = gesture === "look" ? Math.sin(gestureTime * 3) * fade(gestureTime, 2.4) : 0;
      const sigh = gesture === "sigh" ? fade(gestureTime, 2.1) : 0;
      const upbeat = mood === "happy" || mood === "excited" ? strength : 0;
      const inward = mood === "sad" || mood === "concerned" ? strength : 0;
      const alert = mood === "surprised" ? strength : 0;
      const breath = reduced ? 0 : Math.sin(time * 2.25);
      const scan = reduced ? 0 : Math.sin(time * 0.67) * 0.085 + Math.sin(time * 1.2) * 0.032;
      const weightShift = reduced
        ? 0
        : Math.sin(time * 0.89) * (1 - Math.max(walkBlend, sitting, air));
      const gait = gaitPhase * tau;

      function rotate(name: VRMHumanBoneName, x: number, y: number, z: number, rate = 11) {
        const node = bone(name);
        if (!node) return;
        node.rotation.set(
          MathUtils.damp(node.rotation.x, x, rate, dt),
          MathUtils.damp(node.rotation.y, y, rate, dt),
          MathUtils.damp(node.rotation.z, z, rate, dt),
        );
      }
      // Move the body first so the limbs can solve against scene-space contacts.
      if (sandbox && seated(action) && approachTime > 0) {
        root.position.x = MathUtils.lerp(
          walkOrigin,
          walkDestination,
          ramp(approachProgress, 0, 0.77),
        );
        root.position.z = MathUtils.lerp(
          walkOriginZ,
          walkDestinationZ,
          ramp(approachProgress, 0.27, 1),
        );
        if (!approaching) {
          // Back onto the cushion as the knees bend. The approach ends in
          // front of the bench so the legs never walk through the furniture.
          root.position.z = MathUtils.lerp(beforeSeatZ, seatedZ, ramp(sitting, 0.15, 0.96));
        }
      } else if (departureTime > 0 && elapsed < departureTime) {
        root.position.z = MathUtils.lerp(walkOriginZ, departureZ, 1 - sitting);
      } else if (!native && action === "walk") {
        root.position.x = MathUtils.lerp(walkOrigin, walkDestination, groundProgress);
        root.position.z = MathUtils.lerp(departureZ, walkDestinationZ, ramp(progress, 0, 0.34));
      } else if (sandbox && action === "jump" && elapsed >= departureTime) {
        root.position.x = MathUtils.lerp(walkOrigin, walkDestination, ramp(segment, 0.19, 0.81));
        root.position.z = departureZ;
      } else if (departureTime > 0) {
        root.position.z = departureZ;
      }
      const heading =
        sandbox && approaching
          ? Math.atan2(walkDestination - walkOrigin, Math.max(0.2, walkOriginZ - walkDestinationZ))
          : direction * (walking ? 1.26 : 0.52);
      root.rotation.y = MathUtils.damp(
        root.rotation.y,
        (walking || jump ? heading : 0) + scan * 0.32 * (1 - sitting),
        9,
        dt,
      );
      yaw.setFromAxisAngle(up, root.rotation.y);
      root.position.y =
        (sandbox ? sandboxBench.height + pelvisClearance - pelvisRest.y : -desktopSeatDrop) *
          sitting -
        0.18 * crouch +
        (native && travel ? 0.032 : 0.22) * air +
        walkBlend * (0.022 * Math.cos(gait * 2) - 0.036) -
        0.023 * seatTransfer;
      if (pelvis) {
        pelvis.position.x =
          pelvisRestLocalX +
          (Math.sin(gait) * 0.03 * walkBlend +
            weightShift * 0.026 -
            crossSide * (0.052 * crossLift + 0.019 * crossAmount)) /
            rigScale;
        pelvis.position.z = pelvisRestLocalZ + (0.14 * seatTransfer - 0.06 * crouch) / rigScale;
      }
      rotate(
        "hips",
        0.09 * crouch - 0.075 * seatTransfer,
        Math.sin(gait) * 0.11 * walkBlend,
        Math.cos(gait) * 0.052 * walkBlend - crossSide * crossLift * 0.045 + weightShift * 0.023,
      );
      rotate(
        "spine",
        0.05 * inward +
          0.22 * crouch +
          0.1 * walkBlend -
          0.065 * upbeat +
          0.014 * breath +
          0.26 * seatTransfer +
          0.11 * sigh +
          0.09 * reassurance -
          0.14 * startle,
        -Math.sin(gait) * 0.19 * walkBlend,
        -Math.cos(gait) * 0.052 * walkBlend - 0.065 * crossSide * crossAmount,
      );
      rotate(
        "chest",
        -0.085 * stretch -
          0.075 * alert +
          0.055 * inward +
          breath * 0.018 -
          0.14 * celebrate +
          0.065 * sigh,
        -0.035 * talking * gestureSide,
        0.018 * breath,
      );
      rotate(
        "upperChest",
        -0.035 * upbeat + 0.053 * inward,
        scan * 0.27 + look * 0.12,
        crossSide * crossLift * 0.05,
      );
      rotate("neck", scan * 0.15 + 0.08 * nod - 0.085 * seatTransfer, scan * 0.43, 0.045 * upbeat);
      rotate(
        "head",
        0.29 * (action === "doze" ? sitting : 0) +
          0.11 * inward -
          0.085 * alert +
          0.17 * nod +
          (attention === "thinking" ? -0.08 : 0.02) +
          scan * 0.32 +
          0.15 * sigh -
          0.11 * startle -
          0.075 * celebrate,
        scan - (attention === "thinking" ? 0.13 : 0) + 0.47 * look - 0.13 * doubt,
        scan * 0.36 +
          0.085 * upbeat +
          0.075 * (attention === "listening" ? 1 : 0) +
          0.14 * reassurance -
          0.14 * doubt,
      );

      pelvis?.getWorldPosition(lap);
      for (const [side, sign, offset] of sides) {
        const limb = limbs[offset * 2];
        const phase = (gaitPhase + offset) % 1;
        const swing = clamp((phase - 0.61) / 0.39, 0, 1);
        const lift = Math.sin(Math.PI * swing);
        const step =
          phase < 0.61
            ? MathUtils.lerp(0.24, -0.23, phase / 0.61)
            : MathUtils.lerp(-0.23, 0.24, ramp(swing, 0, 1));
        const over = sign === crossSide;
        const crossingFoot = over ? crossAmount : 0;
        const liftingFoot = over ? crossLift : 0;
        const { ankle } = limb;
        position
          .set(
            ankle.x + sign * (0.024 - 0.034 * sitting),
            0,
            ankle.z + step * walkBlend + 0.23 * sitting + 0.045 * seatTransfer,
          )
          .applyQuaternion(yaw)
          .add(root.position);
        position.y =
          stageFloor +
          ankle.y +
          0.16 * lift * walkBlend +
          (0.18 + (over ? 0.19 : 0.08)) * air +
          (sandbox ? 0 : -0.16) * sitting;
        if (sandbox && sitting > 0) {
          position.z = MathUtils.lerp(position.z, sandboxBench.front + 0.165, sitting);
        }
        if (
          walking &&
          stride > 0.001 &&
          ((sandbox && !approaching && action === "walk") || travel)
        ) {
          // A stance foot stays in world space until toe-off. The next
          // landing point is one full stride ahead along the same path.
          const stepIndex = Math.floor(gaitPhase + offset) - offset;
          const plant = clamp((stepIndex + 0.29) / stride, 0, 1);
          const nextPlant = clamp((stepIndex + 1.29) / stride, 0, 1);
          const contact = MathUtils.lerp(plant, nextPlant, ramp(swing, 0, 1));
          const distance = travel ? travel.distance * direction : walkDestination - walkOrigin;
          const origin = travel ? -distance * groundProgress : walkOrigin;
          position.x = MathUtils.lerp(position.x, origin + distance * contact, walkBlend);
          position.z = MathUtils.lerp(
            position.z,
            root.position.z + ankle.z - sign * 0.17 * Math.sign(distance),
            walkBlend,
          );
        }
        pole
          .set(sign * (0.12 - 0.22 * liftingFoot), 0.08 + 0.36 * liftingFoot, 1)
          .applyQuaternion(yaw);
        if (limb.thigh && limb.leg && over && crossBlend > 0) {
          // Lead with the thigh and bring the lower leg along its own arc.
          // Joining the ankle targets alone can pull the knee up into the torso.
          axisX
            .set(-sign * 0.54, 0.031, 0.84)
            .normalize()
            .applyQuaternion(yaw);
          limb.thigh.getWorldPosition(axisY).addScaledVector(axisX, limb.leg.firstLength);
          axisZ
            .set(-sign * 0.3, sandbox ? -0.88 : -0.95, 0.46)
            .normalize()
            .applyQuaternion(yaw);
          axisY.addScaledVector(axisZ, limb.leg.secondLength);
          position.lerp(axisY, crossingFoot);
          position.y += 0.15 * liftingFoot;
          pole.lerp(axisX, crossingFoot);
        }
        const heel = ramp(phase, 0.36, 0.61) * (1 - ramp(swing, 0, 0.45));
        const strike = 1 - ramp(phase, 0, 0.17) + ramp(swing, 0.76, 1);
        if (limb.toes) {
          position.y +=
            Math.max(0, limb.toes.z - ankle.z) * Math.sin(0.32 * heel * walkBlend) +
            0.025 * strike * walkBlend;
        }
        limb.leg?.solve(position, pole);
        angles.set(
          0.32 * heel * walkBlend - 0.22 * strike * walkBlend + 0.29 * air + 0.14 * crossingFoot,
          sign * (0.07 - 0.2 * crossingFoot),
          -sign * 0.11 * crossingFoot,
        );
        rotation.setFromEuler(angles).premultiply(yaw);
        limb.leg?.orientEnd(rotation, 1);
        rotate(
          `${side}Toes`,
          -0.37 * heel * walkBlend + 0.17 * air - 0.065 * crossingFoot,
          0,
          0,
          19,
        );

        const reaching = sign === gestureSide ? wave : 0;
        const emphasis = talking * (sign === gestureSide ? 1 : 0.26);
        const expressive = Math.max(reaching, stretch, shrug, emphasis, celebrate, startle);
        const idle = reduced ? 0 : Math.sin(time * 1.27 + sign * 0.7);
        const sweep = Math.sin(gestureTime * 13);
        rotate(
          `${side}Eye`,
          0.025 * nod + 0.18 * scan,
          scan * 0.71 - 0.035 * sign * emphasis,
          0,
          18,
        );
        rotate(
          `${side}Shoulder`,
          -0.11 * emphasis - 0.13 * stretch - 0.065 * reaching,
          sign * (-0.06 * sitting - 0.12 * emphasis),
          sign *
            (0.2 * shrug +
              0.18 * reaching +
              0.16 * stretch +
              0.22 * celebrate +
              0.13 * startle -
              0.07 * sigh),
          13,
        );
        if (limb.shoulder && limb.wrist && limb.forearm && limb.arm) {
          const strideSwing = Math.cos(gait + offset * tau) * walkBlend;
          position
            .set(
              sign *
                (0.105 +
                  0.032 * idle +
                  0.23 * stretch +
                  0.23 * reaching +
                  0.21 * shrug +
                  0.12 * emphasis +
                  0.22 * celebrate +
                  0.11 * startle),
              -0.59 +
                0.019 * idle +
                0.94 * stretch +
                (0.82 + sweep * 0.075) * reaching +
                0.27 * shrug +
                0.25 * emphasis +
                0.17 * air +
                0.64 * celebrate +
                0.37 * startle -
                0.031 * sigh,
              0.075 +
                0.18 * strideSwing +
                0.22 * reaching +
                0.15 * shrug +
                0.29 * emphasis +
                0.16 * air +
                0.19 * celebrate +
                0.34 * startle +
                0.11 * reassurance,
            )
            .applyQuaternion(yaw)
            .add(limb.shoulder.getWorldPosition(axisX));
          if (sitting > 0) {
            axisX
              .set(
                sign * (0.335 - 0.049 * crossAmount),
                0.225 + (over ? 0.02 : 0.06) * crossAmount,
                0.43,
              )
              .applyQuaternion(yaw)
              .add(lap);
            position.lerp(axisX, sitting * (1 - expressive * 0.98));
          }
          // Keep clearance for the fingers beyond the wrist, even while
          // blending from the hanging arm into a seated or gesturing pose.
          axisX.copy(position).sub(lap).applyAxisAngle(up, -root.rotation.y);
          const nearDress = 1 - ramp(axisX.y, 0.12, 0.32);
          const fingersClear = (0.31 + 0.035 * sitting) * nearDress;
          const towardDress = Math.max(0, fingersClear - sign * axisX.x);
          axisX.set(sign * towardDress, 0, 0).applyQuaternion(yaw);
          position.add(axisX);
          pole
            .set(
              sign * (0.68 + 0.32 * reaching),
              -0.18 - 0.85 * reaching - 0.53 * shrug,
              -0.54 + 0.7 * stretch,
            )
            .applyQuaternion(yaw);
          limb.arm.solve(position, pole);
          // Align the palm to the forearm, then distribute roll into the wrist.
          limb.wrist.getWorldPosition(axisX);
          limb.forearm.getWorldPosition(axisZ);
          axisX.sub(axisZ).normalize();
          axisZ
            .set(sign * 0.08, -1 + 0.73 * sitting, 0.14 + 0.83 * sitting)
            .normalize()
            .applyQuaternion(yaw);
          axisX
            .lerp(axisZ, 0.43 * (1 - expressive))
            .normalize()
            .multiplyScalar(sign);
          axisY
            .set(
              sign * (0.88 - 0.6 * sitting),
              0.92 * sitting - 0.28 * shrug - 0.67 * explanation - 0.31 * reassurance,
              -0.26 - reaching - 0.55 * emphasis - 0.63 * startle,
            )
            .applyQuaternion(yaw);
          axisZ.crossVectors(axisX, axisY).normalize();
          if (axisZ.lengthSq() > 0.001) {
            axisY.crossVectors(axisZ, axisX);
            basis.makeBasis(axisX, axisY, axisZ);
            rotation.setFromRotationMatrix(basis);
            angles.set(
              0.16 * strideSwing + 0.1 * idle,
              sign * (-0.23 * sitting + 0.23 * reaching),
              sign * (0.32 * reaching * sweep - 0.12 * sitting),
            );
            // Reset the joint each frame so wrist flex does not accumulate.
            limb.wrist.quaternion.setFromEuler(angles);
            limb.arm.orientEnd(rotation, 0.78);
          }
        }
        const curl = clamp(
          0.22 +
            0.06 * idle +
            0.18 * walkBlend +
            0.15 * air -
            0.32 * reaching -
            0.07 * wave -
            0.2 * stretch -
            0.18 * emphasis +
            0.21 * celebrate -
            0.21 * startle,
          0.025,
          0.69,
        );
        const spread = 0.15 + 0.75 * reaching + 0.37 * shrug + 0.28 * emphasis + 0.51 * startle;
        for (const [fingerIndex, finger] of fingers.entries()) {
          const flex = curl * (0.77 + fingerIndex * 0.15) + 0.032 * sitting * fingerIndex;
          for (const [jointIndex, segmentName] of segments.entries()) {
            rotate(
              `${side}${finger}${segmentName}`,
              0,
              jointIndex === 0 ? sign * (fingerIndex - 1.35) * 0.12 * spread : 0,
              -sign * flex * [1.05, 1.35, 0.83][jointIndex],
              17,
            );
          }
        }
        rotate(
          `${side}ThumbMetacarpal`,
          sign * (0.06 + 0.3 * curl),
          sign * (0.23 * curl - 0.17 * spread),
          -sign * 0.28 * curl,
          16,
        );
        rotate(`${side}ThumbProximal`, 0, sign * 0.17 * curl, -sign * 0.72 * curl, 16);
        rotate(`${side}ThumbDistal`, 0, 0, -sign * 0.81 * curl, 16);
      }
      skirt?.(
        sitting * 0.93 + 0.12 * crouch,
        Math.sin(gait) * walkBlend * 0.07 + crossSide * crossAmount * 0.065,
        crossAmount,
      );

      if (now >= nextBlink) {
        blinkStarted = now;
        nextBlink = now + 2100 + Math.random() * 3450;
      }
      expressions?.setValue(
        "blink",
        action === "doze" ? sitting : Math.max(0, 1 - Math.abs(now - blinkStarted - 68) / 68),
      );
      for (const face of faces) {
        const target =
          faceForMood[mood] === face
            ? strength * (mouth ? 0.67 : 0.9)
            : face === "relaxed" && action === "doze"
              ? sitting * 0.55
              : 0;
        expressions?.setValue(face, MathUtils.damp(expressions.getValue(face) ?? 0, target, 7, dt));
      }
      for (let index = 0; index < visemeNames.length; index++) {
        const name = visemeNames[index];
        const prior = expressions?.getValue(name) ?? 0;
        const target = mouth?.[index] ?? 0;
        expressions?.setValue(name, MathUtils.damp(prior, target, target > prior ? 30 : 24, dt));
      }
    },
  };
}
