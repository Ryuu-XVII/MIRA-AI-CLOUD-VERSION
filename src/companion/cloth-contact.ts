import { Float32BufferAttribute, SkinnedMesh, Vector3, Vector4, type Material } from "three";
import type { VRM } from "@pixiv/three-vrm";
import { sandboxBench, sandboxBenchParts } from "./stage";

const benchClip = `
varying vec3 lunaAvatarWorld;
uniform vec3 lunaBenchMin[${sandboxBenchParts.length}];
uniform vec3 lunaBenchMax[${sandboxBenchParts.length}];
`;
const discardInsideBench = `
#include <clipping_planes_fragment>
for (int part = 0; part < ${sandboxBenchParts.length}; part++) {
  if (all(greaterThan(lunaAvatarWorld, lunaBenchMin[part])) &&
      all(lessThan(lunaAvatarWorld, lunaBenchMax[part]))) discard;
}
`;

const collisionFunctions = /* glsl */ `
attribute vec2 lunaCloth;
uniform float lunaSeatBend;
uniform vec4 lunaBenchBounds;
uniform float lunaBenchHeight;
uniform vec3 lunaLeftHip;
uniform vec3 lunaLeftKnee;
uniform vec3 lunaRightHip;
uniform vec3 lunaRightKnee;

vec3 keepAboveThigh(vec3 point, vec3 hip, vec3 knee, float weight, float lapPanel) {
  vec3 thigh = knee - hip;
  vec2 acrossLap = thigh.xz;
  float lapLength = dot(acrossLap, acrossLap);
  if (lapPanel > 0.0 && lapLength > 0.012) {
    float alongLap = clamp(dot(point.xz - hip.xz, acrossLap) / lapLength, 0.0, 1.0);
    vec3 lapCenter = mix(hip, knee, alongLap);
    float width = mix(0.151, 0.098, alongLap);
    float lateral = distance(point.xz, lapCenter.xz);
    float shell = sqrt(max(0.0, width * width - lateral * lateral));
    float upperSide = smoothstep(-width - 0.025, -width + 0.015, point.y - lapCenter.y);
    float edge = 1.0 - smoothstep(width * 0.78, width, lateral);
    point.y += max(0.0, lapCenter.y + shell - point.y) * upperSide * edge * lapPanel * weight;
  }
  float along = clamp(dot(point - hip, thigh) / max(dot(thigh, thigh), 0.0001), 0.0, 1.0);
  vec3 fromThigh = point - (hip + thigh * along);
  float radius = mix(0.149, 0.098, along);
  float distance = length(fromThigh);
  if (distance >= radius) return point;
  vec3 outwards = distance > 0.0001 ? fromThigh / distance : vec3(0.0, 1.0, 0.0);
  return point + outwards * (radius - distance) * weight;
}

vec3 drapeOverCushion(vec3 point, float weight, float lapPanel) {
  if (point.x <= lunaBenchBounds.x || point.x >= lunaBenchBounds.y ||
      point.z <= lunaBenchBounds.z || point.z >= lunaBenchBounds.w ||
      point.y >= lunaBenchHeight + 0.012) return point;
  float up = lunaBenchHeight + 0.012 - point.y;
  float front = lunaBenchBounds.w + 0.014 - point.z;
  float back = point.z - lunaBenchBounds.z + 0.014;
  float right = lunaBenchBounds.y + 0.014 - point.x;
  float left = point.x - lunaBenchBounds.x + 0.014;
  float rim = min(min(front, back), min(left, right));
  // Keep cloth on the cushion, with the loose hem spilling over the closest edge.
  if (up < rim || up < 0.038) point.y += up * weight;
  else if (rim == left) point.x -= left * weight;
  else if (rim == right) point.x += right * weight;
  else if (front < back || lapPanel > 0.6) point.z += front * weight;
  else point.z -= back * weight;
  return point;
}
`;

const deformCloth = /* glsl */ `
#include <skinning_vertex>
if (lunaCloth.x > 0.01 && lunaSeatBend > 0.0) {
  vec3 clothPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;
  float strength = smoothstep(0.04, 0.48, lunaCloth.x) * lunaSeatBend;
  float lap = smoothstep(0.04, 0.55, lunaCloth.y);
  clothPoint = keepAboveThigh(clothPoint, lunaLeftHip, lunaLeftKnee, strength, lap);
  clothPoint = keepAboveThigh(clothPoint, lunaRightHip, lunaRightKnee, strength, lap);
  clothPoint = drapeOverCushion(clothPoint, smoothstep(0.012, 0.16, lunaCloth.x) * lunaSeatBend, lap);
  transformed = (inverse(modelMatrix) * vec4(clothPoint, 1.0)).xyz;
}
`;

