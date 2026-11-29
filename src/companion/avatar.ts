import * as THREE from "three";
import type { VRM } from "@pixiv/three-vrm";
import { prepareSkirt } from "./skirt";
import { createMotion, type Travel } from "./motion";
import { sandboxBenchParts, stageFloor } from "./stage";
import type { MotionAction, PerformanceCue } from "./performance";
import type { Visemes } from "./voice";

const uhdWidth = 2160;
const uhdHeight = 3840;
const fastestFrame = 1000 / 240;
const frameTolerance = 0.55;
const springStep = 1 / 60;

export function mountAvatar(canvas: HTMLCanvasElement, desktop: boolean, embedded = false) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0, 0);
  const gl = renderer.getContext();
  const maxBufferSize = Math.min(
    renderer.capabilities.maxTextureSize,
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
  );
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const fill = new THREE.HemisphereLight(0xffecff, 0x7866a0, 0.95);
  scene.add(fill);
  const key = new THREE.DirectionalLight(0xffe7d0, 1.35);
  key.position.set(-3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xac8fff, 0.35);
  rim.position.set(2, 3, -3);
  scene.add(rim);

  const importedModel = new THREE.Group();
  scene.add(importedModel);
  const floor = embedded ? new THREE.GridHelper(2.45, 12, 0x5b7040, 0x37482a) : undefined;
  const shadow = embedded
    ? new THREE.Mesh(
        new THREE.CircleGeometry(0.43, 32),
        new THREE.MeshBasicMaterial({
          color: 0x020403,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      )
    : undefined;
  const bench = embedded ? new THREE.Group() : undefined;
  if (bench) {
    const upholstery = new THREE.MeshStandardMaterial({ color: 0x495239, roughness: 0.85 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x283023, roughness: 0.65 });
    sandboxBenchParts.forEach(({ center, size }, index) => {
      const part = new THREE.Mesh(
        new THREE.BoxGeometry(size[0], size[1], size[2]),
        index === 0 ? upholstery : steel,
      );
      part.position.set(center[0], center[1], center[2]);
      bench.add(part);
    });
    scene.add(bench);
  }
  if (floor && shadow) {
    floor.position.y = stageFloor - 0.025;
    shadow.position.y = stageFloor - 0.02;
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.15, 0.75, 1);
    shadow.visible = false;
    scene.add(floor, shadow);
  }
  let vrm: VRM | undefined;
  let motion: ReturnType<typeof createMotion> | undefined;
  let disposeModel: ((object: THREE.Object3D) => void) | undefined;
  let loadVersion = 0;
  let closeUp = false;
  let readVoice: () => Visemes | undefined = () => undefined;
  let attention = "ready";
  let reportMotionFps: ((fps: number) => void) | undefined;
  let frame = 0;
  let previous = 0;
  let lastTick = 0;
  let nextFrameAt = 0;
  let refreshPeriod = 1000 / 60;
  let viewportWidth = 0;
  let viewportHeight = 0;
  let motionDensity = 1.5;
  let moving = false;
  let sampleStartedAt = 0;
  let sampleFrames = 0;
  let slowFrames = 0;
  let renderedFrames = 0;
  let needsRender = true;
  let animateUntil = 0;
  let springTime = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function resetModel() {
    loadVersion++;
    if (vrm) {
      importedModel.remove(vrm.scene);
      disposeModel?.(vrm.scene);
      vrm = undefined;
      motion = undefined;
      if (shadow) shadow.visible = false;
    }
    needsRender = true;
  }

  function updateCameraPosition() {
    const targetHeight = closeUp ? 1.8 + importedModel.position.y : embedded ? 1.19 : 1.34;
    camera.position.set(0.12, targetHeight + (embedded ? 0.78 : 0.09), 6);
    camera.lookAt(0, targetHeight, 0);
  }

  function frameCamera(ratio: number) {
    const halfHeight = closeUp
      ? Math.max(0.78, 0.54 / ratio)
      : embedded
        ? Math.max(1.46, 1.02 / ratio)
        : Math.max(1.34, 0.91 / ratio);
    camera.left = -halfHeight * ratio;
    camera.right = halfHeight * ratio;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.near = 0.1;
    camera.far = 20;
    camera.updateProjectionMatrix();
    updateCameraPosition();
  }

  function applyRenderSize() {
    if (!viewportWidth || !viewportHeight) return;
    const longestEdge = Math.max(viewportWidth, viewportHeight);
    const displayScale = window.devicePixelRatio;
    const stillScale = embedded
      ? displayScale * 1.5
      : Math.max(uhdHeight / longestEdge, displayScale);
    const renderScale = Math.min(
      moving ? Math.min(stillScale, displayScale * motionDensity) : stillScale,
      maxBufferSize / longestEdge,
    );
    const width = Math.round(viewportWidth * renderScale);
    const height = Math.round(viewportHeight * renderScale);
    if (canvas.width !== width || canvas.height !== height) {
      renderer.setDrawingBufferSize(width, height, 1);
    }
  }

  function resize() {
    viewportWidth = canvas.clientWidth;
    viewportHeight = canvas.clientHeight;
    if (!viewportWidth || !viewportHeight) return;
    frameCamera(viewportWidth / viewportHeight);
    applyRenderSize();
    needsRender = true;
  }

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (document.hidden) {
      lastTick = 0;
      return;
    }
    const tickDuration = lastTick ? now - lastTick : refreshPeriod;
    lastTick = now;
    const speaking = readVoice();
    if (speaking) animateUntil = Math.max(animateUntil, now + 350);
    const active = Boolean(vrm) && (now <= animateUntil || Boolean(motion?.active(now)));

    if (!active && tickDuration < 40) {
      refreshPeriod += (Math.max(tickDuration, fastestFrame) - refreshPeriod) * 0.12;
    }
    const motionChanged = moving !== active;
    if (motionChanged) {
      moving = active;
      sampleStartedAt = now;
      sampleFrames = 0;
      slowFrames = 0;
      renderedFrames = 0;
      applyRenderSize();
      needsRender = true;
    }
    if (active) {
      sampleFrames++;
      if (tickDuration > refreshPeriod * 1.35) slowFrames++;
      if (now - sampleStartedAt >= 300) {
        if (renderedFrames > 0) {
          reportMotionFps?.(
            Math.min(240, Math.round((renderedFrames * 1000) / (now - sampleStartedAt))),
          );
        }
        const oldDensity = motionDensity;
        if (slowFrames > sampleFrames * 0.2) motionDensity = Math.max(1, motionDensity * 0.8);
        else if (slowFrames <= sampleFrames * 0.02)
          motionDensity = Math.min(2.5, motionDensity * 1.1);
        if (oldDensity !== motionDensity) applyRenderSize();
        sampleStartedAt = now;
        sampleFrames = 0;
        slowFrames = 0;
        renderedFrames = 0;
      }
    }
    if (!needsRender && (!vrm || (!active && now - previous < 46))) return;
    // Keep the deadline's phase so small rAF timestamp variations on 240 Hz
    // displays don't cause an entire refresh interval to be skipped.
    if (now + frameTolerance < nextFrameAt) return;
    nextFrameAt += (Math.floor(Math.max(0, now - nextFrameAt) / fastestFrame) + 1) * fastestFrame;
    const elapsed = now - previous;
    const delta = (previous && !motionChanged ? Math.min(elapsed, 100) : refreshPeriod) / 1000;
    previous = now;
    if (active) renderedFrames++;
    needsRender = false;
    if (vrm) {
      motion?.update(now, delta, speaking, reduced.matches);
      if (shadow) {
        shadow.position.x = importedModel.position.x;
        shadow.position.z = importedModel.position.z;
        shadow.material.opacity = 0.45 - Math.min(0.22, Math.max(0, importedModel.position.y));
      }
      importedModel.updateWorldMatrix(true, false);
      springTime += Math.min(delta, 0.05);
      const step = springTime >= springStep ? springStep : 0;
      vrm.update(step);
      springTime -= step;
      while (springTime >= springStep) {
        vrm.springBoneManager?.update(springStep);
        springTime -= springStep;
      }
    }
    if (closeUp) updateCameraPosition();
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  frame = requestAnimationFrame(draw);

  return {
    play(action: MotionAction, path?: Travel, direction?: number, extent?: number) {
      motion?.play(action, path, direction, extent);
    },
    desktopSeatFraction() {
      if (!motion) return undefined;
      camera.updateMatrixWorld();
      const point = motion.desktopSeatPoint(new THREE.Vector3()).project(camera);
      return (1 - point.y) / 2;
    },
    react(cue: PerformanceCue, reply?: string, seconds?: number) {
      motion?.react(cue, reply, seconds);
    },
    setAttention(state: string) {
      attention = state;
      motion?.setAttention(state);
      animateUntil = performance.now() + 400;
    },
    setVoiceMeter(reader: () => Visemes | undefined) {
      readVoice = reader;
    },
    setMotionFpsReporter(report: (fps: number) => void) {
      reportMotionFps = report;
    },
    setCloseUp(enabled: boolean) {
      closeUp = enabled;
      frameCamera(viewportWidth / viewportHeight);
      needsRender = true;
    },
    capturePng(): Promise<Blob> {
      if (maxBufferSize < uhdHeight) {
        return Promise.reject(new Error("This graphics device can't render a 4K capture."));
      }
      const background = scene.background;
      try {
        scene.background = new THREE.Color(0x241b33);
        frameCamera(uhdWidth / uhdHeight);
        renderer.setDrawingBufferSize(uhdWidth, uhdHeight, 1);
        renderer.render(scene, camera);
        return new Promise((resolve, reject) =>
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error("Luna couldn't save the 4K preview."));
          }, "image/png"),
        );
      } finally {
        scene.background = background;
        resize();
        renderer.render(scene, camera);
      }
    },
    setVisible(visible: boolean) {
      cancelAnimationFrame(frame);
      if (visible) {
        previous = 0;
        lastTick = 0;
        nextFrameAt = 0;
        needsRender = true;
        frame = requestAnimationFrame(draw);
      }
    },
    resetModel,
    async loadModel(file: File) {
      const version = ++loadVersion;
      const [{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([
        import("three/addons/loaders/GLTFLoader.js"),
        import("@pixiv/three-vrm"),
      ]);
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((url) => {
        if (/^(blob:|data:)/.test(url)) return url;
        throw new Error("VRM models must contain their own textures and geometry.");
      });
      const loader = new GLTFLoader(manager).register((parser) => new VRMLoaderPlugin(parser));
      const gltf = await loader.parseAsync(await file.arrayBuffer(), "");
      const next = gltf.userData.vrm as VRM | undefined;
      if (!next || version !== loadVersion) {
        VRMUtils.deepDispose(gltf.scene);
        if (!next) throw new Error("Choose a rigged VRM model.");
        return false;
      }
      const filtered = new Set<THREE.Texture>();
      const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
      next.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          const values: unknown[] = Object.values(material);
          if (material instanceof THREE.ShaderMaterial) {
            values.push(...Object.values(material.uniforms).map((uniform) => uniform.value));
          }
          for (const texture of values) {
            if (!(texture instanceof THREE.Texture) || filtered.has(texture)) continue;
            if (
              texture instanceof THREE.CompressedTexture ||
              texture.minFilter !== THREE.LinearFilter
            )
              continue;
            texture.minFilter = THREE.LinearMipmapLinearFilter;
            texture.generateMipmaps = true;
            texture.anisotropy = anisotropy;
            texture.needsUpdate = true;
            filtered.add(texture);
          }
        }
      });
      VRMUtils.rotateVRM0(next);
      next.scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(next.scene);
      const center = bounds.getCenter(new THREE.Vector3());
      const height = bounds.max.y - bounds.min.y;
      if (!Number.isFinite(height) || height <= 0) {
        VRMUtils.deepDispose(next.scene);
        throw new Error("This VRM has no visible character.");
      }
      const scale = 2.45 / height;
      next.scene.scale.setScalar(scale);
      next.scene.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      resetModel();
      importedModel.position.set(0, 0, 0);
      importedModel.rotation.set(0, 0, 0);
      importedModel.add(next.scene);
      motion = createMotion(next, importedModel, prepareSkirt(next, embedded), embedded);
      motion.setAttention(attention);
      motion.setNative(desktop);
      importedModel.updateMatrixWorld(true);
      const head = next.humanoid.getRawBoneNode("head");
      const springs = next.springBoneManager;
      for (const joint of [...(springs?.joints ?? [])]) {
        if (head && /Hair|CatEar/i.test(joint.bone.name)) {
          joint.center = head;
          joint.settings.dragForce = Math.max(0.58, joint.settings.dragForce);
        } else if (/^J_Sec_[LR]_Bust/i.test(joint.bone.name)) {
          springs?.deleteJoint(joint);
        } else if (joint.bone.parent && /CoatSkirt/i.test(joint.bone.name)) {
          joint.center = joint.bone.parent;
          joint.settings.dragForce = Math.max(0.48, joint.settings.dragForce);
        } else if (!joint.center) {
          joint.center = importedModel;
        }
      }
      springs?.setInitState();
      springTime = 0;
      vrm = next;
      if (shadow) shadow.visible = true;
      disposeModel = VRMUtils.deepDispose;
      animateUntil = performance.now() + 1250;
      return true;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resetModel();
      floor?.dispose();
      shadow?.geometry.dispose();
      shadow?.material.dispose();
      const materials = new Set<THREE.Material>();
      bench?.traverse((part) => {
        if (part instanceof THREE.Mesh) {
          part.geometry.dispose();
          materials.add(part.material);
        }
      });
      for (const material of materials) material.dispose();
      renderer.dispose();
    },
  };
}
