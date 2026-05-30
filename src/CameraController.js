import * as THREE from 'three';

export class CameraController {
  constructor(camera, canvas) {
    this.camera = camera;
    this.canvas = canvas;
    this.target = new THREE.Vector3();
    this.currentPos = new THREE.Vector3(0, 12, -22);

    this.offsetBehind = 8.5;
    this.offsetUp = 3.2;
    this.lerpFactor = 0.07;

    // Camera Intro state
    this.isIntroActive = false;
    this.introProgress = 0;

    // Mouse Drag Camera state
    this.mouseTheta = Math.PI; // Starts directly behind
    this.mousePhi = 1.32;      // Starts slightly elevated
    this.isDragging = false;
    this.previousMousePosition = { x: 0, y: 0 };
    this.resetTimer = 0;
    this.resetDelay = 180; // ~3.0s of inactivity at 60fps before camera centers

    this.camera.position.copy(this.currentPos);
    this.bindMouseEvents();
  }

  bindMouseEvents() {
    if (!this.canvas) return;

    // Indicate that the canvas is draggable
    this.canvas.style.cursor = 'grab';

    this.canvas.addEventListener('mousedown', (e) => {
      // Trigger dragging on left click
      if (e.button === 0) {
        this.isDragging = true;
        this.previousMousePosition = { x: e.clientX, y: e.clientY };
        this.resetTimer = 0;
        document.body.style.cursor = 'grabbing';
        e.preventDefault(); // Prevent text selection and default dragging
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        const deltaX = e.clientX - this.previousMousePosition.x;
        const deltaY = e.clientY - this.previousMousePosition.y;

        // Sensitivities
        this.mouseTheta += deltaX * 0.007;
        // Restrict vertical look to prevent going underground or overhead flip
        this.mousePhi = Math.max(0.68, Math.min(Math.PI / 2 - 0.05, this.mousePhi + deltaY * 0.007));

        this.previousMousePosition = { x: e.clientX, y: e.clientY };
        this.resetTimer = 0;
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.isDragging) {
        this.isDragging = false;
        document.body.style.cursor = 'default';
        if (this.canvas) this.canvas.style.cursor = 'grab';
      }
    });
  }

  startIntroGlide(vehiclePosition) {
    this.isIntroActive = true;
    this.introProgress = 0;
    
    // Position camera far above and to the side for a dramatic cinematic sweeping drop
    this.currentPos.set(
      vehiclePosition.x + 12,
      vehiclePosition.y + 15,
      vehiclePosition.z - 24
    );
    this.camera.position.copy(this.currentPos);
  }

  update(vehiclePosition, vehicleQuaternion, speed = 0, isBoosting = false) {
    let activeBehind = this.offsetBehind;
    let activeUp = this.offsetUp;

    if (this.isIntroActive) {
      this.introProgress += 0.015; // Complete sweep in ~1 second
      if (this.introProgress >= 1.0) {
        this.isIntroActive = false;
      }

      // Ease out cubic
      const ease = 1 - Math.pow(1 - this.introProgress, 3);
      activeBehind = THREE.MathUtils.lerp(22, this.offsetBehind, ease);
      activeUp = THREE.MathUtils.lerp(12, this.offsetUp, ease);
    }

    // Auto-reset camera behind car after mouse inactivity, but only when driving
    if (!this.isDragging) {
      if (speed > 2.0) {
        this.resetTimer++;
        if (this.resetTimer > this.resetDelay) {
          this.mouseTheta = THREE.MathUtils.lerp(this.mouseTheta, Math.PI, 0.045);
          this.mousePhi = THREE.MathUtils.lerp(this.mousePhi, 1.32, 0.045);
        }
      } else {
        // Clear timer when stationary to prevent immediate snapping when starting to drive
        this.resetTimer = 0;
      }
    }

    // Compute camera offset in spherical coordinates relative to vehicle orientation
    const radius = activeBehind;
    const hAngle = this.mouseTheta;
    const vAngle = this.mousePhi;

    const localOffset = new THREE.Vector3(
      radius * Math.sin(vAngle) * Math.sin(hAngle),
      radius * Math.cos(vAngle),
      radius * Math.sin(vAngle) * Math.cos(hAngle)
    );

    // Transform local offset to world space using the car's quaternion
    localOffset.applyQuaternion(
      new THREE.Quaternion(
        vehicleQuaternion.x,
        vehicleQuaternion.y,
        vehicleQuaternion.z,
        vehicleQuaternion.w
      )
    );

    const idealTarget = new THREE.Vector3().copy(vehiclePosition).add(localOffset);

    this.currentPos.lerp(idealTarget, this.lerpFactor);
    this.camera.position.copy(this.currentPos);

    // Look at target points slightly ahead of the hood
    this.target.set(
      vehiclePosition.x,
      vehiclePosition.y + 0.8,
      vehiclePosition.z
    );

    // Apply speed-dependent dynamic Field of View zoom (FOV)
    const speedRatio = Math.min(speed / 40.0, 1.0); // Normalizes up to 144kmh
    const baseFov = 60;
    const maxFovIncrease = 18;
    const targetFov = baseFov + speedRatio * maxFovIncrease;

    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 0.08);
    this.camera.updateProjectionMatrix();

    // Subtle shaking effect when burning Nitro boost
    if (isBoosting && speed > 5.0) {
      const shakeAmt = 0.04 * (speedRatio);
      this.camera.position.x += (Math.random() - 0.5) * shakeAmt;
      this.camera.position.y += (Math.random() - 0.5) * shakeAmt;
      this.camera.position.z += (Math.random() - 0.5) * shakeAmt;
    }

    this.camera.lookAt(this.target);
  }
}
