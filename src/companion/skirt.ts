import { Quaternion, Vector3 } from "three";
import type { Object3D } from "three";
import type { VRM } from "@pixiv/three-vrm";
import { prepareClothContact } from "./cloth-contact";

export function prepareSkirt(vrm: VRM, sandbox: boolean) {
  const panels: Array<{
    root: Object3D;
    rest: Quaternion;
    rotation: number;
    front?: { position: Vector3; lengthScale: number };
  }> = [];
  const controlledBones = new Set<Object3D>();
  vrm.scene.traverse((root) => {
    const panel = /^J_Sec_[LR]_Skirt(Front|Side|Back)0_\d+$/.exec(root.name)?.[1];
    if (!panel) return;
    // Front and rear panels inherit the thigh motion. Side panels hang from
    // the pelvis and need their own bend to stay over the legs.
    const rotation = panel === "Front" ? 0.9 : panel === "Side" ? -0.6 : 1.05;
    panels.push({
      root,
      rest: root.quaternion.clone(),
      rotation,
      front:
        panel === "Front"
          ? { position: root.position.clone(), lengthScale: root.scale.y }
          : undefined,
    });
    root.traverse((bone) => controlledBones.add(bone));
  });

  const updateContact = prepareClothContact(vrm, sandbox);
  if (!panels.length) return;
  const springs = vrm.springBoneManager;
  if (springs) {
    for (const joint of [...springs.joints]) {
      if (controlledBones.has(joint.bone)) springs.deleteJoint(joint);
    }
  }
  const xAxis = new Vector3(1, 0, 0);
  const zAxis = new Vector3(0, 0, 1);
  const bend = new Quaternion();
  const swish = new Quaternion();
  return (seatedAmount: number, sway: number, crossed: number) => {
    updateContact?.(Math.min(1, seatedAmount / 0.64));
    for (const { root, rest, rotation, front } of panels) {
      bend.setFromAxisAngle(xAxis, rotation * seatedAmount);
      swish.setFromAxisAngle(zAxis, sway);
      root.quaternion.copy(rest).premultiply(bend).premultiply(swish);
      if (front) {
        // Move the front panels forward and above the thighs before letting
        // their hems fall over the lap. Their parent rotates with the thigh.
        root.position.copy(front.position);
        root.position.y -= 0.16 * seatedAmount + 0.11 * crossed;
        root.position.z += 0.055 * seatedAmount + 0.035 * crossed;
        root.scale.y = front.lengthScale * (1 + 0.48 * seatedAmount + 0.25 * crossed);
      }
    }
  };
}