export function prepareClothContact(vrm: VRM, sandbox: boolean) {
  const bones = (["leftUpperLeg", "leftLowerLeg", "rightUpperLeg", "rightLowerLeg"] as const).map(
    (name) => vrm.humanoid.getNormalizedBoneNode(name),
  );
  const bench = sandboxBench;
  const uniforms = {
    lunaSeatBend: { value: 0 },
    lunaBenchBounds: {
      value: sandbox
        ? new Vector4(
            bench.x - bench.width / 2,
            bench.x + bench.width / 2,
            bench.z - bench.depth / 2,
            bench.front,
          )
        : new Vector4(),
    },
    lunaBenchHeight: { value: bench.height },
    lunaLeftHip: { value: new Vector3() },
    lunaLeftKnee: { value: new Vector3() },
    lunaRightHip: { value: new Vector3() },
    lunaRightKnee: { value: new Vector3() },
  };
  const limbPositions = [
    uniforms.lunaLeftHip,
    uniforms.lunaLeftKnee,
    uniforms.lunaRightHip,
    uniforms.lunaRightKnee,
  ];
  const materials = new Set<Material>();
  const avatarMaterials = new Set<Material>();
  vrm.scene.traverse((node) => {
    if (!(node instanceof SkinnedMesh)) return;
    const nodeMaterials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of nodeMaterials) avatarMaterials.add(material);
    const { geometry, skeleton } = node;
    const indices = geometry.getAttribute("skinIndex");
    const weights = geometry.getAttribute("skinWeight");
    if (!indices || !weights) return;
    const ownership = skeleton.bones.map((bone) => {
      if (/_SkirtFront|_CoatSkirtFront/.test(bone.name)) return 2;
      return /_(?:Coat)?Skirt/.test(bone.name) ? 1 : 0;
    });
    if (!ownership.some(Boolean)) return;
    const mask = new Float32Array(indices.count * 2);
    for (let vertex = 0; vertex < indices.count; vertex++) {
      for (let influence = 0; influence < 4; influence++) {
        const kind = ownership[indices.getComponent(vertex, influence)];
        if (!kind) continue;
        const weight = weights.getComponent(vertex, influence);
        mask[vertex * 2] += weight;
        if (kind === 2) mask[vertex * 2 + 1] += weight;
      }
    }
    geometry.setAttribute("lunaCloth", new Float32BufferAttribute(mask, 2));
    for (const material of nodeMaterials) {
      if (/(?:Onepiece|Tops).*CLOTH/i.test(material.name)) materials.add(material);
    }
  });
  const bounds = sandboxBenchParts.map(({ center, size }) => {
    const point = new Vector3(center[0], center[1], center[2]);
    const half = new Vector3(size[0], size[1], size[2]).multiplyScalar(0.5);
    return { min: point.clone().sub(half), max: point.add(half) };
  });
  const benchUniforms = {
    lunaBenchMin: { value: bounds.map(({ min }) => min) },
    lunaBenchMax: { value: bounds.map(({ max }) => max) },
  };
  for (const material of sandbox ? avatarMaterials : materials) {
    const cloth = materials.has(material) && bones.every(Boolean);
    if (!sandbox && !cloth) continue;
    const priorCompile = material.onBeforeCompile.bind(material);
    const priorKey = material.customProgramCacheKey.bind(material);
    material.customProgramCacheKey = () => `${priorKey()}:lunaContact:${cloth}:${sandbox}`;
    material.onBeforeCompile = (shader, renderer) => {
      priorCompile(shader, renderer);
      if (cloth) {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${collisionFunctions}`)
          .replace("#include <skinning_vertex>", deformCloth);
      }
      if (sandbox) {
        // A triangle can cut across solid furniture even when its vertices
        // are outside. Use the rendered bench's exact volumes at pixel level.
        Object.assign(shader.uniforms, benchUniforms);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nvarying vec3 lunaAvatarWorld;")
          .replace(
            "#include <project_vertex>",
            "lunaAvatarWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>",
          );
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", `#include <common>\n${benchClip}`)
          .replace("#include <clipping_planes_fragment>", discardInsideBench);
      }
    };
    material.needsUpdate = true;
  }
  return (amount: number) => {
    uniforms.lunaSeatBend.value = amount;
    if (amount > 0)
      bones.forEach((bone, index) => bone?.getWorldPosition(limbPositions[index].value));
  };
}
