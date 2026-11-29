import { MathUtils, Quaternion, Vector3, type Object3D } from "three";

export function createLimb(upper: Object3D, joint: Object3D, end: Object3D) {
  const shoulder = upper.getWorldPosition(new Vector3());
  const elbow = joint.getWorldPosition(new Vector3());
  const tip = end.getWorldPosition(new Vector3());
  const first = shoulder.distanceTo(elbow);
  const second = elbow.distanceTo(tip);
  if (first < 0.001 || second < 0.001) return;
  const upperAxis = joint.position.clone().normalize();
  const lowerAxis = end.position.clone().normalize();
  const main = new Vector3();
  const bend = new Vector3();
  const offset = new Vector3();
  const axis = new Vector3();
  const target = new Vector3();
  const parentFrame = new Quaternion();
  const rotation = new Quaternion();

  function aim(bone: Object3D, restAxis: Vector3, worldDirection: Vector3) {
    bone.parent!.getWorldQuaternion(parentFrame).invert();
    axis.copy(worldDirection).applyQuaternion(parentFrame).normalize();
    bone.quaternion.setFromUnitVectors(restAxis, axis);
  }

  return {
    firstLength: first,
    secondLength: second,
    solve(goal: Vector3, pole: Vector3) {
      upper.getWorldPosition(shoulder);
      main.subVectors(goal, shoulder);
      const reach = main.length();
      if (reach < 0.0001) return;
      main.divideScalar(reach);
      const distance = MathUtils.clamp(
        reach,
        Math.abs(first - second) + 0.002,
        first + second - 0.002,
      );
      bend.copy(pole).addScaledVector(main, -pole.dot(main));
      if (bend.lengthSq() < 0.00001) {
        bend.set(0, 1, 0).addScaledVector(main, -main.y);
        if (bend.lengthSq() < 0.00001) bend.set(1, 0, 0);
      }
      bend.normalize();
      const along = (first * first - second * second + distance * distance) / (2 * distance);
      offset
        .copy(main)
        .multiplyScalar(along)
        .addScaledVector(bend, Math.sqrt(Math.max(0, first * first - along * along)));
      aim(upper, upperAxis, offset);
      target.copy(main).multiplyScalar(distance).sub(offset);
      aim(joint, lowerAxis, target);
    },
    orientEnd(worldRotation: Quaternion, weight: number) {
      end.parent!.getWorldQuaternion(parentFrame).invert();
      rotation.copy(parentFrame).multiply(worldRotation);
      end.quaternion.slerp(rotation, weight);
    },
  };
}
