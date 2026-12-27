import { $T, A5, As, At, DG, DM, DT, Ec, Es, FQ, GP, GrA, HT, Ht, Ji, LT, Lr, Ls, MT, Mi, Nm, Oi, P3A, Pb, Ps, Qg, QrA, Qt, Qu, SM, ST, Sa, Sm, UP, VT, YT, a5, an, ao, bM, bT, ci, drA, du, e5, fp, gn, hE, hrA, hs, i5, iP, jrA, lU, lg, mf, mp, oe, oo, pg, pl, pm, qT, qb, qe, tt, uA, ue, ui, us, vrA, wM, wp, xE, xQ, yM, yT, ya, yg, yt, zrA } from '../../vendor/three/warmth-r186.mjs';
import { renderWhileVisible } from './runtime.mjs';

// Existing map and room views share the same React, router, storage and API instance.
// Controls and effects include three.js r186 addons (MIT, ../../vendor/three/LICENSE).
export function createScenes({ A_A, Bp, Ct, Fb, GJA, IV, M, Mb, MoA, NoA, PsA, QG, Sb, Sc, To, WC, Xh, ag, cV, e_A, gG, gQ, gT, i_A, koA, lV, n_A, o, oA, o_A, rn, ry, s_A, homeBase }) {
const Iz = { type: "change" }, o5 = { type: "start" }, XrA = { type: "end" }, Oy = new xQ(), cz = new lg(), GzA = Math.cos(70 * YT.DEG2RAD), Rn = new uA(), Ba = 2 * Math.PI, fi = { NONE: -1, ROTATE: 0, DOLLY: 1, PAN: 2, TOUCH_ROTATE: 3, TOUCH_PAN: 4, TOUCH_DOLLY_PAN: 5, TOUCH_DOLLY_ROTATE: 6 }, iF = 1e-6;
class $rA extends P3A {
  constructor(A, t = null) {
    super(A, t), this.state = fi.NONE, this.target = new uA(), this.cursor = new uA(), this.minDistance = 0, this.maxDistance = 1 / 0, this.minZoom = 0, this.maxZoom = 1 / 0, this.minTargetRadius = 0, this.maxTargetRadius = 1 / 0, this.minPolarAngle = 0, this.maxPolarAngle = Math.PI, this.minAzimuthAngle = -1 / 0, this.maxAzimuthAngle = 1 / 0, this.enableDamping = false, this.dampingFactor = 0.05, this.enableZoom = true, this.zoomSpeed = 1, this.enableRotate = true, this.rotateSpeed = 1, this.keyRotateSpeed = 1, this.enablePan = true, this.panSpeed = 1, this.screenSpacePanning = true, this.keyPanSpeed = 7, this.zoomToCursor = false, this.autoRotate = false, this.autoRotateSpeed = 2, this.keys = { LEFT: "ArrowLeft", UP: "ArrowUp", RIGHT: "ArrowRight", BOTTOM: "ArrowDown" }, this.mouseButtons = { LEFT: xE.ROTATE, MIDDLE: xE.DOLLY, RIGHT: xE.PAN }, this.touches = { ONE: hE.ROTATE, TWO: hE.DOLLY_PAN }, this.target0 = this.target.clone(), this.position0 = this.object.position.clone(), this.zoom0 = this.object.zoom, this._cursorStyle = "auto", this._domElementKeyEvents = null, this._lastPosition = new uA(), this._lastQuaternion = new Sa(), this._lastTargetPosition = new uA(), this._quat = new Sa().setFromUnitVectors(A.up, new uA(0, 1, 0)), this._quatInverse = this._quat.clone().invert(), this._spherical = new GP(), this._sphericalDelta = new GP(), this._scale = 1, this._panOffset = new uA(), this._rotateStart = new oe(), this._rotateEnd = new oe(), this._rotateDelta = new oe(), this._panStart = new oe(), this._panEnd = new oe(), this._panDelta = new oe(), this._dollyStart = new oe(), this._dollyEnd = new oe(), this._dollyDelta = new oe(), this._dollyDirection = new uA(), this._mouse = new oe(), this._performCursorZoom = false, this._pointers = [], this._pointerPositions = {}, this._controlActive = false, this._onPointerMove = jzA.bind(this), this._onPointerDown = UzA.bind(this), this._onPointerUp = JzA.bind(this), this._onContextMenu = KzA.bind(this), this._onMouseWheel = OzA.bind(this), this._onKeyDown = HzA.bind(this), this._onTouchStart = _zA.bind(this), this._onTouchMove = WzA.bind(this), this._onMouseDown = YzA.bind(this), this._onMouseMove = TzA.bind(this), this._interceptControlDown = ZzA.bind(this), this._interceptControlUp = qzA.bind(this), this.domElement !== null && this.connect(this.domElement), this.update();
  }
  set cursorStyle(A) {
    this._cursorStyle = A, A === "grab" ? this.domElement.style.cursor = "grab" : this.domElement.style.cursor = "auto";
  }
  get cursorStyle() {
    return this._cursorStyle;
  }
  connect(A) {
    super.connect(A), this.domElement.addEventListener("pointerdown", this._onPointerDown), this.domElement.addEventListener("pointercancel", this._onPointerUp), this.domElement.addEventListener("contextmenu", this._onContextMenu), this.domElement.addEventListener("wheel", this._onMouseWheel, { passive: false }), this.domElement.getRootNode().addEventListener("keydown", this._interceptControlDown, { passive: true, capture: true }), this.domElement.style.touchAction = "none";
  }
  disconnect() {
    this.state = fi.NONE, this.domElement.removeEventListener("pointerdown", this._onPointerDown), this.domElement.ownerDocument.removeEventListener("pointermove", this._onPointerMove), this.domElement.ownerDocument.removeEventListener("pointerup", this._onPointerUp), this.domElement.removeEventListener("pointercancel", this._onPointerUp), this.domElement.removeEventListener("wheel", this._onMouseWheel), this.domElement.removeEventListener("contextmenu", this._onContextMenu), this.stopListenToKeyEvents();
    const A = this.domElement.getRootNode();
    A.removeEventListener("keydown", this._interceptControlDown, { capture: true }), A.removeEventListener("keyup", this._interceptControlUp, { capture: true }), this._controlActive = false, this._pointers.length = 0, this._pointerPositions = {}, this.domElement.style.touchAction = "", this.domElement.style.cursor = "auto";
  }
  dispose() {
    this.disconnect();
  }
  getPolarAngle() {
    return this._spherical.phi;
  }
  getAzimuthalAngle() {
    return this._spherical.theta;
  }
  getDistance() {
    return this.object.position.distanceTo(this.target);
  }
  listenToKeyEvents(A) {
    A.addEventListener("keydown", this._onKeyDown), this._domElementKeyEvents = A;
  }
  stopListenToKeyEvents() {
    this._domElementKeyEvents !== null && (this._domElementKeyEvents.removeEventListener("keydown", this._onKeyDown), this._domElementKeyEvents = null);
  }
  saveState() {
    this.target0.copy(this.target), this.position0.copy(this.object.position), this.zoom0 = this.object.zoom;
  }
  reset() {
    this.target.copy(this.target0), this.object.position.copy(this.position0), this.object.zoom = this.zoom0, this.object.updateProjectionMatrix(), this.dispatchEvent(Iz), this.update(), this.state = fi.NONE;
  }
  pan(A, t) {
    this._pan(A, t), this.update();
  }
  dollyIn(A) {
    this._dollyIn(A), this.update();
  }
  dollyOut(A) {
    this._dollyOut(A), this.update();
  }
  rotateLeft(A) {
    this._rotateLeft(A), this.update();
  }
  rotateUp(A) {
    this._rotateUp(A), this.update();
  }
  update(A = null) {
    const t = this.object.position;
    Rn.copy(t).sub(this.target), Rn.applyQuaternion(this._quat), this._spherical.setFromVector3(Rn), this.autoRotate && this.state === fi.NONE && this._rotateLeft(this._getAutoRotationAngle(A)), this.enableDamping ? (this._spherical.theta += this._sphericalDelta.theta * this.dampingFactor, this._spherical.phi += this._sphericalDelta.phi * this.dampingFactor) : (this._spherical.theta += this._sphericalDelta.theta, this._spherical.phi += this._sphericalDelta.phi);
    let i = this.minAzimuthAngle, n = this.maxAzimuthAngle;
    isFinite(i) && isFinite(n) && (i < -Math.PI ? i += Ba : i > Math.PI && (i -= Ba), n < -Math.PI ? n += Ba : n > Math.PI && (n -= Ba), i <= n ? this._spherical.theta = Math.max(i, Math.min(n, this._spherical.theta)) : this._spherical.theta = this._spherical.theta > (i + n) / 2 ? Math.max(i, this._spherical.theta) : Math.min(n, this._spherical.theta)), this._spherical.phi = Math.max(this.minPolarAngle, Math.min(this.maxPolarAngle, this._spherical.phi)), this._spherical.makeSafe(), this.enableDamping === true ? this.target.addScaledVector(this._panOffset, this.dampingFactor) : this.target.add(this._panOffset), this.target.sub(this.cursor), this.target.clampLength(this.minTargetRadius, this.maxTargetRadius), this.target.add(this.cursor);
    let s = false;
    if (this.zoomToCursor && this._performCursorZoom || this.object.isOrthographicCamera) this._spherical.radius = this._clampDistance(this._spherical.radius);
    else {
      const a = this._spherical.radius;
      this._spherical.radius = this._clampDistance(this._spherical.radius * this._scale), s = a != this._spherical.radius;
    }
    if (Rn.setFromSpherical(this._spherical), Rn.applyQuaternion(this._quatInverse), t.copy(this.target).add(Rn), this.object.lookAt(this.target), this.enableDamping === true ? (this._sphericalDelta.theta *= 1 - this.dampingFactor, this._sphericalDelta.phi *= 1 - this.dampingFactor, this._panOffset.multiplyScalar(1 - this.dampingFactor)) : (this._sphericalDelta.set(0, 0, 0), this._panOffset.set(0, 0, 0)), this.zoomToCursor && this._performCursorZoom) {
      let a = null;
      if (this.object.isPerspectiveCamera) {
        const r = Rn.length();
        a = this._clampDistance(r * this._scale);
        const g = r - a;
        this.object.position.addScaledVector(this._dollyDirection, g), this.object.updateMatrixWorld(), s = !!g;
      } else if (this.object.isOrthographicCamera) {
        const r = new uA(this._mouse.x, this._mouse.y, 0);
        r.unproject(this.object);
        const g = this.object.zoom;
        this.object.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.object.zoom / this._scale)), this.object.updateProjectionMatrix(), s = g !== this.object.zoom;
        const I = new uA(this._mouse.x, this._mouse.y, 0);
        I.unproject(this.object), this.object.position.sub(I).add(r), this.object.updateMatrixWorld(), a = Rn.length();
      } else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."), this.zoomToCursor = false;
      a !== null && (this.screenSpacePanning ? this.target.set(0, 0, -1).transformDirection(this.object.matrix).multiplyScalar(a).add(this.object.position) : (Oy.origin.copy(this.object.position), Oy.direction.set(0, 0, -1).transformDirection(this.object.matrix), Math.abs(this.object.up.dot(Oy.direction)) < GzA ? this.object.lookAt(this.target) : (cz.setFromNormalAndCoplanarPoint(this.object.up, this.target), Oy.intersectPlane(cz, this.target))));
    } else if (this.object.isOrthographicCamera) {
      const a = this.object.zoom;
      this.object.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.object.zoom / this._scale)), a !== this.object.zoom && (this.object.updateProjectionMatrix(), s = true);
    }
    return this._scale = 1, this._performCursorZoom = false, s || this._lastPosition.distanceToSquared(this.object.position) > iF || 8 * (1 - this._lastQuaternion.dot(this.object.quaternion)) > iF || this._lastTargetPosition.distanceToSquared(this.target) > iF ? (this.dispatchEvent(Iz), this._lastPosition.copy(this.object.position), this._lastQuaternion.copy(this.object.quaternion), this._lastTargetPosition.copy(this.target), true) : false;
  }
  _getAutoRotationAngle(A) {
    return A !== null ? Ba / 60 * this.autoRotateSpeed * A : Ba / 60 / 60 * this.autoRotateSpeed;
  }
  _getZoomScale(A) {
    const t = Math.abs(A * 0.01);
    return Math.pow(0.95, this.zoomSpeed * t);
  }
  _rotateLeft(A) {
    this._sphericalDelta.theta -= A;
  }
  _rotateUp(A) {
    this._sphericalDelta.phi -= A;
  }
  _panLeft(A, t) {
    Rn.setFromMatrixColumn(t, 0), Rn.multiplyScalar(-A), this._panOffset.add(Rn);
  }
  _panUp(A, t) {
    this.screenSpacePanning === true ? Rn.setFromMatrixColumn(t, 1) : (Rn.setFromMatrixColumn(t, 0), Rn.crossVectors(this.object.up, Rn)), Rn.multiplyScalar(A), this._panOffset.add(Rn);
  }
  _pan(A, t) {
    const i = this.domElement;
    if (this.object.isPerspectiveCamera) {
      const n = this.object.position;
      Rn.copy(n).sub(this.target);
      let s = Rn.length();
      s *= Math.tan(this.object.fov / 2 * Math.PI / 180), this._panLeft(2 * A * s / i.clientHeight, this.object.matrix), this._panUp(2 * t * s / i.clientHeight, this.object.matrix);
    } else this.object.isOrthographicCamera ? (this._panLeft(A * (this.object.right - this.object.left) / this.object.zoom / i.clientWidth, this.object.matrix), this._panUp(t * (this.object.top - this.object.bottom) / this.object.zoom / i.clientHeight, this.object.matrix)) : (console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."), this.enablePan = false);
  }
  _dollyOut(A) {
    this.object.isPerspectiveCamera || this.object.isOrthographicCamera ? this._scale /= A : (console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."), this.enableZoom = false);
  }
  _dollyIn(A) {
    this.object.isPerspectiveCamera || this.object.isOrthographicCamera ? this._scale *= A : (console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."), this.enableZoom = false);
  }
  _updateZoomParameters(A, t) {
    if (!this.zoomToCursor) return;
    this._performCursorZoom = true;
    const i = this.domElement.getBoundingClientRect(), n = A - i.left, s = t - i.top, a = i.width, r = i.height;
    this._mouse.x = n / a * 2 - 1, this._mouse.y = -(s / r) * 2 + 1, this._dollyDirection.set(this._mouse.x, this._mouse.y, 1).unproject(this.object).sub(this.object.position).normalize();
  }
  _clampDistance(A) {
    return Math.max(this.minDistance, Math.min(this.maxDistance, A));
  }
  _handleMouseDownRotate(A) {
    this._rotateStart.set(A.clientX, A.clientY);
  }
  _handleMouseDownDolly(A) {
    this._updateZoomParameters(A.clientX, A.clientX), this._dollyStart.set(A.clientX, A.clientY);
  }
  _handleMouseDownPan(A) {
    this._panStart.set(A.clientX, A.clientY);
  }
  _handleMouseMoveRotate(A) {
    this._rotateEnd.set(A.clientX, A.clientY), this._rotateDelta.subVectors(this._rotateEnd, this._rotateStart).multiplyScalar(this.rotateSpeed);
    const t = this.domElement;
    this._rotateLeft(Ba * this._rotateDelta.x / t.clientHeight), this._rotateUp(Ba * this._rotateDelta.y / t.clientHeight), this._rotateStart.copy(this._rotateEnd), this.update();
  }
  _handleMouseMoveDolly(A) {
    this._dollyEnd.set(A.clientX, A.clientY), this._dollyDelta.subVectors(this._dollyEnd, this._dollyStart), this._dollyDelta.y > 0 ? this._dollyOut(this._getZoomScale(this._dollyDelta.y)) : this._dollyDelta.y < 0 && this._dollyIn(this._getZoomScale(this._dollyDelta.y)), this._dollyStart.copy(this._dollyEnd), this.update();
  }
  _handleMouseMovePan(A) {
    this._panEnd.set(A.clientX, A.clientY), this._panDelta.subVectors(this._panEnd, this._panStart).multiplyScalar(this.panSpeed), this._pan(this._panDelta.x, this._panDelta.y), this._panStart.copy(this._panEnd), this.update();
  }
  _handleMouseWheel(A) {
    this._updateZoomParameters(A.clientX, A.clientY), A.deltaY < 0 ? this._dollyIn(this._getZoomScale(A.deltaY)) : A.deltaY > 0 && this._dollyOut(this._getZoomScale(A.deltaY)), this.update();
  }
  _handleKeyDown(A) {
    let t = false;
    switch (A.code) {
      case this.keys.UP:
        A.ctrlKey || A.metaKey || A.shiftKey ? this.enableRotate && this._rotateUp(Ba * this.keyRotateSpeed / this.domElement.clientHeight) : this.enablePan && this._pan(0, this.keyPanSpeed), t = true;
        break;
      case this.keys.BOTTOM:
        A.ctrlKey || A.metaKey || A.shiftKey ? this.enableRotate && this._rotateUp(-Ba * this.keyRotateSpeed / this.domElement.clientHeight) : this.enablePan && this._pan(0, -this.keyPanSpeed), t = true;
        break;
      case this.keys.LEFT:
        A.ctrlKey || A.metaKey || A.shiftKey ? this.enableRotate && this._rotateLeft(Ba * this.keyRotateSpeed / this.domElement.clientHeight) : this.enablePan && this._pan(this.keyPanSpeed, 0), t = true;
        break;
      case this.keys.RIGHT:
        A.ctrlKey || A.metaKey || A.shiftKey ? this.enableRotate && this._rotateLeft(-Ba * this.keyRotateSpeed / this.domElement.clientHeight) : this.enablePan && this._pan(-this.keyPanSpeed, 0), t = true;
        break;
    }
    t && (A.preventDefault(), this.update());
  }
  _handleTouchStartRotate(A) {
    if (this._pointers.length === 1) this._rotateStart.set(A.pageX, A.pageY);
    else {
      const t = this._getSecondPointerPosition(A), i = 0.5 * (A.pageX + t.x), n = 0.5 * (A.pageY + t.y);
      this._rotateStart.set(i, n);
    }
  }
  _handleTouchStartPan(A) {
    if (this._pointers.length === 1) this._panStart.set(A.pageX, A.pageY);
    else {
      const t = this._getSecondPointerPosition(A), i = 0.5 * (A.pageX + t.x), n = 0.5 * (A.pageY + t.y);
      this._panStart.set(i, n);
    }
  }
  _handleTouchStartDolly(A) {
    const t = this._getSecondPointerPosition(A), i = A.pageX - t.x, n = A.pageY - t.y, s = Math.sqrt(i * i + n * n);
    this._dollyStart.set(0, s);
  }
  _handleTouchStartDollyPan(A) {
    this.enableZoom && this._handleTouchStartDolly(A), this.enablePan && this._handleTouchStartPan(A);
  }
  _handleTouchStartDollyRotate(A) {
    this.enableZoom && this._handleTouchStartDolly(A), this.enableRotate && this._handleTouchStartRotate(A);
  }
  _handleTouchMoveRotate(A) {
    if (this._pointers.length == 1) this._rotateEnd.set(A.pageX, A.pageY);
    else {
      const i = this._getSecondPointerPosition(A), n = 0.5 * (A.pageX + i.x), s = 0.5 * (A.pageY + i.y);
      this._rotateEnd.set(n, s);
    }
    this._rotateDelta.subVectors(this._rotateEnd, this._rotateStart).multiplyScalar(this.rotateSpeed);
    const t = this.domElement;
    this._rotateLeft(Ba * this._rotateDelta.x / t.clientHeight), this._rotateUp(Ba * this._rotateDelta.y / t.clientHeight), this._rotateStart.copy(this._rotateEnd);
  }
  _handleTouchMovePan(A) {
    if (this._pointers.length === 1) this._panEnd.set(A.pageX, A.pageY);
    else {
      const t = this._getSecondPointerPosition(A), i = 0.5 * (A.pageX + t.x), n = 0.5 * (A.pageY + t.y);
      this._panEnd.set(i, n);
    }
    this._panDelta.subVectors(this._panEnd, this._panStart).multiplyScalar(this.panSpeed), this._pan(this._panDelta.x, this._panDelta.y), this._panStart.copy(this._panEnd);
  }
  _handleTouchMoveDolly(A) {
    const t = this._getSecondPointerPosition(A), i = A.pageX - t.x, n = A.pageY - t.y, s = Math.sqrt(i * i + n * n);
    this._dollyEnd.set(0, s), this._dollyDelta.set(0, Math.pow(this._dollyEnd.y / this._dollyStart.y, this.zoomSpeed)), this._dollyOut(this._dollyDelta.y), this._dollyStart.copy(this._dollyEnd);
    const a = (A.pageX + t.x) * 0.5, r = (A.pageY + t.y) * 0.5;
    this._updateZoomParameters(a, r);
  }
  _handleTouchMoveDollyPan(A) {
    this.enableZoom && this._handleTouchMoveDolly(A), this.enablePan && this._handleTouchMovePan(A);
  }
  _handleTouchMoveDollyRotate(A) {
    this.enableZoom && this._handleTouchMoveDolly(A), this.enableRotate && this._handleTouchMoveRotate(A);
  }
  _addPointer(A) {
    this._pointers.push(A.pointerId);
  }
  _removePointer(A) {
    delete this._pointerPositions[A.pointerId];
    for (let t = 0; t < this._pointers.length; t++) if (this._pointers[t] == A.pointerId) {
      this._pointers.splice(t, 1);
      return;
    }
  }
  _isTrackingPointer(A) {
    for (let t = 0; t < this._pointers.length; t++) if (this._pointers[t] == A.pointerId) return true;
    return false;
  }
  _trackPointer(A) {
    let t = this._pointerPositions[A.pointerId];
    t === void 0 && (t = new oe(), this._pointerPositions[A.pointerId] = t), t.set(A.pageX, A.pageY);
  }
  _getSecondPointerPosition(A) {
    const t = A.pointerId === this._pointers[0] ? this._pointers[1] : this._pointers[0];
    return this._pointerPositions[t];
  }
  _customWheelEvent(A) {
    const t = A.deltaMode, i = { clientX: A.clientX, clientY: A.clientY, deltaY: A.deltaY };
    switch (t) {
      case 1:
        i.deltaY *= 16;
        break;
      case 2:
        i.deltaY *= 100;
        break;
    }
    return A.ctrlKey && !this._controlActive && (i.deltaY *= 10), i;
  }
}
function UzA(e) {
  this.enabled !== false && (this._pointers.length === 0 && (this.domElement.setPointerCapture(e.pointerId), this.domElement.ownerDocument.addEventListener("pointermove", this._onPointerMove), this.domElement.ownerDocument.addEventListener("pointerup", this._onPointerUp)), !this._isTrackingPointer(e) && (this._addPointer(e), e.pointerType === "touch" ? this._onTouchStart(e) : this._onMouseDown(e), this._cursorStyle === "grab" && (this.domElement.style.cursor = "grabbing")));
}
function jzA(e) {
  this.enabled !== false && (e.pointerType === "touch" ? this._onTouchMove(e) : this._onMouseMove(e));
}
function JzA(e) {
  switch (this._removePointer(e), this._pointers.length) {
    case 0:
      this.domElement.releasePointerCapture(e.pointerId), this.domElement.ownerDocument.removeEventListener("pointermove", this._onPointerMove), this.domElement.ownerDocument.removeEventListener("pointerup", this._onPointerUp), this.dispatchEvent(XrA), this.state = fi.NONE, this._cursorStyle === "grab" && (this.domElement.style.cursor = "grab");
      break;
    case 1:
      const A = this._pointers[0], t = this._pointerPositions[A];
      this._onTouchStart({ pointerId: A, pageX: t.x, pageY: t.y });
      break;
  }
}
function YzA(e) {
  let A;
  switch (e.button) {
    case 0:
      A = this.mouseButtons.LEFT;
      break;
    case 1:
      A = this.mouseButtons.MIDDLE;
      break;
    case 2:
      A = this.mouseButtons.RIGHT;
      break;
    default:
      A = -1;
  }
  switch (A) {
    case xE.DOLLY:
      if (this.enableZoom === false) return;
      this._handleMouseDownDolly(e), this.state = fi.DOLLY;
      break;
    case xE.ROTATE:
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        if (this.enablePan === false) return;
        this._handleMouseDownPan(e), this.state = fi.PAN;
      } else {
        if (this.enableRotate === false) return;
        this._handleMouseDownRotate(e), this.state = fi.ROTATE;
      }
      break;
    case xE.PAN:
      if (e.ctrlKey || e.metaKey || e.shiftKey) {
        if (this.enableRotate === false) return;
        this._handleMouseDownRotate(e), this.state = fi.ROTATE;
      } else {
        if (this.enablePan === false) return;
        this._handleMouseDownPan(e), this.state = fi.PAN;
      }
      break;
    default:
      this.state = fi.NONE;
  }
  this.state !== fi.NONE && this.dispatchEvent(o5);
}
function TzA(e) {
  switch (this.state) {
    case fi.ROTATE:
      if (this.enableRotate === false) return;
      this._handleMouseMoveRotate(e);
      break;
    case fi.DOLLY:
      if (this.enableZoom === false) return;
      this._handleMouseMoveDolly(e);
      break;
    case fi.PAN:
      if (this.enablePan === false) return;
      this._handleMouseMovePan(e);
      break;
  }
}
function OzA(e) {
  this.enabled === false || this.enableZoom === false || this.state !== fi.NONE || (e.preventDefault(), this.dispatchEvent(o5), this._handleMouseWheel(this._customWheelEvent(e)), this.dispatchEvent(XrA));
}
function HzA(e) {
  this.enabled !== false && this._handleKeyDown(e);
}
function _zA(e) {
  switch (this._trackPointer(e), this._pointers.length) {
    case 1:
      switch (this.touches.ONE) {
        case hE.ROTATE:
          if (this.enableRotate === false) return;
          this._handleTouchStartRotate(e), this.state = fi.TOUCH_ROTATE;
          break;
        case hE.PAN:
          if (this.enablePan === false) return;
          this._handleTouchStartPan(e), this.state = fi.TOUCH_PAN;
          break;
        default:
          this.state = fi.NONE;
      }
      break;
    case 2:
      switch (this.touches.TWO) {
        case hE.DOLLY_PAN:
          if (this.enableZoom === false && this.enablePan === false) return;
          this._handleTouchStartDollyPan(e), this.state = fi.TOUCH_DOLLY_PAN;
          break;
        case hE.DOLLY_ROTATE:
          if (this.enableZoom === false && this.enableRotate === false) return;
          this._handleTouchStartDollyRotate(e), this.state = fi.TOUCH_DOLLY_ROTATE;
          break;
        default:
          this.state = fi.NONE;
      }
      break;
    default:
      this.state = fi.NONE;
  }
  this.state !== fi.NONE && this.dispatchEvent(o5);
}
function WzA(e) {
  switch (this._trackPointer(e), this.state) {
    case fi.TOUCH_ROTATE:
      if (this.enableRotate === false) return;
      this._handleTouchMoveRotate(e), this.update();
      break;
    case fi.TOUCH_PAN:
      if (this.enablePan === false) return;
      this._handleTouchMovePan(e), this.update();
      break;
    case fi.TOUCH_DOLLY_PAN:
      if (this.enableZoom === false && this.enablePan === false) return;
      this._handleTouchMoveDollyPan(e), this.update();
      break;
    case fi.TOUCH_DOLLY_ROTATE:
      if (this.enableZoom === false && this.enableRotate === false) return;
      this._handleTouchMoveDollyRotate(e), this.update();
      break;
    default:
      this.state = fi.NONE;
  }
}
function KzA(e) {
  this.enabled !== false && e.preventDefault();
}
function ZzA(e) {
  e.key === "Control" && (this._controlActive = true, this.domElement.getRootNode().addEventListener("keyup", this._interceptControlUp, { passive: true, capture: true }));
}
function qzA(e) {
  e.key === "Control" && (this._controlActive = false, this.domElement.getRootNode().removeEventListener("keyup", this._interceptControlUp, { passive: true, capture: true }));
}
const yD = { name: "CopyShader", uniforms: { tDiffuse: { value: null }, opacity: { value: 1 } }, vertexShader: `

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`, fragmentShader: `

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}` };
class TQ {
  constructor() {
    this.isPass = true, this.enabled = true, this.needsSwap = true, this.clear = false, this.renderToScreen = false;
  }
  setSize() {
  }
  render() {
    console.error("THREE.Pass: .render() must be implemented in derived pass.");
  }
  dispose() {
  }
}
const VzA = new wp(-1, 1, 1, -1, 0, 1);
class PzA extends ui {
  constructor() {
    super(), this.setAttribute("position", new yt([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)), this.setAttribute("uv", new yt([0, 2, 0, 0, 2, 0], 2));
  }
}
const zzA = new PzA();
class r5 {
  constructor(A) {
    this._mesh = new ue(zzA, A);
  }
  dispose() {
    this._mesh.geometry.dispose();
  }
  render(A) {
    A.render(this._mesh, VzA);
  }
  get material() {
    return this._mesh.material;
  }
  set material(A) {
    this._mesh.material = A;
  }
}
class XzA extends TQ {
  constructor(A, t = "tDiffuse") {
    super(), this.textureID = t, this.uniforms = null, this.material = null, A instanceof Ls ? (this.uniforms = A.uniforms, this.material = A) : A && (this.uniforms = Sm.clone(A.uniforms), this.material = new Ls({ name: A.name !== void 0 ? A.name : "unspecified", defines: Object.assign({}, A.defines), uniforms: this.uniforms, vertexShader: A.vertexShader, fragmentShader: A.fragmentShader })), this._fsQuad = new r5(this.material);
  }
  render(A, t, i) {
    this.uniforms[this.textureID] && (this.uniforms[this.textureID].value = i.texture), this._fsQuad.material = this.material, this.renderToScreen ? (A.setRenderTarget(null), this._fsQuad.render(A)) : (A.setRenderTarget(t), this.clear && A.clear(A.autoClearColor, A.autoClearDepth, A.autoClearStencil), this._fsQuad.render(A));
  }
  dispose() {
    this.material.dispose(), this._fsQuad.dispose();
  }
}
class Cz extends TQ {
  constructor(A, t) {
    super(), this.scene = A, this.camera = t, this.clear = true, this.needsSwap = false, this.inverse = false;
  }
  render(A, t, i) {
    const n = A.getContext(), s = A.state;
    s.buffers.color.setMask(false), s.buffers.depth.setMask(false), s.buffers.color.setLocked(true), s.buffers.depth.setLocked(true);
    let a, r;
    this.inverse ? (a = 0, r = 1) : (a = 1, r = 0), s.buffers.stencil.setTest(true), s.buffers.stencil.setOp(n.REPLACE, n.REPLACE, n.REPLACE), s.buffers.stencil.setFunc(n.ALWAYS, a, 4294967295), s.buffers.stencil.setClear(r), s.buffers.stencil.setLocked(true), A.setRenderTarget(i), this.clear && A.clear(), A.render(this.scene, this.camera), A.setRenderTarget(t), this.clear && A.clear(), A.render(this.scene, this.camera), s.buffers.color.setLocked(false), s.buffers.depth.setLocked(false), s.buffers.color.setMask(true), s.buffers.depth.setMask(true), s.buffers.stencil.setLocked(false), s.buffers.stencil.setFunc(n.EQUAL, 1, 4294967295), s.buffers.stencil.setOp(n.KEEP, n.KEEP, n.KEEP), s.buffers.stencil.setLocked(true);
  }
}
class $zA extends TQ {
  constructor() {
    super(), this.needsSwap = false;
  }
  render(A) {
    A.state.buffers.stencil.setLocked(false), A.state.buffers.stencil.setTest(false);
  }
}
class AgA {
  constructor(A, t) {
    if (this.renderer = A, this._pixelRatio = A.getPixelRatio(), t === void 0) {
      const i = A.getSize(new oe());
      this._width = i.width, this._height = i.height, t = new Ps(this._width * this._pixelRatio, this._height * this._pixelRatio, { type: ya }), t.texture.name = "EffectComposer.rt1";
    } else this._width = t.width, this._height = t.height;
    this.renderTarget1 = t, this.renderTarget2 = t.clone(), this.renderTarget2.texture.name = "EffectComposer.rt2", this.writeBuffer = this.renderTarget1, this.readBuffer = this.renderTarget2, this.renderToScreen = true, this.passes = [], this.copyPass = new XzA(yD), this.copyPass.material.blending = Qg, this.timer = new i5();
  }
  swapBuffers() {
    const A = this.readBuffer;
    this.readBuffer = this.writeBuffer, this.writeBuffer = A;
  }
  addPass(A) {
    this.passes.push(A), A.setSize(this._width * this._pixelRatio, this._height * this._pixelRatio);
  }
  insertPass(A, t) {
    this.passes.splice(t, 0, A), A.setSize(this._width * this._pixelRatio, this._height * this._pixelRatio);
  }
  removePass(A) {
    const t = this.passes.indexOf(A);
    t !== -1 && this.passes.splice(t, 1);
  }
  isLastEnabledPass(A) {
    for (let t = A + 1; t < this.passes.length; t++) if (this.passes[t].enabled) return false;
    return true;
  }
  render(A) {
    this.timer.update(), A === void 0 && (A = this.timer.getDelta());
    const t = this.renderer.getRenderTarget();
    let i = false;
    for (let n = 0, s = this.passes.length; n < s; n++) {
      const a = this.passes[n];
      if (a.enabled !== false) {
        if (a.renderToScreen = this.renderToScreen && this.isLastEnabledPass(n), a.render(this.renderer, this.writeBuffer, this.readBuffer, A, i), a.needsSwap) {
          if (i) {
            const r = this.renderer.getContext(), g = this.renderer.state.buffers.stencil;
            g.setFunc(r.NOTEQUAL, 1, 4294967295), this.copyPass.render(this.renderer, this.writeBuffer, this.readBuffer, A), g.setFunc(r.EQUAL, 1, 4294967295);
          }
          this.swapBuffers();
        }
        Cz !== void 0 && (a instanceof Cz ? i = true : a instanceof $zA && (i = false));
      }
    }
    this.renderer.setRenderTarget(t);
  }
  reset(A) {
    if (A === void 0) {
      const t = this.renderer.getSize(new oe());
      this._pixelRatio = this.renderer.getPixelRatio(), this._width = t.width, this._height = t.height, A = this.renderTarget1.clone(), A.setSize(this._width * this._pixelRatio, this._height * this._pixelRatio);
    }
    this.renderTarget1.dispose(), this.renderTarget2.dispose(), this.renderTarget1 = A, this.renderTarget2 = A.clone(), this.writeBuffer = this.renderTarget1, this.readBuffer = this.renderTarget2;
  }
  setSize(A, t) {
    this._width = A, this._height = t;
    const i = this._width * this._pixelRatio, n = this._height * this._pixelRatio;
    this.renderTarget1.setSize(i, n), this.renderTarget2.setSize(i, n);
    for (let s = 0; s < this.passes.length; s++) this.passes[s].setSize(i, n);
  }
  setPixelRatio(A) {
    this._pixelRatio = A, this.setSize(this._width, this._height);
  }
  dispose() {
    for (const pass of this.passes) pass.dispose?.();
    this.renderTarget1.dispose(), this.renderTarget2.dispose(), this.copyPass.dispose();
  }
}
class egA extends TQ {
  constructor(A, t, i = null, n = null, s = null) {
    super(), this.scene = A, this.camera = t, this.overrideMaterial = i, this.clearColor = n, this.clearAlpha = s, this.clear = true, this.clearDepth = false, this.needsSwap = false, this.isRenderPass = true, this._oldClearColor = new tt();
  }
  render(A, t, i) {
    const n = A.autoClear;
    A.autoClear = false;
    let s, a;
    this.overrideMaterial !== null && (a = this.scene.overrideMaterial, this.scene.overrideMaterial = this.overrideMaterial), this.clearColor !== null && (A.getClearColor(this._oldClearColor), A.setClearColor(this.clearColor, A.getClearAlpha())), this.clearAlpha !== null && (s = A.getClearAlpha(), A.setClearAlpha(this.clearAlpha)), this.clearDepth == true && A.clearDepth(), A.setRenderTarget(this.renderToScreen ? null : i), this.clear === true && A.clear(A.autoClearColor, A.autoClearDepth, A.autoClearStencil), A.render(this.scene, this.camera), this.clearColor !== null && A.setClearColor(this._oldClearColor), this.clearAlpha !== null && A.setClearAlpha(s), this.overrideMaterial !== null && (this.scene.overrideMaterial = a), A.autoClear = n;
  }
}
const AXA = { uniforms: { tDiffuse: { value: null }, luminosityThreshold: { value: 1 }, smoothWidth: { value: 1 }, defaultColor: { value: new tt(0) }, defaultOpacity: { value: 0 } }, vertexShader: `

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`, fragmentShader: `

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}` };
class XC extends TQ {
  constructor(A, t = 1, i, n) {
    super(), this.strength = t, this.radius = i, this.threshold = n, this.resolution = A !== void 0 ? new oe(A.x, A.y) : new oe(256, 256), this.clearColor = new tt(0, 0, 0), this.needsSwap = false, this.renderTargetsHorizontal = [], this.renderTargetsVertical = [], this.nMips = 5;
    let s = Math.round(this.resolution.x / 2), a = Math.round(this.resolution.y / 2);
    this.renderTargetBright = new Ps(s, a, { type: ya, depthBuffer: false }), this.renderTargetBright.texture.name = "UnrealBloomPass.bright", this.renderTargetBright.texture.generateMipmaps = false;
    for (let C = 0; C < this.nMips; C++) {
      const B = new Ps(s, a, { type: ya, depthBuffer: false });
      B.texture.name = "UnrealBloomPass.h" + C, B.texture.generateMipmaps = false, this.renderTargetsHorizontal.push(B);
      const c = new Ps(s, a, { type: ya, depthBuffer: false });
      c.texture.name = "UnrealBloomPass.v" + C, c.texture.generateMipmaps = false, this.renderTargetsVertical.push(c), s = Math.round(s / 2), a = Math.round(a / 2);
    }
    const r = AXA;
    this.highPassUniforms = Sm.clone(r.uniforms), this.highPassUniforms.luminosityThreshold.value = n, this.highPassUniforms.smoothWidth.value = 0.01, this.materialHighPassFilter = new Ls({ uniforms: this.highPassUniforms, vertexShader: r.vertexShader, fragmentShader: r.fragmentShader }), this.separableBlurMaterials = [];
    const g = [6, 10, 14, 18, 22];
    s = Math.round(this.resolution.x / 2), a = Math.round(this.resolution.y / 2);
    for (let C = 0; C < this.nMips; C++) this.separableBlurMaterials.push(this._getSeparableBlurMaterial(g[C])), this.separableBlurMaterials[C].uniforms.invSize.value = new oe(1 / s, 1 / a), s = Math.round(s / 2), a = Math.round(a / 2);
    this.compositeMaterial = this._getCompositeMaterial(this.nMips), this.compositeMaterial.uniforms.blurTexture1.value = this.renderTargetsVertical[0].texture, this.compositeMaterial.uniforms.blurTexture2.value = this.renderTargetsVertical[1].texture, this.compositeMaterial.uniforms.blurTexture3.value = this.renderTargetsVertical[2].texture, this.compositeMaterial.uniforms.blurTexture4.value = this.renderTargetsVertical[3].texture, this.compositeMaterial.uniforms.blurTexture5.value = this.renderTargetsVertical[4].texture, this.compositeMaterial.uniforms.bloomStrength.value = t, this.compositeMaterial.uniforms.bloomRadius.value = 0.1;
    const I = [1, 0.8, 0.6, 0.4, 0.2];
    this.compositeMaterial.uniforms.bloomFactors.value = I, this.bloomTintColors = [new uA(1, 1, 1), new uA(1, 1, 1), new uA(1, 1, 1), new uA(1, 1, 1), new uA(1, 1, 1)], this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors, this.copyUniforms = Sm.clone(yD.uniforms), this.blendMaterial = new Ls({ uniforms: this.copyUniforms, vertexShader: yD.vertexShader, fragmentShader: yD.fragmentShader, premultipliedAlpha: true, blending: DG, depthTest: false, depthWrite: false, transparent: true }), this._oldClearColor = new tt(), this._oldClearAlpha = 1, this._basic = new an(), this._fsQuad = new r5(null);
  }
  dispose() {
    for (let A = 0; A < this.renderTargetsHorizontal.length; A++) this.renderTargetsHorizontal[A].dispose();
    for (let A = 0; A < this.renderTargetsVertical.length; A++) this.renderTargetsVertical[A].dispose();
    this.renderTargetBright.dispose();
    for (let A = 0; A < this.separableBlurMaterials.length; A++) this.separableBlurMaterials[A].dispose();
    this.compositeMaterial.dispose(), this.blendMaterial.dispose(), this._basic.dispose(), this._fsQuad.dispose();
  }
  setSize(A, t) {
    let i = Math.round(A / 2), n = Math.round(t / 2);
    this.renderTargetBright.setSize(i, n);
    for (let s = 0; s < this.nMips; s++) this.renderTargetsHorizontal[s].setSize(i, n), this.renderTargetsVertical[s].setSize(i, n), this.separableBlurMaterials[s].uniforms.invSize.value = new oe(1 / i, 1 / n), i = Math.round(i / 2), n = Math.round(n / 2);
  }
  render(A, t, i, n, s) {
    A.getClearColor(this._oldClearColor), this._oldClearAlpha = A.getClearAlpha();
    const a = A.autoClear;
    A.autoClear = false, A.setClearColor(this.clearColor, 0), s && A.state.buffers.stencil.setTest(false), this.renderToScreen && (this._fsQuad.material = this._basic, this._basic.map = i.texture, A.setRenderTarget(null), A.clear(), this._fsQuad.render(A)), this.highPassUniforms.tDiffuse.value = i.texture, this.highPassUniforms.luminosityThreshold.value = this.threshold, this._fsQuad.material = this.materialHighPassFilter, A.setRenderTarget(this.renderTargetBright), A.clear(), this._fsQuad.render(A);
    let r = this.renderTargetBright;
    for (let g = 0; g < this.nMips; g++) this._fsQuad.material = this.separableBlurMaterials[g], this.separableBlurMaterials[g].uniforms.colorTexture.value = r.texture, this.separableBlurMaterials[g].uniforms.direction.value = XC.BlurDirectionX, A.setRenderTarget(this.renderTargetsHorizontal[g]), A.clear(), this._fsQuad.render(A), this.separableBlurMaterials[g].uniforms.colorTexture.value = this.renderTargetsHorizontal[g].texture, this.separableBlurMaterials[g].uniforms.direction.value = XC.BlurDirectionY, A.setRenderTarget(this.renderTargetsVertical[g]), A.clear(), this._fsQuad.render(A), r = this.renderTargetsVertical[g];
    this._fsQuad.material = this.compositeMaterial, this.compositeMaterial.uniforms.bloomStrength.value = this.strength, this.compositeMaterial.uniforms.bloomRadius.value = this.radius, this.compositeMaterial.uniforms.bloomTintColors.value = this.bloomTintColors, A.setRenderTarget(this.renderTargetsHorizontal[0]), A.clear(), this._fsQuad.render(A), this._fsQuad.material = this.blendMaterial, this.copyUniforms.tDiffuse.value = this.renderTargetsHorizontal[0].texture, s && A.state.buffers.stencil.setTest(true), this.renderToScreen ? (A.setRenderTarget(null), this._fsQuad.render(A)) : (A.setRenderTarget(i), this._fsQuad.render(A)), A.setClearColor(this._oldClearColor, this._oldClearAlpha), A.autoClear = a;
  }
  _getSeparableBlurMaterial(A) {
    const t = [], i = A / 3;
    for (let a = 0; a < A; a++) t.push(0.39894 * Math.exp(-0.5 * a * a / (i * i)) / i);
    const n = [], s = [];
    for (let a = 1; a < A; a += 2) {
      const r = t[a], g = a + 1 < A ? t[a + 1] : 0, I = r + g;
      n.push((a * r + (a + 1) * g) / I), s.push(I);
    }
    return new Ls({ defines: { KERNEL_PAIRS: n.length }, uniforms: { colorTexture: { value: null }, invSize: { value: new oe(0.5, 0.5) }, direction: { value: new oe(0.5, 0.5) }, centerWeight: { value: t[0] }, gaussianOffsets: { value: n }, gaussianWeights: { value: s } }, vertexShader: `

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`, fragmentShader: `

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}` });
  }
  _getCompositeMaterial(A) {
    return new Ls({ defines: { NUM_MIPS: A }, uniforms: { blurTexture1: { value: null }, blurTexture2: { value: null }, blurTexture3: { value: null }, blurTexture4: { value: null }, blurTexture5: { value: null }, bloomStrength: { value: 1 }, bloomFactors: { value: null }, bloomTintColors: { value: null }, bloomRadius: { value: 0 } }, vertexShader: `

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`, fragmentShader: `

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}` });
  }
}
XC.BlurDirectionX = new oe(1, 0);
XC.BlurDirectionY = new oe(0, 1);
const Hy = { name: "OutputShader", uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 } }, vertexShader: `
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`, fragmentShader: `

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}` };
class tgA extends TQ {
  constructor() {
    super(), this.isOutputPass = true, this.uniforms = Sm.clone(Hy.uniforms), this.material = new vrA({ name: Hy.name, uniforms: this.uniforms, vertexShader: Hy.vertexShader, fragmentShader: Hy.fragmentShader }), this._fsQuad = new r5(this.material), this._outputColorSpace = null, this._toneMapping = null;
  }
  render(A, t, i) {
    this.uniforms.tDiffuse.value = i.texture, this.uniforms.toneMappingExposure.value = A.toneMappingExposure, (this._outputColorSpace !== A.outputColorSpace || this._toneMapping !== A.toneMapping) && (this._outputColorSpace = A.outputColorSpace, this._toneMapping = A.toneMapping, this.material.defines = {}, Ht.getTransfer(this._outputColorSpace) === ci && (this.material.defines.SRGB_TRANSFER = ""), this._toneMapping === yT ? this.material.defines.LINEAR_TONE_MAPPING = "" : this._toneMapping === DT ? this.material.defines.REINHARD_TONE_MAPPING = "" : this._toneMapping === bT ? this.material.defines.CINEON_TONE_MAPPING = "" : this._toneMapping === FQ ? this.material.defines.ACES_FILMIC_TONE_MAPPING = "" : this._toneMapping === MT ? this.material.defines.AGX_TONE_MAPPING = "" : this._toneMapping === LT ? this.material.defines.NEUTRAL_TONE_MAPPING = "" : this._toneMapping === ST && (this.material.defines.CUSTOM_TONE_MAPPING = ""), this.material.needsUpdate = true), this.renderToScreen === true ? (A.setRenderTarget(null), this._fsQuad.render(A)) : (A.setRenderTarget(t), this.clear && A.clear(A.autoClearColor, A.autoClearDepth, A.autoClearStencil), this._fsQuad.render(A));
  }
  dispose() {
    this.material.dispose(), this._fsQuad.dispose();
  }
}
const igA = 50, dC = (e) => (e - 500) / igA, hC = (e) => (e - 550) / igA;
function uz(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
function Bz(e, A, t) {
  let i = false;
  for (let n = 0, s = t.length - 1; n < t.length; s = n++) {
    const [a, r] = t[n], [g, I] = t[s];
    r > A != I > A && e < (g - a) * (A - r) / (I - r) + a && (i = !i);
  }
  return i;
}
function nF(e, A, t) {
  const i = document.createElement("canvas");
  i.width = e, i.height = A, t(i.getContext("2d"));
  const n = new DM(i);
  return n.colorSpace = Oi, n;
}
function eXA({ view: e, selected: A, onPick: t }) {
  const i = M.useRef(null), n = M.useRef(null), s = M.useRef(t);
  return s.current = t, M.useEffect(() => {
    const a = i.current;
    if (!a) return;
    const r = document.documentElement.dataset.fx === "lite", g = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let I;
    try {
      I = new a5({ antialias: !r, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false });
    } catch {
      try {
        I = new a5({ antialias: false, powerPreference: "default", failIfMajorPerformanceCaveat: false });
      } catch {
        a.dataset.city3dError = "init", a.textContent = "3D 圖形連線未完成。城市與行動進度都還在，可返回 2D 或重新嘗試。", a.dispatchEvent(new CustomEvent("city3derror", { bubbles: true, detail: { stage: "init" } }));
        return;
      }
    }
    I.setPixelRatio(Math.min(window.devicePixelRatio || 1, r ? 1.25 : 2)), I.outputColorSpace = Oi, I.toneMapping = FQ, I.toneMappingExposure = 1, a.appendChild(I.domElement), I.domElement.style.touchAction = "none", I.domElement.dataset.city3dCanvas = "ready", I.domElement.addEventListener("webglcontextlost", (IA) => {
      IA.preventDefault(), a.dataset.city3dError = "lost", a.dispatchEvent(new CustomEvent("city3derror", { bubbles: true, detail: { stage: "lost" } }));
    }), I.domElement.addEventListener("webglcontextrestored", () => {
      delete a.dataset.city3dError, a.dispatchEvent(new CustomEvent("city3drestored", { bubbles: true }));
    });
    const C = new wM();
    C.background = new tt("#060a1c"), C.fog = new HT("#060a1c", 22, 46);
    const B = new us(42, 1, 0.1, 120);
    B.position.set(4, 17, 20);
    const c = new $rA(B, I.domElement);
    c.target.set(0, 0, 0.5), c.enableDamping = true, c.minDistance = 8, c.maxDistance = 34, c.maxPolarAngle = 1.2, c.screenSpacePanning = false, c.update(), C.add(new GrA("#9fb4ff", "#1a1030", 0.9));
    const E = new Nm("#c9d6ff", 0.9);
    E.position.set(-8, 14, 6), C.add(E);
    const d = [], f = (IA) => (d.push(IA), IA), m = new ue(f(new Mi(80, 80)), f(new qe({ color: "#0b2350", roughness: 0.25, metalness: 0.4, emissive: "#081a3a", emissiveIntensity: 0.6 })));
    m.rotation.x = -Math.PI / 2, m.position.y = -0.35, C.add(m);
    for (const IA of e.districts) {
      const V = new du(IA.poly.map(([xA, te]) => new oe(dC(xA), -hC(te)))), EA = f(new fp(V, { depth: 0.3, bevelEnabled: false })), cA = new tt(IA.color), aA = new ue(EA, f(new qe({ color: cA.clone().multiplyScalar(0.18), roughness: 0.8, emissive: cA, emissiveIntensity: 0.05 })));
      aA.rotation.x = -Math.PI / 2, aA.position.y = -0.3, C.add(aA);
      const dA = new drA(f(new ui().setFromPoints(IA.poly.map(([xA, te]) => new uA(dC(xA), 0.02, hC(te))))), f(new yM({ color: cA })));
      C.add(dA);
    }
    const p = f(nF(64, 128, (IA) => {
      IA.fillStyle = "#0d1022", IA.fillRect(0, 0, 64, 128);
      const V = uz(5);
      for (let EA = 4; EA < 124; EA += 8) for (let cA = 4; cA < 60; cA += 8) V() < 0.45 || (IA.fillStyle = V() < 0.6 ? "#ffd38a" : V() < 0.5 ? "#7fe3ff" : "#ff7ad9", IA.fillRect(cA, EA, 4, 4));
    })), y = uz(23), S = { center: { n: 70, h: [1.2, 5.5], w: [0.35, 0.7] }, harbor: { n: 60, h: [1, 4.5], w: [0.4, 0.8] }, alley: { n: 90, h: [0.25, 0.9], w: [0.22, 0.4] }, academy: { n: 45, h: [0.5, 1.6], w: [0.3, 0.6] }, green: { n: 6, h: [0.3, 0.6], w: [0.3, 0.4] }, seawall: { n: 30, h: [0.25, 0.8], w: [0.25, 0.45] } }, b = Object.values(S).reduce((IA, V) => IA + V.n, 0), L = new pm(f(new Ji(1, 1, 1)), f(new qe({ color: "#1a1f3a", roughness: 0.6, metalness: 0.2, emissive: "#ffffff", emissiveMap: p, emissiveIntensity: 0.9 })), b), x = new Qt();
    let J = 0;
    for (const IA of e.districts) {
      const V = S[IA.id] ?? S.academy;
      let EA = 0, cA = 0;
      for (; EA < V.n && cA < V.n * 30; ) {
        cA++;
        const aA = y() * 1e3, dA = y() * 1100;
        if (!Bz(aA, dA, IA.poly) || e.places.some((vA) => Math.hypot(vA.x - aA, vA.y - dA) < 30)) continue;
        const xA = V.h[0] + Math.pow(y(), 2) * (V.h[1] - V.h[0]), te = V.w[0] + y() * (V.w[1] - V.w[0]);
        x.compose(new uA(dC(aA), xA / 2, hC(dA)), new Sa(), new uA(te, xA, te * (0.8 + y() * 0.4))), L.setMatrixAt(J++, x), EA++;
      }
    }
    L.count = J, C.add(L);
    const R = e.districts.find((IA) => IA.id === "green");
    if (R) {
      const IA = new pm(f(new Qu(0.22, 0.6, 10)), f(new qe({ color: "#2f8a5a", roughness: 0.8, emissive: "#1f6a43", emissiveIntensity: 0.25 })), 140);
      let V = 0, EA = 0;
      for (; V < 140 && EA < 4e3; ) {
        EA++;
        const cA = y() * 1e3, aA = y() * 1100;
        if (!Bz(cA, aA, R.poly) || e.places.some((xA) => Math.hypot(xA.x - cA, xA.y - aA) < 26)) continue;
        const dA = 0.7 + y() * 0.7;
        x.compose(new uA(dC(cA), 0.3 * dA, hC(aA)), new Sa(), new uA(dA, dA, dA)), IA.setMatrixAt(V++, x);
      }
      IA.count = V, C.add(IA);
    }
    const Y = [], O = f(new Es(0.035, 0.035, 1, 8)), P = f(new A5(0.2, 0)), z = f(new e5(0.28, 0.36, 40));
    for (const IA of e.places) {
      const V = new tt((gQ[IA.type] ?? gQ.life).color), EA = new At();
      EA.position.set(dC(IA.x), 0, hC(IA.y));
      const cA = IA.open ? 1 : 0.25, aA = new ue(O, f(new an({ color: V, transparent: true, opacity: 0.55 * cA })));
      aA.position.y = 0.5;
      const dA = new ue(P, f(new qe({ color: V, emissive: V, emissiveIntensity: 2.2 * cA })));
      dA.position.y = 1.15;
      const xA = new ue(z, f(new an({ color: V, transparent: true, opacity: 0.7 * cA, side: As })));
      xA.rotation.x = -Math.PI / 2, xA.position.y = 0.03;
      const te = new ue(f(new Es(0.45, 0.45, 1.6, 8)), f(new an({ visible: false })));
      te.position.y = 0.8;
      for (const vA of [aA, dA, xA, te]) vA.userData.placeId = IA.id;
      EA.add(aA, dA, xA, te), C.add(EA), Y.push({ id: IA.id, group: EA, gem: dA, ring: xA });
    }
    const q = [];
    for (const IA of e.characters) {
      const V = e.places.find((aA) => aA.id === IA.placeId);
      if (!V) continue;
      const EA = f(nF(128, 128, (aA) => {
        aA.fillStyle = "#ffd27a", aA.beginPath(), aA.arc(64, 64, 60, 0, Math.PI * 2), aA.fill(), aA.fillStyle = "#3a2410", aA.font = "bold 64px sans-serif", aA.textAlign = "center", aA.textBaseline = "middle", aA.fillText(IA.name.slice(0, 1), 64, 70);
      })), cA = new iP(f(new lU({ map: EA, depthTest: false })));
      if (cA.scale.set(0.9, 0.9, 1), cA.position.set(dC(V.x), 2 + q.length * 0.05, hC(V.y)), cA.userData.placeId = V.id, C.add(cA), q.push(cA), IA.avatar) {
        const aA = new Image();
        aA.onload = () => {
          const dA = document.createElement("canvas");
          dA.width = dA.height = 128;
          const xA = dA.getContext("2d");
          xA.fillStyle = "#ffd27a", xA.beginPath(), xA.arc(64, 64, 62, 0, Math.PI * 2), xA.fill(), xA.save(), xA.beginPath(), xA.arc(64, 64, 56, 0, Math.PI * 2), xA.clip(), xA.drawImage(aA, 8, 8, 112, 112), xA.restore();
          const te = new DM(dA);
          te.colorSpace = Oi, cA.material.map = f(te), cA.material.needsUpdate = true;
        }, aA.src = IA.avatar;
      }
    }
    for (const IA of e.districts) {
      const [V, EA] = [IA.poly.reduce((dA, xA) => dA + xA[0], 0) / IA.poly.length, IA.poly.reduce((dA, xA) => dA + xA[1], 0) / IA.poly.length], cA = f(nF(256, 96, (dA) => {
        dA.font = "800 52px sans-serif", dA.textAlign = "center", dA.fillStyle = IA.color, dA.shadowColor = IA.color, dA.shadowBlur = 14, dA.fillText(IA.name, 128, 56), dA.font = "600 18px sans-serif", dA.shadowBlur = 0, dA.globalAlpha = 0.8, dA.fillText(IA.en, 128, 84);
      })), aA = new iP(f(new lU({ map: cA, transparent: true, opacity: 0.8, depthWrite: false })));
      aA.scale.set(3.2, 1.2, 1), aA.position.set(dC(V), IA.id === "center" || IA.id === "harbor" ? 6.4 : 3, hC(EA + (IA.id === "seawall" ? 40 : 0))), C.add(aA);
    }
    const H = r ? null : new AgA(I);
    H && (H.addPass(new egA(C, B)), H.addPass(new XC(new oe(256, 256), 0.7, 0.5, 0.6)), H.addPass(new tgA()));
    let W = null;
    n.current = { select: (IA) => W = IA };
    const _ = new jrA();
    let nA = null;
    const rA = (IA) => nA = { x: IA.clientX, y: IA.clientY }, CA = (IA) => {
      if (!nA || Math.hypot(IA.clientX - nA.x, IA.clientY - nA.y) > 6) return;
      const V = I.domElement.getBoundingClientRect();
      _.setFromCamera(new oe((IA.clientX - V.left) / V.width * 2 - 1, -((IA.clientY - V.top) / V.height) * 2 + 1), B);
      const EA = _.intersectObjects([...Y.map((cA) => cA.group), ...q], true).find((cA) => cA.object.userData.placeId);
      EA && s.current(EA.object.userData.placeId);
    };
    I.domElement.addEventListener("pointerdown", rA), I.domElement.addEventListener("pointerup", CA);
    const BA = () => {
      const IA = a.clientWidth, V = a.clientHeight;
      !IA || !V || (I.setSize(IA, V, false), H?.setSize(IA, V), B.aspect = IA / V, B.updateProjectionMatrix());
    }, hA = new ResizeObserver(BA);
    hA.observe(a), BA();
    const mA = new i5();
    const stopDrawing = renderWhileVisible(I, mA, (IA) => {
      mA.update(IA);
      const V = mA.getElapsed();
      for (const EA of Y) {
        const cA = EA.id === W;
        g || (EA.gem.rotation.y = V * 1.2);
        const aA = cA ? 1.6 + (g ? 0 : Math.sin(V * 5) * 0.15) : 1;
        EA.gem.scale.setScalar(aA), EA.ring.scale.setScalar(cA ? 2 + (g ? 0 : Math.sin(V * 4) * 0.3) : 1);
      }
      g || q.forEach((EA, cA) => EA.position.y = 2 + Math.sin(V * 2 + cA) * 0.12), c.update(), H ? H.render() : I.render(C, B);
    });
    return () => {
      stopDrawing(), I.domElement.removeEventListener("pointerdown", rA), I.domElement.removeEventListener("pointerup", CA), hA.disconnect(), mA.dispose(), c.dispose(), H?.dispose();
      for (const IA of d) IA.dispose();
      I.dispose(), I.domElement.remove(), n.current = null;
    };
  }, [e]), M.useEffect(() => {
    n.current?.select(A);
  }, [A]), o.jsx("div", { className: "city3d", ref: i, role: "img", "aria-label": `${e.name}的 3D 地圖。拖曳轉視角，點燈柱選地點。` });
}
const tXA = Object.freeze(Object.defineProperty({ __proto__: null, default: eXA }, Symbol.toStringTag, { value: "Module" })), Oh = new uA();
function Do(e, A, t, i, n, s) {
  const a = 2 * Math.PI * n / 4, r = Math.max(s - 2 * n, 0), g = Math.PI / 4;
  Oh.copy(A), Oh[i] = 0, Oh.normalize();
  const I = 0.5 * a / (a + r), C = 1 - Oh.angleTo(e) / g;
  return Math.sign(Oh[t]) === 1 ? C * I : r / (a + r) + I + I * (1 - C);
}
class yp extends Ji {
  constructor(A = 1, t = 1, i = 1, n = 2, s = 0.1) {
    const a = n * 2 + 1;
    if (s = Math.min(A / 2, t / 2, i / 2, s), super(1, 1, 1, a, a, a), this.type = "RoundedBoxGeometry", this.parameters = { width: A, height: t, depth: i, segments: n, radius: s }, a === 1) return;
    const r = this.toNonIndexed();
    this.index = null, this.attributes.position = r.attributes.position, this.attributes.normal = r.attributes.normal, this.attributes.uv = r.attributes.uv;
    const g = new uA(), I = new uA(), C = new uA(A, t, i).divideScalar(2).subScalar(s), B = this.attributes.position.array, c = this.attributes.normal.array, E = this.attributes.uv.array, d = B.length / 6, f = new uA(), m = 0.5 / a;
    for (let p = 0, y = 0; p < B.length; p += 3, y += 2) switch (g.fromArray(B, p), I.copy(g), I.x -= Math.sign(I.x) * m, I.y -= Math.sign(I.y) * m, I.z -= Math.sign(I.z) * m, I.normalize(), B[p + 0] = C.x * Math.sign(g.x) + I.x * s, B[p + 1] = C.y * Math.sign(g.y) + I.y * s, B[p + 2] = C.z * Math.sign(g.z) + I.z * s, c[p + 0] = I.x, c[p + 1] = I.y, c[p + 2] = I.z, Math.floor(p / d)) {
      case 0:
        f.set(1, 0, 0), E[y + 0] = Do(f, I, "z", "y", s, i), E[y + 1] = 1 - Do(f, I, "y", "z", s, t);
        break;
      case 1:
        f.set(-1, 0, 0), E[y + 0] = 1 - Do(f, I, "z", "y", s, i), E[y + 1] = 1 - Do(f, I, "y", "z", s, t);
        break;
      case 2:
        f.set(0, 1, 0), E[y + 0] = 1 - Do(f, I, "x", "z", s, A), E[y + 1] = Do(f, I, "z", "x", s, i);
        break;
      case 3:
        f.set(0, -1, 0), E[y + 0] = 1 - Do(f, I, "x", "z", s, A), E[y + 1] = 1 - Do(f, I, "z", "x", s, i);
        break;
      case 4:
        f.set(0, 0, 1), E[y + 0] = 1 - Do(f, I, "x", "y", s, A), E[y + 1] = 1 - Do(f, I, "y", "x", s, t);
        break;
      case 5:
        f.set(0, 0, -1), E[y + 0] = Do(f, I, "x", "y", s, A), E[y + 1] = 1 - Do(f, I, "y", "x", s, t);
        break;
    }
  }
  static fromJSON(A) {
    return new yp(A.width, A.height, A.depth, A.segments, A.radius);
  }
}
function NM(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
const zb = /* @__PURE__ */ new Map();
function kM(e, A) {
  let t = zb.get(e);
  return t || (t = A(), t.userData.shared = true, zb.set(e, t)), t;
}
function Ez() {
  for (const e of zb.values()) {
    for (const A of Object.values(e)) A instanceof gn && A !== lr && A.dispose();
    e.dispose();
  }
  zb.clear(), lr?.dispose(), lr = null;
}
const yn = (e) => kM(`fab${e}`, () => new qe({ color: e, roughness: 0.95, metalness: 0 })), ei = (e) => kM(`wood${e}`, () => new qe({ color: e, roughness: 0.55, metalness: 0, map: iXA() })), qt = (e, A = 0.45) => kM(`paint${e}${A}`, () => new qe({ color: e, roughness: A, metalness: 0 })), si = (e, A = 0.3) => kM(`metal${e}${A}`, () => new qe({ color: e, roughness: A, metalness: 0.85 })), EQ = (e, A = 2) => {
  const t = new qe({ color: e, emissive: e, emissiveIntensity: A, roughness: 0.4 });
  return t.userData.on = A, t;
};
let lr = null;
function iXA() {
  if (lr) return lr;
  const e = document.createElement("canvas");
  e.width = 256, e.height = 256;
  const A = e.getContext("2d");
  A.fillStyle = "#fff", A.fillRect(0, 0, 256, 256);
  const t = NM(9);
  for (let i = 0; i < 70; i++) {
    A.strokeStyle = `rgba(90,60,30,${0.05 + t() * 0.12})`, A.lineWidth = 0.5 + t() * 1.6;
    const n = t() * 256;
    A.beginPath(), A.moveTo(0, n);
    for (let s = 0; s <= 256; s += 16) A.lineTo(s, n + Math.sin(s / 40 + i) * 3 + (t() - 0.5) * 2);
    A.stroke();
  }
  return lr = new DM(e), lr.userData.shared = true, lr.wrapS = lr.wrapT = pg, lr.colorSpace = Oi, lr;
}
function on(e, A, t) {
  const i = document.createElement("canvas");
  i.width = e, i.height = A, t(i.getContext("2d"));
  const n = new DM(i);
  return n.colorSpace = Oi, n.anisotropy = 4, n;
}
function De(e, A, t, i, n, s = 0, a = 0, r = 0) {
  const g = new ue(new yp(e, A, t, 5, Math.min(i, e / 2, A / 2, t / 2)), n);
  return g.position.set(s, a, r), g;
}
function St(e, A, t, i, n = 0, s = 0, a = 0, r = 48) {
  const g = new ue(new Es(e, A, t, r), i);
  return g.position.set(n, s, a), g;
}
function vs(e, A, t = 0, i = 0, n = 0) {
  const s = new ue(new pl(e, 40, 28), A);
  return s.position.set(t, i, n), s;
}
function ngA(e, A, t, i) {
  return e.scale.set(A, t, i), e;
}
function Ll(e, A, t = 64) {
  return new ue(new $T(e.map(([i, n]) => new oe(i, n)), t), A);
}
function Dp(e, A, t, i, n, s = 0.08, a = 0.025) {
  for (const r of [-1, 1]) for (const g of [-1, 1]) e.add(St(a, a * 0.7, i, n, r * (A / 2 - s), i / 2, g * (t / 2 - s), 24));
}
function sgA(e) {
  const A = new At();
  A.add(Ll([[0, 0], [e * 0.8, 0], [e, e * 1.6], [e * 0.92, e * 1.6], [0, e * 1.5]], qt("#d9d2c5", 0.6)));
  const t = yn("#5f9b6a");
  for (let i = 0; i < 6; i++) {
    const n = vs(e * 0.55, t, Math.cos(i) * e * 0.5, e * 2 + i % 3 * e * 0.4, Math.sin(i) * e * 0.5);
    n.scale.set(1, 0.6, 0.6), n.rotation.z = i, A.add(n);
  }
  return A;
}
const nXA = () => {
  const e = new At(), A = yn("#56688f");
  e.add(De(2.2, 0.32, 0.95, 0.08, A, 0, 0.28, 0));
  for (const s of [-0.72, 0, 0.72]) e.add(De(0.7, 0.16, 0.78, 0.07, yn("#61749d"), s, 0.51, 0.06));
  for (const s of [-0.72, 0, 0.72]) {
    const a = De(0.7, 0.5, 0.2, 0.08, yn("#61749d"), s, 0.78, -0.33);
    a.rotation.x = -0.16, e.add(a);
  }
  for (const s of [-1.04, 1.04]) e.add(De(0.2, 0.54, 0.95, 0.09, A, s, 0.42, 0));
  Dp(e, 2.1, 0.85, 0.12, ei("#6b4a33"));
  const t = De(0.42, 0.4, 0.14, 0.1, yn("#e8a87c"), -0.7, 0.75, -0.12);
  t.rotation.set(-0.25, 0.25, 0.12);
  const i = De(0.38, 0.36, 0.13, 0.1, yn("#d9dcef"), 0.78, 0.74, -0.12);
  i.rotation.set(-0.25, -0.3, -0.1), e.add(t, i);
  const n = De(0.26, 0.05, 0.8, 0.02, yn("#c7b89a"), 1.04, 0.71, 0.05);
  return e.add(n), e;
}, sXA = () => {
  const e = new At();
  e.add(De(1.6, 0.05, 0.75, 0.02, ei("#b48a62"), 0, 0.75, 0));
  const A = si("#2b2d33", 0.4);
  for (const a of [-1, 1]) e.add(De(0.04, 0.73, 0.04, 0.01, A, a * 0.74, 0.365, -0.32)), e.add(De(0.04, 0.73, 0.04, 0.01, A, a * 0.74, 0.365, 0.32)), e.add(De(0.04, 0.04, 0.68, 0.01, A, a * 0.74, 0.08, 0));
  e.add(De(0.42, 0.18, 0.6, 0.03, ei("#9c7552"), 0.52, 0.63, 0)), e.add(vs(0.018, si("#c9a86a"), 0.52, 0.63, 0.305)), e.add(St(0.11, 0.12, 0.015, si("#3a3d45"), -0.2, 0.785, -0.2)), e.add(De(0.04, 0.26, 0.03, 0.01, si("#3a3d45"), -0.2, 0.91, -0.22)), e.add(De(0.74, 0.44, 0.03, 0.015, qt("#1b1d24", 0.3), -0.2, 1.12, -0.24));
  const t = new ue(new Mi(0.7, 0.4), new qe({ emissive: "#ffffff", emissiveIntensity: 0.7, color: "#000", emissiveMap: on(256, 146, (a) => {
    const r = a.createLinearGradient(0, 0, 256, 146);
    r.addColorStop(0, "#2a3b7a"), r.addColorStop(1, "#7a4a9a"), a.fillStyle = r, a.fillRect(0, 0, 256, 146), a.fillStyle = "rgba(255,255,255,0.85)", a.fillRect(16, 16, 120, 10), a.fillStyle = "rgba(255,255,255,0.35)";
    for (let g = 0; g < 5; g++) a.fillRect(16, 38 + g * 16, 90 + g * 37 % 80, 6);
    a.fillStyle = "rgba(255,200,150,0.8)", a.beginPath(), a.arc(200, 74, 28, 0, Math.PI * 2), a.fill();
  }) }));
  t.position.set(-0.2, 1.12, -0.223), e.add(t), e.add(De(0.46, 0.02, 0.15, 8e-3, qt("#e9e6ee", 0.5), -0.2, 0.785, 0.08));
  const i = new ue(new Mi(0.42, 0.3), new qe({ roughness: 0.8, map: on(256, 182, (a) => {
    a.fillStyle = "#efe4c8", a.fillRect(0, 0, 256, 182), a.strokeStyle = "#8fb3c9", a.lineWidth = 10, a.beginPath(), a.moveTo(0, 120), a.bezierCurveTo(70, 90, 140, 160, 256, 110), a.stroke(), a.strokeStyle = "#b9a98a", a.lineWidth = 2;
    for (let r = 0; r < 8; r++) a.beginPath(), a.moveTo(r * 34, 0), a.lineTo(r * 34 + 20, 182), a.stroke();
    a.strokeStyle = "#d9463f", a.lineWidth = 3;
    for (const [r, g] of [[70, 60], [170, 70], [200, 140]]) a.beginPath(), a.arc(r, g, 12, 0, Math.PI * 2), a.stroke();
    a.setLineDash([5, 5]), a.beginPath(), a.moveTo(70, 60), a.lineTo(170, 70), a.lineTo(200, 140), a.stroke();
  }) }));
  i.rotation.x = -Math.PI / 2, i.rotation.z = 0.12, i.position.set(0.4, 0.778, 0.12), e.add(i), e.add(De(0.08, 0.012, 0.16, 8e-3, qt("#15161b", 0.25), 0.66, 0.782, -0.18));
  const n = new ue(new Mi(0.07, 0.15), EQ("#9ec5ff", 0.5));
  n.rotation.x = -Math.PI / 2, n.position.set(0.66, 0.789, -0.18), e.add(n);
  const s = Ll([[0, 0], [0.04, 0], [0.042, 0.1], [0.038, 0.1], [0.035, 6e-3], [0, 6e-3]], qt("#f2c4b8", 0.35));
  return s.position.set(-0.68, 0.775, 0.1), e.add(s), e;
}, aXA = () => {
  const e = new At(), A = ei("#d8c3a5");
  e.add(De(1.3, 0.66, 0.5, 0.03, A, 0, 0.45, 0)), Dp(e, 1.24, 0.44, 0.12, ei("#8a6a4c"), 0.05, 0.022);
  for (const s of [-0.42, 0, 0.42]) e.add(De(0.4, 0.56, 0.02, 0.012, ei("#e6d4b8"), s, 0.45, 0.255)), e.add(vs(0.02, si("#b08d57"), s, 0.6, 0.275));
  ["#f4a6a0", "#9fc5e8", "#f6d58e"].forEach((s, a) => {
    const r = new At();
    r.add(De(0.12, 6e-3, 0.145, 3e-3, qt("#fbfaf6", 0.6)));
    const g = new ue(new Mi(0.1, 0.1), qt(s, 0.6));
    g.rotation.x = -Math.PI / 2, g.position.set(0, 4e-3, -0.012), r.add(g), r.position.set(-0.36 + a * 0.03, 0.785 + a * 7e-3, 0.02), r.rotation.y = -0.3 + a * 0.3, e.add(r);
  });
  const i = new At();
  i.add(De(0.3, 0.02, 0.2, 6e-3, ei("#8a6a4c"), 0, 0.01, 0));
  for (const [s, a, r, g] of [[0, -0.095, 0.3, 0.012], [0, 0.095, 0.3, 0.012], [-0.145, 0, 0.012, 0.2], [0.145, 0, 0.012, 0.2]]) i.add(De(r, 0.07, g, 4e-3, ei("#8a6a4c"), s, 0.04, a));
  for (let s = 0; s < 3; s++) {
    const a = De(0.24, 6e-3, 0.14, 3e-3, qt(s === 2 ? "#fff3e6" : "#f3efe6", 0.7), 0, 0.03 + s * 8e-3, 0);
    a.rotation.y = (s - 1) * 0.08, i.add(a);
  }
  i.add(St(0.016, 0.016, 6e-3, qt("#c0392b", 0.4), 0.02, 0.052, 0.02, 24)), i.position.set(0.3, 0.78, 0), e.add(i);
  const n = sgA(0.05);
  return n.position.set(-0.05, 0.78, -0.1), e.add(n), e;
}, oXA = () => {
  const e = new At(), A = yn("#c9a24a");
  e.add(De(0.8, 0.22, 0.75, 0.08, A, 0, 0.36, 0.02));
  const t = De(0.8, 0.62, 0.2, 0.1, A, 0, 0.72, -0.3);
  t.rotation.x = -0.18, e.add(t);
  for (const i of [-0.42, 0.42]) e.add(De(0.16, 0.38, 0.75, 0.08, A, i, 0.5, 0.02));
  return e.add(De(0.66, 0.1, 0.6, 0.05, yn("#d8b562"), 0, 0.51, 0.06)), Dp(e, 0.8, 0.7, 0.25, ei("#5a3d2a"), 0.07, 0.022), e;
}, rXA = () => {
  const e = new At();
  e.add(St(0.16, 0.18, 0.03, si("#2b2d33"), 0, 0.015, 0)), e.add(St(0.012, 0.012, 1.45, si("#c9a86a", 0.25), 0, 0.74, 0, 24));
  const A = new qe({ color: "#f3e3c3", emissive: "#ffcf8a", emissiveIntensity: 0.6, roughness: 0.9, side: As });
  A.userData.on = 0.6;
  const t = Ll([[0.22, 0], [0.13, 0.3]], A);
  t.position.y = 1.32, e.add(t);
  const i = EQ("#ffe2b0", 1.8);
  e.add(vs(0.05, i, 0, 1.36, 0));
  const n = new oo("#ffc77a", 6, 6, 1.6);
  return n.position.set(0, 1.35, 0), e.add(n), e.userData.parts = { light: n, glow: [A, i] }, e;
}, gXA = () => {
  const e = new At();
  e.add(Ll([[0, 0], [0.17, 0], [0.22, 0.38], [0.24, 0.4], [0.24, 0.42], [0.2, 0.42], [0.19, 0.38], [0, 0.36]], qt("#c46c4a", 0.7))), e.add(St(0.19, 0.19, 0.01, yn("#3b2a20"), 0, 0.38, 0));
  const A = new du();
  A.moveTo(0, 0), A.bezierCurveTo(0.14, 0.08, 0.16, 0.32, 0, 0.46), A.bezierCurveTo(-0.16, 0.32, -0.14, 0.08, 0, 0);
  const t = new SM(A, 16), i = t.attributes.position;
  for (let g = 0; g < i.count; g++) i.setZ(g, -Math.pow(i.getY(g), 2) * 0.9);
  t.computeVertexNormals();
  const n = new qe({ color: "#3f8f5a", roughness: 0.6, side: As }), s = new qe({ color: "#5aa86f", roughness: 0.6, side: As }), a = NM(4), r = new qe({ color: "#4c7a3f", roughness: 0.7 });
  for (let g = 0; g < 11; g++) {
    const I = g / 11 * Math.PI * 2 + a() * 0.4, C = 0.55 + a() * 0.55, B = 0.35 + a() * 0.45, c = St(8e-3, 0.01, C, r, 0, 0, 0, 8), E = new At();
    c.position.y = C / 2, E.add(c);
    const d = new ue(t, g % 2 ? n : s);
    d.position.y = C, d.rotation.x = -0.6 - a() * 0.5, d.scale.setScalar(0.8 + a() * 0.5), E.add(d), E.rotation.order = "YXZ", E.rotation.set(B * 0.8, I, 0), E.position.y = 0.38, e.add(E);
  }
  return e.userData.parts = { breathe: e }, e;
}, lXA = () => {
  const e = new At(), A = ei("#7a5a40"), t = 1.85;
  for (const B of [-0.59, 0.59]) e.add(De(0.04, t, 0.4, 0.012, A, B, t / 2, 0));
  e.add(De(1.22, 0.04, 0.4, 0.012, A, 0, t, 0)), e.add(De(1.18, t - 0.04, 0.02, 5e-3, ei("#5e4430"), 0, t / 2, -0.19));
  const i = [0.04, 0.42, 0.8, 1.18, 1.52];
  for (const B of i) e.add(De(1.18, 0.03, 0.38, 0.01, A, 0, B, 0));
  const n = NM(12), s = ["#c0504d", "#4f6d9b", "#e0b04a", "#6a9a6f", "#8e5d9e", "#d9d3c7", "#2f3640", "#d98c5f"].map((B) => new tt(B)), a = new yp(1, 1, 1, 2, 0.08), r = new pm(a, new qe({ roughness: 0.7 }), 80), g = new Qt();
  let I = 0;
  for (const B of i.slice(0, 4)) {
    let c = -0.54;
    for (; c < 0.5 && I < 80; ) {
      const E = 0.03 + n() * 0.035, d = 0.2 + n() * 0.12, f = n() < 0.08 ? 0.25 : 0;
      g.compose(new uA(c + E / 2, B + 0.015 + d / 2, 0.02), new Sa().setFromEuler(new yg(0, 0, f)), new uA(E, d, 0.24 + n() * 0.06)), r.setMatrixAt(I, g), r.setColorAt(I, s[Math.floor(n() * s.length)]), I++, c += E + 4e-3 + (f ? 0.06 : 0), n() < 0.06 && (c += 0.12);
    }
  }
  r.count = I, r.castShadow = true, e.add(r);
  const C = sgA(0.07);
  return C.position.set(0.3, 1.54, 0), e.add(C), e;
}, IXA = () => {
  const e = new At(), A = new du(), t = 2.5, i = 1.7, n = 0.3;
  A.moveTo(-t / 2 + n, -i / 2), A.lineTo(t / 2 - n, -i / 2), A.quadraticCurveTo(t / 2, -i / 2, t / 2, -i / 2 + n), A.lineTo(t / 2, i / 2 - n), A.quadraticCurveTo(t / 2, i / 2, t / 2 - n, i / 2), A.lineTo(-t / 2 + n, i / 2), A.quadraticCurveTo(-t / 2, i / 2, -t / 2, i / 2 - n), A.lineTo(-t / 2, -i / 2 + n), A.quadraticCurveTo(-t / 2, -i / 2, -t / 2 + n, -i / 2);
  const s = new fp(A, { depth: 0.012, bevelEnabled: true, bevelThickness: 6e-3, bevelSize: 0.01, bevelSegments: 3, curveSegments: 16 }), a = on(512, 348, (I) => {
    I.fillStyle = "#c9b7d9", I.fillRect(0, 0, 512, 348), I.strokeStyle = "#f3e9f7", I.lineWidth = 10, I.strokeRect(24, 24, 464, 300), I.strokeStyle = "#9b83b8", I.lineWidth = 4, I.strokeRect(44, 44, 424, 260), I.fillStyle = "rgba(255,255,255,0.18)";
    for (let C = 0; C < 9; C++) for (let B = 0; B < 6; B++) I.beginPath(), I.arc(80 + C * 44, 80 + B * 40, 6, 0, Math.PI * 2), I.fill();
  }), r = s.attributes.uv;
  for (let I = 0; I < r.count; I++) r.setXY(I, (r.getX(I) + t / 2) / t, (r.getY(I) + i / 2) / i);
  const g = new ue(s, new qe({ map: a, roughness: 1 }));
  return g.rotation.x = -Math.PI / 2, g.position.y = 2e-3, g.receiveShadow = true, e.add(g), e;
}, cXA = () => {
  const e = new At(), A = qt("#cfc6bb", 0.85);
  e.add(De(1.4, 0.12, 0.5, 0.03, A, 0, 0.06, 0));
  for (const a of [-0.55, 0.55]) e.add(De(0.3, 0.9, 0.46, 0.04, A, a, 0.55, 0));
  e.add(De(1.4, 0.28, 0.46, 0.04, A, 0, 1.06, 0)), e.add(De(1.56, 0.06, 0.56, 0.02, ei("#5e4430"), 0, 1.23, 0.02)), e.add(De(0.8, 0.82, 0.05, 0.01, qt("#1c1714", 0.9), 0, 0.53, -0.2));
  const t = ei("#4a3122");
  for (const [a, r] of [[-0.12, 0.2], [0.12, -0.25], [0, 0]]) {
    const g = St(0.05, 0.05, 0.55, t, a, 0.2 + (a === 0 ? 0.06 : 0), 0, 20);
    g.rotation.set(Math.PI / 2, 0, r), g.rotation.z = Math.PI / 2 + r, e.add(g);
  }
  const i = [], n = [EQ("#ff7a2a", 1.8), EQ("#ffc24a", 2.2)];
  for (let a = 0; a < 5; a++) {
    const r = new ue(new Qu(0.07 + a % 2 * 0.03, 0.32 - a % 3 * 0.06, 24), n[a % 2]);
    r.position.set(-0.16 + a * 0.08, 0.38, 0.02), i.push(r), e.add(r);
  }
  const s = new oo("#ff8a3d", 5, 5, 1.6);
  s.position.set(0, 0.5, 0.35), e.add(s);
  for (const a of [-0.5, -0.42, 0.45]) e.add(St(0.025, 0.025, 0.12 + (a > 0 ? 0.05 : 0), qt("#f4efe6", 0.6), a, 1.31 + (a > 0 ? 0.025 : 0), 0.05, 20));
  return e.userData.parts = { light: s, flames: i, glow: n }, e;
}, CXA = () => {
  const e = new At();
  e.add(De(0.9, 0.5, 0.48, 0.03, ei("#a8794f"), 0, 0.37, 0)), Dp(e, 0.86, 0.44, 0.12, si("#2b2d33"), 0.04, 0.015), e.add(De(0.82, 0.34, 0.02, 0.01, ei("#7a5538"), 0, 0.37, -0.22)), ["#e07a5f", "#3d405b", "#81b29a", "#f2cc8f", "#9d4edd", "#ef476f"].forEach((s, a) => e.add(De(0.012, 0.3, 0.3, 4e-3, qt(s, 0.6), -0.36 + a * 0.022, 0.36, 0.02))), e.add(De(0.5, 0.08, 0.38, 0.02, ei("#3a2a20"), 0.12, 0.66, 0)), e.add(St(0.16, 0.16, 0.02, si("#9ca3ad", 0.35), 0.06, 0.71, 0));
  const t = new At();
  t.add(St(0.15, 0.15, 6e-3, qt("#121212", 0.25), 0, 0, 0, 64)), t.add(St(0.05, 0.05, 7e-3, qt("#e8a87c", 0.5), 0, 1e-3, 0, 32)), t.add(St(6e-3, 6e-3, 0.03, si("#ddd"), 0, 0.01, 0, 12)), t.position.set(0.06, 0.724, 0), e.add(t);
  const i = new At();
  i.add(St(0.025, 0.03, 0.04, si("#c9ccd3"), 0, 0.02, 0, 24));
  const n = St(6e-3, 6e-3, 0.26, si("#d7dae0"), 0, 0.05, -0.12, 12);
  return n.rotation.x = Math.PI / 2, i.add(n), i.position.set(0.3, 0.7, 0.08), i.rotation.y = 0.55, e.add(i), e.userData.parts = { spin: t }, e;
}, uXA = () => {
  const e = new At(), A = si("#2b2d33", 0.4);
  for (const s of [0.25, 0.75]) e.add(De(0.6, 0.03, 0.45, 0.01, ei("#c8a982"), 0, s, 0));
  for (const s of [-1, 1]) for (const a of [-1, 1]) e.add(St(0.012, 0.012, 0.78, A, s * 0.27, 0.39, a * 0.2, 16));
  for (const s of [-1, 1]) for (const a of [-1, 1]) e.add(vs(0.025, qt("#222", 0.6), s * 0.27, 0.025, a * 0.2));
  e.add(De(0.32, 0.36, 0.3, 0.04, si("#d0d4da", 0.25), -0.04, 0.95, -0.02)), e.add(De(0.32, 0.05, 0.3, 0.02, qt("#d9463f", 0.4), -0.04, 1.155, -0.02)), e.add(St(0.04, 0.035, 0.05, si("#3a3d45"), -0.04, 0.86, 0.15, 24)), e.add(De(0.22, 0.02, 0.1, 6e-3, si("#9ca3ad"), -0.04, 0.78, 0.13));
  const t = Ll([[0, 0], [0.03, 0], [0.035, 0.06], [0.031, 0.06], [0, 5e-3]], qt("#fbf7f0", 0.3));
  t.position.set(0.2, 0.765, 0.05), e.add(t);
  const i = new At(), n = new qe({ color: "#fff", transparent: true, opacity: 0.35, roughness: 1, depthWrite: false });
  for (let s = 0; s < 3; s++) i.add(vs(0.02 + s * 8e-3, n, 0.2 + (s - 1) * 0.01, 0.84 + s * 0.06, 0.05));
  return i.visible = false, e.add(i), e.userData.parts = { steam: i }, e;
}, BXA = () => {
  const e = new At();
  e.add(De(0.6, 0.04, 0.34, 0.012, ei("#e6d4b8"), 0, 0.72, 0)), Dp(e, 0.56, 0.3, 0.7, ei("#b08d6a"), 0.04, 0.016);
  const A = new At();
  A.add(De(0.32, 0.4, 0.03, 0.012, ei("#2f2520")));
  const t = new ue(new Mi(0.26, 0.34), new qe({ roughness: 0.5, map: on(156, 204, (n) => {
    const s = n.createLinearGradient(0, 0, 0, 204);
    s.addColorStop(0, "#ffb38a"), s.addColorStop(0.55, "#e77a9a"), s.addColorStop(1, "#4a3f6b"), n.fillStyle = s, n.fillRect(0, 0, 156, 204), n.fillStyle = "#ffe6b3", n.beginPath(), n.arc(78, 110, 26, 0, Math.PI * 2), n.fill(), n.fillStyle = "#2a2140", n.fillRect(0, 150, 156, 54);
    for (const a of [58, 98]) n.beginPath(), n.arc(a, 128, 9, 0, Math.PI * 2), n.fill(), n.fillRect(a - 9, 136, 18, 20);
  }) }));
  t.position.z = 0.016, A.add(t), A.position.set(-0.08, 0.95, -0.02), A.rotation.set(-0.12, 0.15, 0), e.add(A);
  const i = De(0.09, 5e-3, 0.11, 2e-3, qt("#fbfaf6", 0.6), 0.17, 0.745, 0.06);
  return i.rotation.y = 0.4, e.add(i), e;
}, EXA = () => {
  const e = new At(), A = new ue(new Ec(0.3, 0.09, 24, 64), yn("#9fb4c7"));
  A.rotation.x = Math.PI / 2, A.position.y = 0.1, e.add(A), e.add(St(0.3, 0.3, 0.08, yn("#c9d6e3"), 0, 0.05, 0, 48));
  const t = new At(), i = yn("#e8a25a"), n = vs(0.17, i, 0, 0.2, 0);
  n.scale.set(1.25, 0.7, 1), t.add(n), t.add(vs(0.1, i, 0.17, 0.25, 0.08));
  for (const a of [-1, 1]) {
    const r = new ue(new Qu(0.035, 0.07, 16), i);
    r.position.set(0.17 + a * 0.05, 0.34, 0.08), r.rotation.z = -a * 0.3, t.add(r);
  }
  const s = new ue(new Ec(0.16, 0.03, 12, 32, Math.PI * 1.1), i);
  s.rotation.set(Math.PI / 2, 0, 0.6), s.position.y = 0.16, t.add(s);
  for (const a of [-1, 1]) t.add(vs(0.012, qt("#2a1f18", 0.3), 0.24 + a * 0.02, 0.27, 0.15));
  return e.add(t), e.userData.parts = { breathe: t }, e;
}, QXA = () => {
  const e = new At(), A = si("#2b2d33", 0.4);
  for (const r of [-1, 1]) {
    const g = St(8e-3, 8e-3, 0.5, A, r * 0.12, 0.22, 0.05, 12);
    g.rotation.z = r * 0.3, e.add(g);
  }
  const t = new du();
  t.moveTo(0, -0.24), t.bezierCurveTo(0.2, -0.24, 0.22, -0.02, 0.12, 0.02), t.bezierCurveTo(0.16, 0.08, 0.17, 0.22, 0, 0.24), t.bezierCurveTo(-0.17, 0.22, -0.16, 0.08, -0.12, 0.02), t.bezierCurveTo(-0.22, -0.02, -0.2, -0.24, 0, -0.24);
  const i = new qb();
  i.absarc(0, 0.06, 0.045, 0, Math.PI * 2, true), t.holes.push(i);
  const n = new At(), s = new ue(new fp(t, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 4, curveSegments: 32 }), ei("#d9a35b"));
  s.position.z = -0.04, n.add(s), n.add(St(0.046, 0.046, 0.07, qt("#1a1410", 0.9), 0, 0.06, 0, 32).rotateX(Math.PI / 2)), n.add(De(0.05, 0.5, 0.03, 0.01, ei("#5e3d26"), 0, 0.48, 0.03)), n.add(De(0.07, 0.13, 0.025, 0.01, ei("#3a2618"), 0, 0.78, 0.025));
  const a = si("#e9e6dd", 0.2);
  for (let r = 0; r < 6; r++) n.add(St(15e-4, 15e-4, 0.85, a, -0.015 + r * 6e-3, 0.36, 0.055, 6));
  return n.position.set(0, 0.3, 0), n.rotation.x = -0.25, e.add(n), e.userData.parts = { strum: n }, e;
}, dXA = () => {
  const e = new At();
  e.add(Ll([[0, 0], [0.1, 0], [0.13, 0.1], [0.08, 0.3], [0.09, 0.34], [0.07, 0.34], [0, 0.3]], new Lr({ color: "#a9c7d9", roughness: 0.1, transmission: 0, transparent: true, opacity: 0.75 })));
  const A = new qe({ color: "#6b5444", roughness: 0.9 }), t = [], i = NM(3);
  for (let a = 0; a < 4; a++) {
    const r = a * 1.6, g = new bM([new uA(0, 0.3, 0), new uA(Math.cos(r) * 0.08, 0.7, Math.sin(r) * 0.08), new uA(Math.cos(r) * 0.22, 1.1 + i() * 0.2, Math.sin(r) * 0.22)]);
    e.add(new ue(new mp(g, 24, 8e-3, 8), A)), t.push(...g.getPoints(6).slice(2));
  }
  const n = [];
  t.forEach((a, r) => {
    const g = EQ(r % 3 === 0 ? "#ffd27a" : "#fff1c9", 2.5);
    n.push(g), e.add(vs(0.014, g, a.x, a.y, a.z));
  });
  const s = new oo("#ffd9a0", 1.6, 3, 1.8);
  return s.position.set(0, 0.9, 0), e.add(s), e.userData.parts = { bulbs: n, light: s }, e;
}, hXA = () => {
  const e = new At(), A = new pl(0.55, 64, 40), t = A.attributes.position;
  for (let n = 0; n < t.count; n++) {
    const s = t.getX(n);
    let a = t.getY(n);
    const r = t.getZ(n);
    a = a < 0 ? a * 0.55 : a * 0.75;
    const g = Math.hypot(s, r + 0.08);
    a > 0 && (a -= Math.max(0, 0.22 - g) * 0.9), t.setXYZ(n, s * (1 + Math.max(0, -a) * 0.15), a, r * (1 + Math.max(0, -a) * 0.15));
  }
  A.computeVertexNormals();
  const i = new ue(A, yn("#b07f8f"));
  return i.position.y = 0.3, e.add(i), e;
}, fXA = () => {
  const e = new At(), A = ei("#5e3d26");
  e.add(De(0.5, 0.18, 0.34, 0.03, A, 0, 0.09, 0)), e.add(De(0.4, 1.3, 0.28, 0.03, A, 0, 0.83, 0)), e.add(De(0.5, 0.5, 0.34, 0.06, A, 0, 1.68, 0));
  const t = new ue(new VT(0.18, 64), new qe({ roughness: 0.4, map: on(256, 256, (s) => {
    s.fillStyle = "#f6efe0", s.beginPath(), s.arc(128, 128, 128, 0, Math.PI * 2), s.fill(), s.fillStyle = "#3a2a20";
    for (let a = 0; a < 12; a++) {
      const r = a / 12 * Math.PI * 2;
      s.fillRect(128 + Math.sin(r) * 104 - 3, 128 - Math.cos(r) * 104 - 10, 6, 20);
    }
    s.strokeStyle = "#2a1f18", s.lineCap = "round", s.lineWidth = 8, s.beginPath(), s.moveTo(128, 128), s.lineTo(178, 98), s.stroke(), s.lineWidth = 5, s.beginPath(), s.moveTo(128, 128), s.lineTo(118, 43), s.stroke();
  }) }));
  t.position.set(0, 1.7, 0.172), e.add(t), e.add(new ue(new Ec(0.185, 0.015, 16, 64), si("#c9a86a", 0.25)).translateY(1.7).translateZ(0.172));
  const i = new ue(new Mi(0.28, 0.9), new qe({ color: "#cfe3f0", transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.2 }));
  i.position.set(0, 0.85, 0.145), e.add(i);
  const n = new At();
  return n.add(St(6e-3, 6e-3, 0.6, si("#c9a86a", 0.25), 0, -0.3, 0, 12)), n.add(St(0.07, 0.07, 0.015, si("#d9b874", 0.2), 0, -0.62, 0, 40).rotateX(Math.PI / 2)), n.position.set(0, 1.32, 0.08), e.add(n), e.userData.parts = { swing: n }, e;
}, mXA = () => {
  const e = new At();
  e.add(St(0.32, 0.32, 0.03, ei("#e6d4b8"), 0, 0.6, 0, 64)), e.add(St(0.03, 0.04, 0.58, ei("#b08d6a"), 0, 0.3, 0, 24)), e.add(St(0.18, 0.2, 0.02, ei("#b08d6a"), 0, 0.01, 0, 48)), e.add(St(0.2, 0.2, 0.012, qt("#f4f1ea", 0.3), 0, 0.622, 0, 64)), e.add(St(0.15, 0.15, 0.12, qt("#fff4ea", 0.6), 0, 0.69, 0, 64)), e.add(new ue(new Ec(0.15, 0.018, 16, 64), qt("#ffd9e2", 0.6)).rotateX(Math.PI / 2).translateZ(-0.75));
  for (let n = 0; n < 8; n++) {
    const s = n / 8 * Math.PI * 2;
    e.add(vs(0.022, qt("#e23a4f", 0.35), Math.cos(s) * 0.11, 0.765, Math.sin(s) * 0.11));
  }
  e.add(St(8e-3, 8e-3, 0.08, qt("#9fd3f0", 0.5), 0, 0.79, 0, 12));
  const A = EQ("#ffb347", 1.4), t = new ue(new Qu(0.012, 0.035, 16), A);
  t.position.set(0, 0.848, 0), e.add(t);
  const i = new oo("#ffb05a", 0.8, 2, 2);
  return i.position.set(0, 0.9, 0), e.add(i), e.userData.parts = { light: i, flames: [t], glow: [A] }, e;
}, pXA = () => {
  const e = new At(), A = ei("#6b4a33");
  for (let s = 0; s < 3; s++) {
    const a = s / 3 * Math.PI * 2, r = St(0.014, 0.012, 1, A, Math.cos(a) * 0.17, 0.47, Math.sin(a) * 0.17, 16);
    r.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35), e.add(r);
  }
  const t = new At(), i = St(0.05, 0.065, 0.75, qt("#1f2a44", 0.3), 0, 0, 0, 48);
  i.rotation.z = Math.PI / 2, t.add(i);
  for (const s of [-0.3, 0.3]) t.add(new ue(new Ec(0.066, 0.01, 12, 48), si("#c9a86a", 0.25)).rotateY(Math.PI / 2).translateZ(s));
  const n = St(0.015, 0.015, 0.1, si("#2b2d33"), -0.38, 0.03, 0, 16);
  return n.rotation.z = Math.PI / 2, t.add(n), t.position.y = 0.98, t.rotation.z = 0.35, e.add(t), e.userData.parts = { tilt: t }, e;
}, wXA = () => {
  const e = new At(), A = ei("#c8a77e");
  e.add(De(1.84, 0.08, 1.34, 0.02, ei("#7a5a40"), 0.02, 0.04, 0)), e.add(De(1.95, 0.2, 1.46, 0.04, A, 0, 0.18, 0)), e.add(De(1.82, 0.2, 1.36, 0.08, yn("#f4efe6"), 0.04, 0.38, 0));
  const t = new yp(1.28, 0.1, 1.44, 6, 0.045), i = t.attributes.position;
  for (let a = 0; a < i.count; a++) i.getY(a) > 0.02 && i.setY(a, i.getY(a) + Math.sin(i.getX(a) * 9) * 0.012 + Math.cos(i.getZ(a) * 7) * 8e-3);
  t.computeVertexNormals();
  const n = new ue(t, yn("#9db8c9"));
  n.position.set(0.33, 0.52, 0), e.add(n);
  for (const a of [-1, 1]) e.add(De(1.28, 0.24, 0.04, 0.02, yn("#9db8c9"), 0.33, 0.42, a * 0.72));
  e.add(De(0.2, 0.12, 1.46, 0.05, yn("#c4d6e2"), -0.3, 0.55, 0));
  for (const a of [-0.33, 0.33]) {
    const r = De(0.36, 0.13, 0.56, 0.065, yn("#fbfaf6"), -0.68, 0.54, a);
    r.rotation.z = 0.12, e.add(r);
  }
  e.add(De(0.3, 0.05, 1.3, 0.025, yn("#d9a07a"), 0.76, 0.6, 0));
  const s = ei("#b8946a");
  e.add(De(0.08, 0.92, 0.07, 0.02, s, -0.97, 0.52, -0.74)), e.add(De(0.08, 0.92, 0.07, 0.02, s, -0.97, 0.52, 0.74)), e.add(De(0.1, 0.07, 1.56, 0.02, s, -0.97, 0.98, 0)), e.add(De(0.07, 0.06, 1.48, 0.02, s, -0.97, 0.36, 0));
  for (let a = 0; a < 9; a++) e.add(De(0.04, 0.58, 0.05, 0.01, A, -0.97, 0.66, -0.6 + a * 0.15));
  return e;
}, yXA = () => {
  const e = new At(), A = si("#26282d", 0.45);
  e.add(De(1.2, 0.05, 0.72, 0.015, ei("#7c5236"), 0, 0.74, 0));
  for (const a of [-1, 1]) {
    for (const r of [-1, 1]) {
      const g = De(0.04, 0.74, 0.04, 8e-3, A, a * 0.52, 0.36, r * 0.24);
      g.rotation.x = r * 0.12, e.add(g);
    }
    e.add(De(0.04, 0.04, 0.62, 8e-3, A, a * 0.52, 0.7, 0)), e.add(De(0.04, 0.04, 0.56, 8e-3, A, a * 0.52, 0.12, 0));
  }
  e.add(De(1.04, 0.03, 0.03, 8e-3, A, 0, 0.12, 0));
  const t = qt("#f6f2ea", 0.3);
  for (const a of [-1, 1]) {
    e.add(St(0.12, 0.1, 0.014, t, 0.08 * a, 0.772, a * 0.2, 48));
    const r = Ll([[0, 0], [0.035, 0], [0.065, 0.05], [0.06, 0.052], [0, 0.012]], t, 48);
    r.position.set(0.08 * a, 0.78, a * 0.2), e.add(r), e.add(ngA(vs(0.05, qt("#fbfbf6", 0.8), 0.08 * a, 0.805, a * 0.2), 1, 0.45, 1));
    for (const g of [-0.012, 0.012]) {
      const I = St(4e-3, 3e-3, 0.22, ei("#3b2a20"), 0.08 * a + 0.16 + g, 0.775, a * 0.2, 8);
      I.rotation.x = Math.PI / 2, e.add(I);
    }
  }
  e.add(Ll([[0, 0], [0.11, 0], [0.12, 0.09], [0.115, 0.09], [0, 0.02]], si("#3a3d45", 0.5), 48).translateY(0.765));
  for (const a of [-1, 1]) e.add(De(0.04, 0.02, 0.03, 8e-3, si("#3a3d45", 0.5), a * 0.135, 0.84, 0));
  e.add(Ll([[0, 0.03], [0.1, 0], [0.118, -5e-3], [0.118, 0], [0, 0.035]], si("#4a4d55", 0.4), 48).translateY(0.86)), e.add(vs(0.016, ei("#3b2a20"), 0, 0.9, 0));
  const i = new At(), n = new qe({ color: "#fff", transparent: true, opacity: 0.32, roughness: 1, depthWrite: false });
  for (let a = 0; a < 3; a++) i.add(vs(0.025 + a * 0.01, n, (a - 1) * 0.02, 0.95 + a * 0.06, 0));
  i.userData.base = 0.95, i.userData.always = true, e.add(i);
  const s = si("#5f6b63", 0.5);
  for (const a of [-1, 1]) {
    const r = new At();
    r.add(De(0.38, 0.035, 0.36, 0.03, s, 0, 0.45, 0));
    const g = De(0.36, 0.3, 0.025, 0.02, s, 0, 0.66, -0.19);
    g.rotation.x = -0.12, r.add(g);
    for (const I of [-1, 1]) for (const C of [-1, 1]) {
      const B = St(0.012, 0.012, 0.46, s, I * 0.16, 0.22, C * 0.15, 12);
      B.rotation.set(C * 0.08, 0, -I * 0.08), r.add(B);
    }
    r.position.set(0, 0, a * 0.56), r.rotation.y = a > 0 ? Math.PI : 0, e.add(r);
  }
  return e.userData.parts = { steam: i }, e;
}, DXA = () => {
  const e = new At(), A = 1.24, t = 0.72, i = 1.96;
  e.add(De(A, 0.08, t, 0.02, qt("#eef0f2", 0.3), 0, 0.04, 0)), e.add(St(0.035, 0.035, 4e-3, si("#9ca3ad", 0.3), 0.3, 0.082, 0.05, 24));
  const n = on(256, 512, (d) => {
    d.fillStyle = "#c9cfcf", d.fillRect(0, 0, 256, 512);
    for (let f = 0; f < 16; f++) {
      const m = f % 2 ? 32 : 0;
      for (let p = -64; p < 256; p += 64) {
        const y = 150 + (f * 7 + p) % 5 * 6;
        d.fillStyle = `rgb(${y - 30},${y - 18},${y - 16})`, d.fillRect(p + m + 2, f * 32 + 2, 60, 28);
      }
    }
  }), s = new qe({ map: n, roughness: 0.35 });
  e.add(De(A, i, 0.05, 0.01, s, 0, i / 2 + 0.04, -t / 2 + 0.025)), e.add(De(0.05, i, t, 0.01, s, -A / 2 + 0.025, i / 2 + 0.04, 0));
  const a = si("#1d1f23", 0.5), r = new qe({ color: "#cfe8f0", transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false, side: As }), g = new ue(new Mi(A - 0.06, i - 0.1), r);
  g.position.set(0.01, i / 2 + 0.06, t / 2 - 0.02), e.add(g);
  const I = new ue(new Mi(t - 0.06, i - 0.1), r);
  I.rotation.y = Math.PI / 2, I.position.set(A / 2 - 0.02, i / 2 + 0.06, 0.01), e.add(I), e.add(De(A, 0.03, 0.03, 6e-3, a, 0, i + 0.03, t / 2 - 0.02)), e.add(De(0.03, 0.03, t, 6e-3, a, A / 2 - 0.02, i + 0.03, 0));
  for (const d of [-A / 2 + 0.05, 0.05, A / 2 - 0.02]) e.add(De(0.03, i, 0.03, 6e-3, a, d, i / 2 + 0.06, t / 2 - 0.02));
  e.add(De(0.03, i, 0.03, 6e-3, a, A / 2 - 0.02, i / 2 + 0.06, -t / 2 + 0.05)), e.add(De(0.02, 0.3, 0.03, 8e-3, si("#c9ccd3", 0.25), 0, 1.05, t / 2 + 0.01));
  const C = si("#d7dae0", 0.2), B = St(0.014, 0.014, 0.32, C, 0.1, 1.86, -t / 2 + 0.2, 16);
  B.rotation.x = Math.PI / 2, e.add(B), e.add(St(0.13, 0.13, 0.016, C, 0.1, 1.84, -t / 2 + 0.36, 48)), e.add(St(0.12, 0.12, 4e-3, qt("#2a2d33", 0.4), 0.1, 1.83, -t / 2 + 0.36, 48)), e.add(St(0.05, 0.05, 0.03, C, 0.1, 1.05, -t / 2 + 0.06, 32).rotateX(Math.PI / 2)), e.add(De(0.12, 0.02, 0.02, 6e-3, C, 0.15, 1.05, -t / 2 + 0.09)), e.add(De(0.02, 0.025, 0.32, 6e-3, qt("#f6f6f4", 0.3), -A / 2 + 0.06, 1.15, -0.05)), ["#7fb7a8", "#f2c38f", "#e07a7a"].forEach((d, f) => e.add(St(0.025, 0.025, 0.12 - f * 0.02, qt(d, 0.35), -A / 2 + 0.07, 1.22 - f * 0.01, -0.16 + f * 0.1, 24)));
  const c = new At(), E = new qe({ color: "#fff", transparent: true, opacity: 0.28, roughness: 1, depthWrite: false });
  for (let d = 0; d < 4; d++) c.add(vs(0.09 + d * 0.03, E, (d % 2 ? 0.12 : -0.05) + 0.05, 1.3 + d * 0.12, -0.05 + d % 2 * 0.08));
  return c.userData.base = 1.3, c.userData.step = 0.12, c.visible = false, e.add(c), e.userData.parts = { steam: c }, e;
};
function agA(e = "給你") {
  const A = new At(), t = new qe({ roughness: 0.55, map: on(256, 256, (g) => {
    g.fillStyle = "#f3b6c4", g.fillRect(0, 0, 256, 256), g.fillStyle = "rgba(255,255,255,0.75)";
    for (let I = 0; I < 8; I++) for (let C = 0; C < 8; C++) g.beginPath(), g.arc(16 + I * 32 + C % 2 * 16, 16 + C * 32, 5, 0, Math.PI * 2), g.fill();
  }) }), i = qt("#d94a5a", 0.35);
  A.add(De(1, 0.78, 1, 0.03, t, 0, 0.39, 0)), A.add(De(1.06, 0.18, 1.06, 0.04, t, 0, 0.84, 0));
  for (const g of [0, Math.PI / 2]) {
    const I = new At();
    I.add(De(0.14, 0.79, 1.012, 0.01, i, 0, 0.39, 0)), I.add(De(0.14, 0.19, 1.072, 0.01, i, 0, 0.84, 0)), I.rotation.y = g, A.add(I);
  }
  for (const g of [-1, 1]) {
    const I = new ue(new Ec(0.15, 0.045, 18, 48), i);
    I.scale.set(1.1, 0.75, 0.55), I.rotation.set(0, 0, g * 0.45), I.position.set(g * 0.15, 1.04, 0), A.add(I);
    const C = De(0.1, 0.02, 0.32, 8e-3, i, g * 0.09, 0.94, 0.14);
    C.rotation.set(0.25, g * 0.35, 0), A.add(C);
  }
  A.add(ngA(vs(0.07, i, 0, 1, 0), 1, 0.8, 0.9));
  const n = new At(), s = new ue(new Mi(0.36, 0.2), new qe({ roughness: 0.8, side: As, map: on(288, 160, (g) => {
    g.fillStyle = "#fbf6ea", g.fillRect(0, 0, 288, 160), g.strokeStyle = "#d9c7a6", g.lineWidth = 6, g.strokeRect(8, 8, 272, 144), g.fillStyle = "#d94a5a", g.font = "bold 34px sans-serif", g.textAlign = "center", g.textBaseline = "middle", g.fillText("♥", 144, 46), g.fillStyle = "#4a3a2a", g.font = "bold 40px sans-serif";
    const I = [...e].slice(0, 6).join("");
    g.fillText(I, 144, 106);
  }) }));
  n.add(s);
  const a = St(0.012, 0.012, 4e-3, qt("#d9c7a6", 0.6), 0, 0.075, 2e-3, 16);
  a.rotation.x = Math.PI / 2, n.add(a), n.position.set(0.22, 0.58, 0.515), n.rotation.set(0, 0, -0.18), A.add(n);
  const r = St(4e-3, 4e-3, 0.26, qt("#d9c7a6", 0.6), 0.12, 0.72, 0.512, 8);
  return r.rotation.z = 0.9, A.add(r), A;
}
const hU = { sofa: nXA, desk: sXA, cabinet: aXA, chair: oXA, lamp: rXA, plant: gXA, books: lXA, rug: IXA, fireplace: cXA, record: CXA, coffee: uXA, photo: BXA, cat: EXA, guitar: QXA, stars: dXA, bed: hXA, clock: fXA, cake: mXA, telescope: pXA, bedframe: wXA, dining: yXA, shower: DXA, giftbox: () => agA() }, bXA = "gift:";
function ogA(e, A) {
  const t = A?.model;
  return t && hU[t] ? t : hU[e] ? e : e.startsWith(bXA) || t ? "giftbox" : null;
}
const sF = 0.64, Qz = 0.96;
function SXA(e, A, t = "fit") {
  const i = new ao().setFromObject(e), n = i.getSize(new uA()), s = i.getCenter(new uA());
  let a = A[0] * Qz / Math.max(n.x, 1e-3), r = A[1] * Qz / Math.max(n.z, 1e-3), g;
  t === "flat" ? g = 1 : t === "fill" ? g = Math.min(a, r) : (a = Math.min(sF, a), r = Math.min(sF, r), g = sF);
  const I = new At();
  I.name = "fit", I.scale.set(a, g, r), I.position.set(-s.x * a, -i.min.y * g, -s.z * r), I.add(e);
  const C = new At();
  return C.add(I), C;
}
function MXA(e, A, t) {
  const i = e === "giftbox" ? () => agA(t) : hU[e];
  if (!i) return null;
  const n = i(), s = e === "rug";
  return n.traverse((a) => {
    a.userData.key = A, a.isMesh && (a.castShadow = !s, a.receiveShadow = true);
  }), n;
}
function LXA(e, A) {
  const t = ogA(e, { model: A.model });
  if (!t) return null;
  const i = MXA(t, e, A.label);
  if (!i) return null;
  const n = A.flat || t === "rug" ? "flat" : t === "giftbox" ? "fill" : "fit", s = SXA(i, [A.cells[0] * A.cell[0], A.cells[1] * A.cell[1]], n);
  return s.userData.key = e, s.userData.model = t, s.userData.parts = i.userData.parts ?? {}, s.traverse((a) => a.userData.key ??= e), s;
}
const Zs = 2.2, aE = 0.15;
function Cr(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
function rgA(e, A, t = 16) {
  return on(1024, 1024, (i) => {
    const n = Cr(A), s = 1024 / t;
    for (let a = 0; a < t; a++) {
      let r = -n() * 200;
      for (; r < 1024; ) {
        const g = 220 + n() * 180, I = (n() - 0.5) * 30;
        i.fillStyle = `rgb(${e[0] + I},${e[1] + I},${e[2] + I})`, i.fillRect(r, a * s, g - 3, s - 3), i.fillStyle = "rgba(80,50,25,0.1)";
        for (let C = 0; C < 6; C++) i.fillRect(r, a * s + 8 + C * (s / 7) + n() * 4, g - 3, 1);
        r += g;
      }
    }
  });
}
function NXA(e, A, t = 8) {
  return on(512, 512, (i) => {
    const n = 512 / t;
    i.fillStyle = "#d8d2c6", i.fillRect(0, 0, 512, 512);
    for (let s = 0; s < t; s++) for (let a = 0; a < t; a++) i.fillStyle = (s + a) % 2 ? e : A, i.fillRect(s * n + 2, a * n + 2, n - 4, n - 4), i.fillStyle = "rgba(255,255,255,0.18)", i.fillRect(s * n + 4, a * n + 4, n - 8, 3);
  });
}
function kXA(e, A) {
  return on(512, 256, (t) => {
    t.fillStyle = A, t.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 8; i++) {
      const n = i % 2 ? 32 : 0;
      for (let s = -64; s < 512; s += 64) t.fillStyle = e, t.fillRect(s + n + 2, i * 32 + 2, 60, 28), t.fillStyle = "rgba(255,255,255,0.35)", t.fillRect(s + n + 4, i * 32 + 4, 56, 4);
    }
  });
}
function vXA() {
  return on(1024, 640, (e) => {
    const A = e.createLinearGradient(0, 0, 0, 640);
    A.addColorStop(0, "#0b0f2e"), A.addColorStop(0.6, "#2a1747"), A.addColorStop(1, "#4a1d4f"), e.fillStyle = A, e.fillRect(0, 0, 1024, 640);
    const t = Cr(31);
    for (let i = 0; i < 3; i++) {
      let n = 0;
      for (; n < 1024; ) {
        const s = 50 + t() * 90, a = 160 + t() * (i === 2 ? 420 : 300) - i * 40;
        e.fillStyle = ["#1a1838", "#14122b", "#0c0b1c"][i], e.fillRect(n, 640 - a, s, a);
        for (let r = 640 - a + 10; r < 630; r += 14) for (let g = n + 6; g < n + s - 6; g += 11) t() < 0.22 && (e.fillStyle = ["#ffd38a", "#7fe3ff", "#ff7ad9"][Math.floor(t() * 3)], e.globalAlpha = 0.5 + i * 0.2, e.fillRect(g, r, 5, 7), e.globalAlpha = 1);
        i === 2 && t() < 0.35 && (e.shadowColor = e.fillStyle = t() < 0.5 ? "#ff3fb4" : "#2ff3ff", e.shadowBlur = 18, e.fillRect(n + 8, 640 - a + 20, s - 16, 10), e.shadowBlur = 0), n += s + 4;
      }
    }
  });
}
function RXA() {
  const e = on(256, 256, (A) => {
    A.clearRect(0, 0, 256, 256), A.strokeStyle = "rgba(200,220,255,0.55)", A.lineWidth = 1;
    const t = Cr(77);
    for (let i = 0; i < 70; i++) {
      const n = t() * 256, s = t() * 256, a = 10 + t() * 22;
      A.beginPath(), A.moveTo(n, s), A.lineTo(n - 2, s + a), A.stroke();
    }
  });
  return e.wrapS = e.wrapT = pg, e.repeat.set(2, 1.4), e;
}
function ggA(e, A, t) {
  return on(1024, 640, (i) => {
    const n = Cr(t), s = i.createLinearGradient(0, 0, 0, 640);
    if (e ? (s.addColorStop(0, "#0a1236"), s.addColorStop(0.7, "#2c2a63"), s.addColorStop(1, "#5a3d6e")) : (s.addColorStop(0, "#8fc6f5"), s.addColorStop(0.65, "#cfe6f7"), s.addColorStop(1, "#ffe3cf")), i.fillStyle = s, i.fillRect(0, 0, 1024, 640), e) {
      for (let r = 0; r < 120; r++) {
        i.fillStyle = `rgba(255,255,255,${0.3 + n() * 0.7})`;
        const g = n() < 0.1 ? 3 : 1.6;
        i.fillRect(n() * 1024, n() * 420, g, g);
      }
      const a = i.createRadialGradient(760, 150, 10, 760, 150, 120);
      a.addColorStop(0, "rgba(255,244,214,0.9)"), a.addColorStop(1, "rgba(255,244,214,0)"), i.fillStyle = a, i.fillRect(600, 0, 320, 320), i.fillStyle = "#fff4d6", i.beginPath(), i.arc(760, 150, 46, 0, Math.PI * 2), i.fill();
    } else {
      i.fillStyle = "rgba(255,255,255,0.85)";
      for (let a = 0; a < 7; a++) {
        const r = n() * 1024, g = 60 + n() * 260;
        for (let I = 0; I < 5; I++) i.beginPath(), i.ellipse(r + I * 34, g + Math.sin(I) * 10, 46, 24, 0, 0, Math.PI * 2), i.fill();
      }
    }
    if (A === "roofs") {
      let a = 0;
      for (; a < 1024; ) {
        const r = 80 + n() * 120, g = 90 + n() * 110;
        i.fillStyle = e ? "#1b1a3a" : "#c9b8b0", i.beginPath(), i.moveTo(a, 640), i.lineTo(a, 640 - g), i.lineTo(a + r / 2, 640 - g - 40), i.lineTo(a + r, 640 - g), i.lineTo(a + r, 640), i.fill();
        for (let I = 640 - g + 20; I < 630; I += 26) for (let C = a + 14; C < a + r - 14; C += 24) n() < (e ? 0.35 : 0.2) && (i.fillStyle = e ? "#ffd38a" : "#8aa0b8", i.fillRect(C, I, 9, 12));
        a += r + 6;
      }
    } else {
      i.fillStyle = e ? "#20223f" : "#e8d9c8", i.fillRect(0, 300, 1024, 340);
      for (let a = 330; a < 600; a += 54) for (let r = 30; r < 1e3; r += 70) i.fillStyle = e ? n() < 0.45 ? "#ffcf7a" : "#2c2f52" : "#9fb4c8", i.fillRect(r, a, 36, 32);
      for (let a = 0; a < 9; a++) {
        const r = a * 120 + n() * 40;
        i.fillStyle = e ? "#14281e" : ["#6fae6a", "#5c9b5e", "#83bb72"][a % 3];
        for (let g = 0; g < 4; g++) i.beginPath(), i.arc(r + (g - 1.5) * 28, 520 - g % 2 * 30, 58, 0, Math.PI * 2), i.fill();
      }
    }
  });
}
function vM(e, A, t, i) {
  i.floor.wrapS = i.floor.wrapT = pg, i.floor.repeat.set(A / i.floorRepeat, t / i.floorRepeat);
  const n = new qe({ color: "#3b2c24", roughness: 0.8 }), s = new ue(new Ji(A + 0.3, 0.3, t + 0.3), [n, n, new qe({ map: i.floor, roughness: i.floorRough, metalness: 0.02 }), n, n, n]);
  s.position.y = -0.15, s.receiveShadow = true, e.add(s);
  const a = new qe({ color: i.wall, roughness: 0.92 });
  if (i.left === "wall") {
    const E = new ue(new Ji(aE, Zs, t + 0.3), a);
    E.position.set(-A / 2 - aE / 2, Zs / 2, 0), E.receiveShadow = true, e.add(E);
  }
  const r = (E, d, f, m) => {
    if (E <= 0 || d <= 0) return;
    const p = new ue(new Ji(E, d, aE), a);
    p.position.set(f, m, -t / 2 - aE / 2), p.receiveShadow = p.castShadow = true, e.add(p);
  }, g = -A / 2 - aE, I = A / 2 + aE, C = i.window;
  if (!C) r(I - g, Zs, 0, Zs / 2);
  else {
    const E = C.x - C.w / 2 - g, d = I - (C.x + C.w / 2);
    r(E, Zs, g + E / 2, Zs / 2), r(d, Zs, C.x + C.w / 2 + d / 2, Zs / 2), r(C.w, C.sill, C.x, C.sill / 2), r(C.w, Zs - C.sill - C.h, C.x, C.sill + C.h + (Zs - C.sill - C.h) / 2), FXA(e, t, C);
  }
  const B = new qe({ color: i.trim, roughness: 0.6 }), c = new ue(new Ji(A, 0.08, 0.03), B);
  if (c.position.set(0, 0.04, -t / 2 + 0.015), e.add(c), i.left === "wall") {
    const E = new ue(new Ji(0.03, 0.08, t), B);
    E.position.set(-A / 2 + 0.015, 0.04, 0), e.add(E);
  }
}
function FXA(e, A, t) {
  const i = -A / 2 - 0.08, n = t.sill + t.h / 2, s = new ue(new Mi(t.w + 0.5, t.h + 0.4), new an({ map: t.view }));
  s.position.set(t.x, n, i - 0.25), e.add(s);
  const a = new ue(new Mi(t.w, t.h), new qe({ color: "#9fb7d6", transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.4, depthWrite: false }));
  a.position.set(t.x, n, i + 0.02), e.add(a);
  const r = new qe({ color: t.frame, roughness: 0.5 }), g = (f, m, p, y) => {
    const S = new ue(new Ji(f, m, 0.07), r);
    S.position.set(p, y, i + 0.04), S.castShadow = true, e.add(S);
  };
  g(t.w + 0.1, 0.05, t.x, t.sill), g(t.w + 0.1, 0.05, t.x, t.sill + t.h), g(0.05, t.h + 0.05, t.x - t.w / 2, n), g(0.05, t.h + 0.05, t.x + t.w / 2, n), g(0.035, t.h, t.x, n);
  const I = new ue(new Ji(t.w + 0.25, 0.04, 0.12), r);
  I.position.set(t.x, t.sill - 0.02, -A / 2 + 0.02), I.castShadow = I.receiveShadow = true, e.add(I);
  const C = Zs - 0.28, B = new Mi(0.42, C, 24, 1), c = B.attributes.position;
  for (let f = 0; f < c.count; f++) c.setZ(f, Math.sin(c.getX(f) * 34) * 0.03);
  B.computeVertexNormals();
  const E = new qe({ color: t.curtain, roughness: 0.95, side: As });
  for (const f of [-1, 1]) {
    const m = new ue(B, E);
    m.position.set(t.x + f * (t.w / 2 + 0.24), 0.08 + C / 2, -A / 2 + 0.055), m.castShadow = true, e.add(m);
  }
  const d = new ue(new Es(0.013, 0.013, t.w + 1, 16), new qe({ color: "#c9a86a", metalness: 0.85, roughness: 0.3 }));
  d.rotation.z = Math.PI / 2, d.position.set(t.x, Zs - 0.16, -A / 2 + 0.055), e.add(d);
}
function RM(e, A, t, i) {
  e.add(new GrA(i.sky, i.ground, i.hemi));
  const n = new Nm(i.key, i.keyI);
  n.position.set(5, 9, 6), n.castShadow = !i.lite, n.shadow.mapSize.set(1024, 1024), n.shadow.camera.left = -A / 2 - 1, n.shadow.camera.right = A / 2 + 1, n.shadow.camera.top = t / 2 + 1, n.shadow.camera.bottom = -t / 2 - 1, n.shadow.bias = -6e-4, n.shadow.normalBias = 0.02, e.add(n);
}
function g5(e, A, t, i, n, s, a, r = "#2f2520") {
  const g = new At(), I = new ue(new Ji(s[0] + 0.06, s[1] + 0.06, 0.03), new qe({ color: r, roughness: 0.5 }));
  g.add(I);
  const C = new ue(new Mi(s[0], s[1]), new qe({ roughness: 0.7, map: on(Math.round(s[0] * 300), Math.round(s[1] * 300), a) }));
  C.position.z = 0.016, g.add(C), i === "left" ? (g.rotation.y = Math.PI / 2, g.position.set(-A / 2 + 0.02, n[1], n[0])) : g.position.set(n[0], n[1], -t / 2 + 0.02), e.add(g);
}
function xXA(e, A, t) {
  const i = new At();
  vM(i, e, A, { floor: rgA([175, 140, 100], 91), floorRepeat: 3.5, floorRough: 0.42, wall: "#b9aca6", trim: "#f6f1ea", window: { x: 0.2, w: 2, h: 1.05, sill: 0.66, view: vXA(), curtain: "#8fa6c9", frame: "#f3eee8" }, left: "wall" });
  const n = RXA(), s = new ue(new Mi(2.1, 1.15), new an({ map: n, transparent: true, depthWrite: false }));
  s.position.set(0.2, 0.66 + 0.525, -A / 2 - 0.13), i.add(s);
  const a = new bM(Array.from({ length: 40 }, (B, c) => {
    const E = c / 40 * Math.PI * 2, d = 16 * Math.pow(Math.sin(E), 3), f = 13 * Math.cos(E) - 5 * Math.cos(2 * E) - 2 * Math.cos(3 * E) - Math.cos(4 * E);
    return new uA(0, f * 0.015, d * 0.015);
  }), true), r = new ue(new mp(a, 160, 0.014, 12, true), new qe({ color: "#ff5fa8", emissive: "#ff5fa8", emissiveIntensity: 3 }));
  r.position.set(-e / 2 + 0.03, 1.55, 0.9), i.add(r);
  const g = new oo("#ff5fa8", 1.8, 3, 1.8);
  g.position.set(-e / 2 + 0.4, 1.55, 0.9), i.add(g), g5(i, e, A, "left", [-1.3, 1.45], [0.5, 0.68], (B) => {
    const c = B.canvas.width, E = B.canvas.height, d = B.createLinearGradient(0, 0, 0, E);
    d.addColorStop(0, "#2b3a78"), d.addColorStop(1, "#e07a9a"), B.fillStyle = d, B.fillRect(0, 0, c, E), B.fillStyle = "#fff4d6", B.beginPath(), B.arc(c / 2, E * 0.38, c * 0.22, 0, Math.PI * 2), B.fill(), B.fillStyle = "rgba(255,255,255,0.85)", B.font = `bold ${Math.round(c * 0.1)}px sans-serif`, B.textAlign = "center", B.fillText("AFTERGLOW", c / 2, E * 0.8);
  }), RM(i, e, A, { sky: "#aab6ff", ground: "#3a2a30", hemi: 0.35, key: "#ffe9d2", keyI: 1.05, lite: t.lite });
  const I = new oo("#3fdcff", 2.6, 5, 1.6);
  I.position.set(-0.5, 1.3, -A / 2 + 0.4);
  const C = new oo("#ff4fc8", 2.1, 5, 1.6);
  return C.position.set(1, 1.1, -A / 2 + 0.4), i.add(I, C), { group: i, tick: (B, c, E) => {
    E && (n.offset.y += c * 0.9);
  } };
}
function GXA(e, A, t) {
  const i = new At();
  vM(i, e, A, { floor: rgA([214, 172, 120], 17, 14), floorRepeat: 3.2, floorRough: 0.5, wall: "#e3bfa6", trim: "#fbf3e8", window: { x: -0.9, w: 1.6, h: 1, sill: 0.7, view: ggA(t.night, "roofs", 5), curtain: "#f1d9c0", frame: "#fbf3e8" }, left: "wall" });
  const n = [], s = 26;
  for (let E = 0; E < s; E++) {
    const d = E / (s - 1), f = -e / 2 + 0.2 + d * (e - 0.4), m = Math.sin(d * 3 % 1 * Math.PI) * 0.14, p = new qe({ color: "#ffe2a8", emissive: "#ffc46b", emissiveIntensity: 1.6, roughness: 0.4 });
    n.push(p);
    const y = new ue(new pl(0.022, 16, 12), p);
    y.position.set(f, Zs - 0.12 - m, -A / 2 + 0.05), i.add(y);
  }
  const a = new ue(new mp(new bM(Array.from({ length: 40 }, (E, d) => new uA(-e / 2 + 0.2 + d / 39 * (e - 0.4), Zs - 0.1 - Math.sin(d / 39 * 3 % 1 * Math.PI) * 0.14, -A / 2 + 0.05))), 120, 4e-3, 6), new qe({ color: "#3a2a20", roughness: 0.6 }));
  i.add(a), g5(i, e, A, "left", [0.6, 1.45], [0.62, 0.46], (E) => {
    const d = E.canvas.width, f = E.canvas.height;
    E.fillStyle = "#f6e9d8", E.fillRect(0, 0, d, f), E.fillStyle = "#e9b48f", E.beginPath(), E.arc(d * 0.5, f * 0.48, f * 0.3, 0, Math.PI * 2), E.fill(), E.fillStyle = "#f6e9d8", E.beginPath(), E.arc(d * 0.58, f * 0.42, f * 0.27, 0, Math.PI * 2), E.fill(), E.fillStyle = "#c98d6b";
    for (let m = 0; m < 5; m++) E.fillRect(d * (0.15 + m * 0.17), f * 0.86, 3, 3);
  }, "#b8946a");
  const r = new At(), g = new qe({ color: "#b8946a", roughness: 0.6 });
  r.add(new ue(new Ji(0.2, 0.03, 0.9), g));
  const I = Cr(8);
  for (let E = 0; E < 6; E++) {
    const d = new ue(new Ji(0.14, 0.14 + I() * 0.06, 0.035), new qe({ color: ["#c0504d", "#e0b04a", "#6a9a6f", "#4f6d9b"][E % 4], roughness: 0.7 }));
    d.position.set(0, 0.09, -0.38 + E * 0.045), r.add(d);
  }
  const C = new ue(new Es(0.035, 0.035, 0.08, 24), new qe({ color: "#fff4ea", roughness: 0.6 }));
  C.position.set(0, 0.055, 0.25), r.add(C);
  const B = new ue(new Qu(0.01, 0.03, 12), new qe({ color: "#ffb347", emissive: "#ffb347", emissiveIntensity: 2 }));
  B.position.set(0, 0.11, 0.25), r.add(B), r.position.set(-e / 2 + 0.1, 1.42, -1.25), i.add(r), RM(i, e, A, { sky: "#ffd9c2", ground: "#4a3028", hemi: 0.42, key: "#ffd9b0", keyI: 1, lite: t.lite });
  const c = new oo("#ffb873", 2.4, 6, 1.5);
  if (c.position.set(0, Zs - 0.3, -A / 2 + 0.5), i.add(c), t.night) {
    const E = new oo("#9fb4ff", 1.2, 5, 1.6);
    E.position.set(-0.9, 1.2, -A / 2 + 0.3), i.add(E);
  }
  return { group: i, tick: (E, d, f) => {
    n.forEach((m, p) => m.emissiveIntensity = f ? 1.3 + Math.sin(E * 1.8 + p * 1.3) * 0.7 : 1.6);
  } };
}
function UXA(e, A, t) {
  const i = new At();
  vM(i, e, A, { floor: NXA("#9fb8a6", "#efe9dc"), floorRepeat: 2.2, floorRough: 0.3, wall: "#ece6db", trim: "#ffffff", window: { x: 1.3, w: 1.5, h: 0.95, sill: 0.95, view: ggA(t.night, "trees", 11), curtain: "#f4e3b5", frame: "#ffffff" }, left: "wall" });
  const n = kXA("#f4f6f4", "#cfd6d2");
  n.wrapS = n.wrapT = pg;
  const s = (S, b) => {
    const L = n.clone();
    return L.repeat.set(S / 1.2, b / 0.6), L.needsUpdate = true, new qe({ map: L, roughness: 0.25 });
  }, a = 0.9, r = new ue(new Mi(e, a), s(e, a));
  r.position.set(0, a / 2 + 0.08, -A / 2 + 5e-3);
  const g = new ue(new Mi(A, a), s(A, a));
  g.rotation.y = Math.PI / 2, g.position.set(-e / 2 + 5e-3, a / 2 + 0.08, 0), i.add(r, g), n.dispose();
  const I = new qe({ color: "#9fb8a6", roughness: 0.4 }), C = new ue(new Ji(e, 0.03, 0.02), I);
  C.position.set(0, a + 0.09, -A / 2 + 0.01);
  const B = new ue(new Ji(0.02, 0.03, A), I);
  B.position.set(-e / 2 + 0.01, a + 0.09, 0), i.add(C, B);
  const c = new qe({ color: "#a87c55", roughness: 0.6 }), E = new ue(new Ji(1.6, 0.035, 0.2), c);
  E.position.set(-1.6, 1.5, -A / 2 + 0.1), i.add(E);
  const d = Cr(21);
  for (let S = 0; S < 6; S++) {
    const b = 0.12 + d() * 0.08, L = new ue(new Es(0.045, 0.045, b, 24), new qe({ color: "#dfeaf0", transparent: true, opacity: 0.55, roughness: 0.1 }));
    L.position.set(-2.25 + S * 0.25, 1.52 + b / 2, -A / 2 + 0.1), i.add(L);
    const x = new ue(new Es(0.04, 0.04, b * 0.6, 24), new qe({ color: ["#e8b04a", "#7a5236", "#f4efe6", "#c0504d"][S % 4], roughness: 0.8 }));
    x.position.set(-2.25 + S * 0.25, 1.52 + b * 0.3, -A / 2 + 0.1), i.add(x);
    const J = new ue(new Es(0.047, 0.047, 0.02, 24), c);
    J.position.set(-2.25 + S * 0.25, 1.52 + b + 0.01, -A / 2 + 0.1), i.add(J);
  }
  const f = new qe({ color: "#2b2d33", metalness: 0.8, roughness: 0.35 }), m = new ue(new Es(0.012, 0.012, 1.4, 12), f);
  m.rotation.x = Math.PI / 2, m.position.set(-e / 2 + 0.08, 1.82, 0.4), i.add(m);
  const p = new qe({ color: "#c27a4a", metalness: 0.85, roughness: 0.35 });
  [-0.15, 0.3, 0.75].forEach((S, b) => {
    const L = 0.09 + b * 0.02, x = new ue(new Es(L, L * 0.85, 0.05, 32), p);
    x.rotation.z = Math.PI / 2, x.position.set(-e / 2 + 0.09, 1.72 - L, S), i.add(x);
    const J = new ue(new Ji(0.02, 0.16, 0.025), f);
    J.position.set(-e / 2 + 0.09, 1.76, S), i.add(J);
  }), g5(i, e, A, "back", [0.05, 1.5], [0.36, 0.46], (S) => {
    const b = S.canvas.width, L = S.canvas.height;
    S.fillStyle = "#fbf3e2", S.fillRect(0, 0, b, L), S.fillStyle = "#e07a5f", S.beginPath(), S.arc(b / 2, L * 0.45, b * 0.28, 0, Math.PI * 2), S.fill(), S.fillStyle = "#81b29a", S.fillRect(b * 0.47, L * 0.1, b * 0.06, L * 0.12), S.fillStyle = "#3d405b", S.font = `bold ${Math.round(b * 0.12)}px sans-serif`, S.textAlign = "center", S.fillText("FRESH", b / 2, L * 0.9);
  }), RM(i, e, A, { sky: t.night ? "#c8d4ff" : "#fff6e6", ground: "#5a5048", hemi: 0.55, key: "#fff4e0", keyI: 1.15, lite: t.lite });
  const y = new oo(t.night ? "#ffd59a" : "#e8f4ff", 1.8, 6, 1.4);
  return y.position.set(1.3, 1.4, -A / 2 + 0.6), i.add(y), { group: i, tick: () => {
  } };
}
function jXA(e, A, t) {
  const i = new At(), n = on(1024, 1024, (q) => {
    q.fillStyle = "#2a2420", q.fillRect(0, 0, 1024, 1024);
    const H = Cr(41);
    for (let W = 0; W < 12; W++) {
      const _ = (H() - 0.5) * 24;
      q.fillStyle = `rgb(${150 + _},${122 + _},${96 + _})`, q.fillRect(0, W * 85 + 4, 1024, 77), q.fillStyle = "rgba(60,40,25,0.12)";
      for (let nA = 0; nA < 5; nA++) q.fillRect(0, W * 85 + 14 + nA * 13 + H() * 4, 1024, 1.5);
      q.fillStyle = "rgba(40,30,20,0.45)";
      for (let nA = H() * 200; nA < 1024; nA += 300) q.beginPath(), q.arc(nA, W * 85 + 20, 3, 0, Math.PI * 2), q.arc(nA, W * 85 + 62, 3, 0, Math.PI * 2), q.fill();
    }
  });
  vM(i, e, A, { floor: n, floorRepeat: 3, floorRough: 0.75, wall: "#d8d0c4", trim: "#9a9088", window: null, left: "none" });
  const s = -1.1, a = 1.7, r = 1.6, g = new ue(new Mi(a, r), new an({ map: on(340, 320, (q) => {
    const H = q.createLinearGradient(0, 0, 0, 320);
    H.addColorStop(0, t.night ? "#ffcf8f" : "#f7e4cc"), H.addColorStop(1, t.night ? "#a8643a" : "#cfae8c"), q.fillStyle = H, q.fillRect(0, 0, 340, 320), q.fillStyle = "rgba(255,255,255,0.35)";
    for (let W = 0; W < 340; W += 16) q.fillRect(W, 0, 7, 320);
    q.fillStyle = "rgba(80,50,30,0.35)", q.fillRect(30, 200, 120, 120), q.fillRect(200, 150, 90, 170);
  }) }));
  g.position.set(s, r / 2 + 0.02, -A / 2 + 6e-3), i.add(g);
  const I = new qe({ color: "#3a3d45", metalness: 0.7, roughness: 0.4 }), C = (q, H, W, _) => {
    const nA = new ue(new Ji(q, H, 0.05), I);
    nA.position.set(W, _, -A / 2 + 0.03), nA.castShadow = true, i.add(nA);
  };
  C(a + 0.08, 0.05, s, r + 0.04), C(a + 0.08, 0.04, s, 0.02);
  for (const q of [s - a / 2, s, s + a / 2]) C(0.05, r, q, r / 2 + 0.02);
  const B = new ue(new Mi(a, r), new qe({ color: "#bcd3e6", transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0.4, depthWrite: false }));
  B.position.set(s, r / 2 + 0.02, -A / 2 + 0.035), i.add(B);
  const c = new qe({ color: "#fff1cf", emissive: "#ffcf7a", emissiveIntensity: t.night ? 2.2 : 0.6, roughness: 0.4 }), E = new ue(new pl(0.07, 24, 16), c);
  E.position.set(0.25, 1.45, -A / 2 + 0.1), i.add(E);
  const d = new ue(new Es(0.05, 0.05, 0.03, 24), I);
  d.rotation.x = Math.PI / 2, d.position.set(0.25, 1.45, -A / 2 + 0.02), i.add(d);
  const f = new oo("#ffcf7a", t.night ? 2.6 : 0.8, 4, 1.6);
  f.position.set(0.25, 1.4, -A / 2 + 0.35), i.add(f);
  const m = new qe({ color: "#d9dde3", metalness: 0.8, roughness: 0.3 }), p = new qe({ color: "#d6ecf5", transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false, side: As }), y = 0.62, S = (q, H) => {
    const W = q.distanceTo(H), _ = H.clone().sub(q).normalize(), nA = q.clone().add(H).multiplyScalar(0.5), rA = -Math.atan2(_.z, _.x), CA = new ue(new Es(0.018, 0.018, W + 0.04, 16), m);
    CA.rotation.set(0, rA, Math.PI / 2), CA.position.copy(nA).setY(y), CA.castShadow = true, i.add(CA);
    const BA = Math.max(1, Math.round(W / 0.9));
    for (let mA = 0; mA <= BA; mA++) {
      const IA = q.clone().lerp(H, mA / BA), V = new ue(new Es(0.014, 0.014, y, 12), m);
      V.position.set(IA.x, y / 2, IA.z), V.castShadow = true, i.add(V);
    }
    const hA = new ue(new Mi(W, y - 0.08), p);
    hA.position.copy(nA).setY((y - 0.08) / 2 + 0.02), hA.rotation.y = rA, i.add(hA);
  }, b = 0.1;
  S(new uA(-e / 2 - b, 0, -A / 2), new uA(-e / 2 - b, 0, A / 2 + b)), S(new uA(-e / 2 - b, 0, A / 2 + b), new uA(e / 2 + b, 0, A / 2 + b)), S(new uA(e / 2 + b, 0, A / 2 + b), new uA(e / 2 + b, 0, -A / 2));
  for (const q of [-1.2, 1]) {
    const H = new ue(new Ji(0.18, 0.16, 0.8), new qe({ color: "#b5653f", roughness: 0.8 }));
    H.position.set(-e / 2 - b - 0.12, y - 0.1, q), H.castShadow = true, i.add(H);
    const W = Cr(q > 0 ? 3 : 4);
    for (let _ = 0; _ < 9; _++) {
      const nA = new ue(new pl(0.06 + W() * 0.03, 16, 12), new qe({ color: W() < 0.3 ? ["#ff8fab", "#ffd166", "#f4f1ea"][_ % 3] : "#5f9b6a", roughness: 0.7 }));
      nA.position.set(-e / 2 - b - 0.12 + (W() - 0.5) * 0.1, y + 0.02 + W() * 0.06, q - 0.35 + _ * 0.09), i.add(nA);
    }
  }
  const L = new ue(new pl(45, 48, 24), new an({ side: hs, depthWrite: false, fog: false, toneMapped: false, map: on(64, 1024, (q) => {
    const H = q.createLinearGradient(0, 0, 0, 1024);
    t.night ? (H.addColorStop(0, "#060b26"), H.addColorStop(0.45, "#1b2358"), H.addColorStop(0.55, "#3b2f6e"), H.addColorStop(1, "#0e1438")) : (H.addColorStop(0, "#3d86d8"), H.addColorStop(0.45, "#8cc3f0"), H.addColorStop(0.52, "#d6ecfb"), H.addColorStop(0.7, "#8fc4ef"), H.addColorStop(1, "#4f93dc")), q.fillStyle = H, q.fillRect(0, 0, 64, 1024);
  }) }));
  if (L.renderOrder = -10, L.userData.backdrop = true, i.add(L), t.night) {
    const q = [], H = Cr(99);
    for (let nA = 0; nA < 420; nA++) {
      const rA = H() * Math.PI * 2, CA = H() * 2 - 1, BA = Math.sqrt(1 - CA * CA);
      q.push(Math.cos(rA) * BA * 40, CA * 40, Math.sin(rA) * BA * 40);
    }
    const W = new ui();
    W.setAttribute("position", new yt(q, 3));
    const _ = new hrA(W, new qT({ color: "#ffffff", size: 0.14, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
    _.userData.backdrop = true, i.add(_);
  }
  const x = new ue(new pl(t.night ? 0.9 : 1.2, 32, 16), new an({ color: t.night ? "#fff1c9" : "#fff7e0", toneMapped: false }));
  x.position.set(-17, -4, -19), x.userData.backdrop = true, i.add(x);
  const J = new ue(new Mi(7, 7), new an({ transparent: true, depthWrite: false, toneMapped: false, map: on(128, 128, (q) => {
    const H = q.createRadialGradient(64, 64, 4, 64, 64, 64);
    H.addColorStop(0, t.night ? "rgba(255,240,200,0.55)" : "rgba(255,248,220,0.8)"), H.addColorStop(1, "rgba(255,240,200,0)"), q.fillStyle = H, q.fillRect(0, 0, 128, 128);
  }) }));
  J.position.copy(x.position).multiplyScalar(0.98), J.lookAt(0, 0, 0), J.userData.backdrop = true, i.add(J);
  const R = new ue(new Es(30, 30, 14, 96, 1, true), new an({ side: hs, transparent: true, depthWrite: false, fog: false, toneMapped: false, map: on(2048, 256, (q) => {
    q.clearRect(0, 0, 2048, 256);
    const H = Cr(57);
    for (let W = 0; W < 2; W++) {
      let _ = 0;
      for (; _ < 2048; ) {
        const nA = 30 + H() * 70, rA = 60 + H() * (W ? 120 : 170);
        q.fillStyle = t.night ? W ? "#141432" : "#22204a" : W ? "#6f93bd" : "#93b4d8", q.fillRect(_, 256 - rA, nA, rA);
        for (let CA = 256 - rA + 8; CA < 250; CA += 10) for (let BA = _ + 4; BA < _ + nA - 4; BA += 8) H() < (t.night ? 0.3 : 0.1) && (q.fillStyle = t.night ? ["#ffd38a", "#7fe3ff", "#ff9ad5"][Math.floor(H() * 3)] : "#e7f1fb", q.fillRect(BA, CA, 3, 4));
        _ += nA + 2;
      }
    }
  }) }));
  R.position.y = -12, R.renderOrder = -9, R.userData.backdrop = true, i.add(R);
  const Y = on(256, 128, (q) => {
    q.clearRect(0, 0, 256, 128);
    for (let H = 0; H < 6; H++) {
      const W = q.createRadialGradient(50 + H * 32, 70 - H % 2 * 14, 4, 50 + H * 32, 70 - H % 2 * 14, 44);
      W.addColorStop(0, "rgba(255,255,255,0.9)"), W.addColorStop(1, "rgba(255,255,255,0)"), q.fillStyle = W, q.fillRect(0, 0, 256, 128);
    }
  }), O = [], P = Cr(12);
  for (let q = 0; q < 7; q++) {
    const H = new ue(new Mi(7, 3.5), new an({ map: Y, transparent: true, opacity: t.night ? 0.14 : 0.62, depthWrite: false, fog: false, toneMapped: false })), W = { m: H, a: Math.PI * (0.8 + P() * 1), r: 16 + P() * 10, y: -10 + P() * 8, v: 4e-3 + P() * 6e-3 };
    O.push(W), H.renderOrder = -8, H.userData.backdrop = true, i.add(H);
  }
  const z = () => O.forEach((q) => {
    q.m.position.set(Math.cos(q.a) * q.r, q.y, Math.sin(q.a) * q.r), q.m.lookAt(0, q.y + 6, 0);
  });
  return z(), RM(i, e, A, { sky: t.night ? "#8fa0ff" : "#cfe6ff", ground: "#5a4a3a", hemi: t.night ? 0.4 : 0.75, key: t.night ? "#c9d4ff" : "#fff1d8", keyI: t.night ? 0.7 : 1.35, lite: t.lite }), { group: i, tick: (q, H, W) => {
    if (W) {
      for (const _ of O) _.a += _.v * H;
      z();
    }
  } };
}
function JXA(e, A, t, i) {
  return e === "bedroom" ? GXA(A, t, i) : e === "kitchen" ? UXA(A, t, i) : e === "balcony" ? jXA(A, t, i) : xXA(A, t, i);
}
const Xb = "frame:", YXA = [0.34, 0.42];
function TXA(e, A, t) {
  const i = [A / 2 - 1.65, A / 2 - 1.15, A / 2 - 0.65], n = [-A / 2 + 1.95, -A / 2 + 1.45, -A / 2 + 0.95], s = [...i.map((a) => ({ side: "back", u: a, y: 1.62 })), ...n.map((a) => ({ side: "back", u: a, y: 1.62 })), ...i.map((a) => ({ side: "back", u: a, y: 1.12 })), { side: "left", u: Math.min(-0.35, t / 2 - 0.4), y: 1.5 }];
  return s.slice(0, Math.max(0, Math.min(e, s.length)));
}
function OXA(e, A, t, i) {
  const n = [];
  let s = "";
  for (const a of [...A]) if (e.measureText(s + a).width > t && s) {
    if (n.push(s), s = a, n.length === i) break;
  } else s += a;
  return n.length < i && s && n.push(s), n.length === i && [...n.join("")].length < [...A].length && (n[i - 1] = n[i - 1].slice(0, -1) + "…"), n;
}
function HXA(e, A) {
  const [t, i] = YXA, n = Xb + e.memoryId, s = new At(), a = new ue(new Ji(t, i, 0.03), new qe({ color: A % 2 ? "#c9a36a" : "#8a6a4a", roughness: 0.45, metalness: 0.1 }));
  a.userData.key = n, a.castShadow = true, s.add(a);
  const r = new ue(new Mi(t - 0.06, i - 0.06), new qe({ roughness: 0.8, map: on(224, 288, (g) => {
    const I = g.canvas.width, C = g.canvas.height;
    g.fillStyle = "#f6eedf", g.fillRect(0, 0, I, C);
    const B = ["#f2c6a0", "#c9d8ef", "#d9e8c8", "#f0d0dc", "#e8dcc0"];
    g.fillStyle = B[A % B.length], g.fillRect(14, 14, I - 28, C * 0.46), g.fillStyle = "rgba(255,255,255,0.55)", g.beginPath(), g.arc(I * 0.7, C * 0.2, I * 0.1, 0, Math.PI * 2), g.fill(), g.fillStyle = "#3a2a24", g.textAlign = "center", g.font = "bold 32px sans-serif";
    const c = OXA(g, e.title || "回憶", I - 32, 3), E = C * 0.46 + 14 + 38;
    c.forEach((d, f) => g.fillText(d, I / 2, E + f * 38)), g.fillStyle = "#7a6656", g.font = "22px sans-serif", g.fillText(e.date || "", I / 2, C - 16);
  }) }));
  return r.position.z = 0.016, r.userData.key = n, s.add(r), s;
}
function _XA(e, A, t) {
  const i = new At();
  return i.name = "wall-frames", TXA(e.length, A, t).forEach((s, a) => {
    const r = HXA(e[a], a);
    s.side === "left" ? (r.rotation.y = Math.PI / 2, r.position.set(-A / 2 + 0.03, s.y, s.u)) : r.position.set(s.u, s.y, -t / 2 + 0.03), i.add(r);
  }), i;
}
const WXA = 18, dz = 8, hz = 0.32, fz = 0.78, oE = new uA(0, 0.3, 0.25);
class $b {
  renderer;
  scene = new wM();
  camera;
  controls;
  composer = null;
  timer = new i5();
  items = /* @__PURE__ */ new Map();
  shell = null;
  room;
  cams = /* @__PURE__ */ new Map();
  gridLines;
  preview;
  previewEdge;
  outline;
  selected = null;
  edit = false;
  ro;
  raycaster = new jrA();
  floorPlane = new lg(new uA(0, 1, 0), 0);
  down = null;
  last = { x: 0, y: 0 };
  press = null;
  pressTimer;
  drag = null;
  disposed = false;
  touchedView = false;
  host;
  opts;
  viewTarget = oE.clone();
  frames = null;
  frameList = [];
  frameSig = "";
  constructor(A, t) {
    this.host = A, this.opts = t, this.room = t.room, this.renderer = new a5({ antialias: true, alpha: true, powerPreference: "high-performance" }), this.renderer.setClearColor(0, 0), this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, t.lite ? 1.25 : 2)), this.renderer.outputColorSpace = Oi, this.renderer.toneMapping = FQ, this.renderer.toneMappingExposure = 0.92, this.renderer.shadowMap.enabled = !t.lite, this.renderer.shadowMap.type = mf, A.appendChild(this.renderer.domElement), this.renderer.domElement.style.touchAction = "none";
    const i = new Pb(this.renderer), lighting = new zrA();
    try { this.environment = i.fromScene(lighting, 0.04); }
    finally { lighting.dispose(); i.dispose(); }
    this.scene.environment = this.environment.texture, this.scene.environmentIntensity = 0.22, this.camera = new us(34, 1, 0.1, 120), this.camera.position.copy(this.defaultCamPos(12)), this.controls = new $rA(this.camera, this.renderer.domElement), this.controls.target.copy(oE), this.controls.enableDamping = true, this.controls.enablePan = false, this.controls.zoomToCursor = true, this.controls.minDistance = 3.5, this.controls.maxDistance = 18, this.controls.minPolarAngle = 0.4, this.controls.maxPolarAngle = 1.22, this.controls.minAzimuthAngle = -0.15, this.controls.maxAzimuthAngle = 1.45, this.controls.update(), this.controls.addEventListener("start", () => this.touchedView = true);
    const { width: n, depth: s } = t.grid, { cw: a, cd: r } = Fb(t.grid), g = [];
    for (let B = 0; B <= t.grid.cols; B++) g.push(-n / 2 + B * a, 0, -s / 2, -n / 2 + B * a, 0, s / 2);
    for (let B = 0; B <= t.grid.rows; B++) g.push(-n / 2, 0, -s / 2 + B * r, n / 2, 0, -s / 2 + B * r);
    const I = new ui();
    I.setAttribute("position", new yt(g, 3)), this.gridLines = new QrA(I, new yM({ color: t.colors.accent, transparent: true, opacity: 0.32, depthWrite: false })), this.gridLines.position.y = 6e-3, this.gridLines.visible = false, this.gridLines.renderOrder = 2, this.scene.add(this.gridLines), this.preview = new ue(new Mi(1, 1), new an({ color: t.colors.ok, transparent: true, opacity: 0.38, depthWrite: false, depthTest: false })), this.preview.rotation.x = -Math.PI / 2, this.preview.position.y = 0.03, this.preview.visible = false, this.preview.renderOrder = 30, this.scene.add(this.preview), this.previewEdge = new ue(new ui(), new an({ color: t.colors.ok, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false })), this.previewEdge.position.y = 0.032, this.previewEdge.visible = false, this.previewEdge.renderOrder = 31, this.scene.add(this.previewEdge), this.outline = new ue(new ui(), new an({ color: t.colors.accent, transparent: true, opacity: 0.85, depthWrite: false })), this.outline.position.y = 0.028, this.outline.visible = false, this.outline.renderOrder = 4, this.scene.add(this.outline), !t.lite && !t.still && (this.composer = new AgA(this.renderer), this.composer.addPass(new egA(this.scene, this.camera)), this.composer.addPass(new XC(new oe(256, 256), 0.42, 0.5, 0.97)), this.composer.addPass(new tgA())), this.buildShell(), this.ro = new ResizeObserver(() => this.resize()), this.ro.observe(A), this.resize();
    const C = this.renderer.domElement;
    C.addEventListener("pointerdown", this.onDown), C.addEventListener("pointermove", this.onMove), C.addEventListener("pointerup", this.onUp), C.addEventListener("pointercancel", this.onCancel), this.stopDrawing = renderWhileVisible(this.renderer, this.timer, this.frame);
  }
  buildShell() {
    this.shell = JXA(this.room, this.opts.grid.width, this.opts.grid.depth, { night: this.opts.night, lite: this.opts.lite }), this.scene.add(this.shell.group), this.buildFrames();
  }
  setFrames(A) {
    const t = JSON.stringify(A.map((i) => [i.memoryId, i.title, i.date]));
    this.frameList = A.map((i) => ({ ...i })), !(t === this.frameSig && (this.frames || this.room !== "living" || !A.length)) && (this.frameSig = t, this.buildFrames());
  }
  clearFrames() {
    this.frames && (this.scene.remove(this.frames), Hh(this.frames, true), this.frames = null);
  }
  buildFrames() {
    this.clearFrames(), !(this.room !== "living" || !this.frameList.length) && (this.frames = _XA(this.frameList, this.opts.grid.width, this.opts.grid.depth), this.scene.add(this.frames));
  }
  frameScreenPos(A) {
    let t = null;
    if (this.frames?.traverse((s) => {
      !t && s.userData.key === Xb + A && (t = s);
    }), !t) return null;
    const i = new ao().setFromObject(t).getCenter(new uA()).project(this.camera), n = this.renderer.domElement.getBoundingClientRect();
    return { x: (i.x + 1) / 2 * n.width, y: (1 - i.y) / 2 * n.height };
  }
  currentRoom() {
    return this.room;
  }
  setRoom(A) {
    if (A === this.room) return;
    this.cancelGesture(), this.cams.set(this.room, { pos: this.camera.position.clone(), target: this.controls.target.clone() });
    for (const i of this.items.values()) this.scene.remove(i.obj), Hh(i.obj, true);
    this.items.clear(), this.select(null), this.shell && (this.scene.remove(this.shell.group), Hh(this.shell.group, true), this.shell = null), this.clearFrames(), Ez(), this.room = A, this.buildShell();
    const t = this.cams.get(A);
    t ? (this.controls.target.copy(t.target), this.camera.position.copy(t.pos)) : this.applyDefaultView(), this.controls.update();
  }
  defaultCamPos(A, t = this.viewTarget) {
    const i = Math.sin(fz);
    return new uA(Math.sin(hz) * i, Math.cos(fz), Math.cos(hz) * i).multiplyScalar(A).add(t);
  }
  applyDefaultView() {
    const A = this.fitView();
    this.controls.maxDistance = Math.max(18, Math.ceil(A.d * 1.3)), this.viewTarget.copy(A.target), this.controls.target.copy(A.target), this.camera.position.copy(this.defaultCamPos(A.d, A.target));
  }
  fitPoints() {
    const { width: A, depth: t } = this.opts.grid, i = 0.15, n = 1.5, s = [[-A / 2 - i, 0, -t / 2 - i], [A / 2 + i, 0, -t / 2 - i], [-A / 2 - i, 0, t / 2 + i], [A / 2 + i, 0, t / 2 + i], [-A / 2 - i, -0.3, t / 2 + i], [A / 2 + i, -0.3, t / 2 + i]], a = [[-A / 2, n, -t / 2], [A / 2, n, -t / 2], [-A / 2, n, t / 2]];
    return [...s.map((r) => ({ p: new uA(r[0], r[1], r[2]), floor: true })), ...a.map((r) => ({ p: new uA(r[0], r[1], r[2]), floor: false }))];
  }
  static FIT = { x: 0.97, top: 0.74, bottom: -0.92 };
  probe(A, t) {
    const i = this.camera.clone();
    return i.position.copy(this.defaultCamPos(A, t)), i.lookAt(t), i.updateMatrixWorld(), i;
  }
  fitDistance(A = this.viewTarget) {
    const t = this.fitPoints(), i = $b.FIT;
    let n = 3, s = 40;
    for (let a = 0; a < 22; a++) {
      const r = (n + s) / 2, g = this.probe(r, A);
      t.every(({ p: C, floor: B }) => {
        const c = C.clone().project(g);
        return (!B || c.x > -0.97 && c.x < i.x) && c.y > i.bottom && c.y < i.top;
      }) ? s = r : n = r;
    }
    return s;
  }
  fitView() {
    const A = $b.FIT, t = this.fitPoints(), i = oE.clone();
    let n = this.fitDistance(i);
    for (let s = 0; s < 4; s++) {
      const a = this.probe(n, i);
      let r = 1 / 0, g = -1 / 0;
      for (const { p: c } of t) {
        const E = c.clone().project(a).y;
        r = Math.min(r, E), g = Math.max(g, E);
      }
      const I = (r + g) / 2 - (A.top + A.bottom) / 2;
      if (Math.abs(I) < 0.01) break;
      const C = new uA().setFromMatrixColumn(a.matrixWorld, 1).normalize(), B = I * n * Math.tan(YT.degToRad(a.fov / 2));
      i.addScaledVector(C, B), i.distanceTo(oE) > 1.5 && i.sub(oE).setLength(1.5).add(oE), n = this.fitDistance(i);
    }
    return { d: n, target: i };
  }
  resetView() {
    this.applyDefaultView(), this.controls.update();
  }
  setItems(A, t = /* @__PURE__ */ new Set()) {
    const i = new Map(A.map((n) => [n.key, n]));
    for (const [n, s] of this.items) i.has(n) || t.has(n) || this.removeItem(n, s);
    for (const n of A) {
      const s = this.items.get(n.key);
      if (s && t.has(n.key)) continue;
      if (s && s.item.model === n.model && s.item.label === n.label && s.item.size[0] === n.size[0] && s.item.size[1] === n.size[1]) {
        s.item = { ...n }, s.target = this.targetOf(n);
        continue;
      }
      s && this.removeItem(n.key, s);
      const { cw: a, cd: r } = Fb(this.opts.grid), g = LXA(n.key, { model: n.model, label: n.label, cells: n.size, cell: [a, r], flat: n.flat });
      if (!g) continue;
      const I = this.targetOf(n);
      g.position.set(I.x, 0, I.z), g.rotation.y = -I.deg * Math.PI / 180;
      const C = g.userData.parts ?? {}, B = { item: { ...n }, obj: g, target: I, parts: C, on: true, pulse: -9 };
      C.spin && (B.on = false), this.items.set(n.key, B), this.scene.add(g);
    }
    this.selected && !this.items.has(this.selected) ? this.select(null) : this.selected && this.select(this.selected);
  }
  removeItem(A, t) {
    this.scene.remove(t.obj), Hh(t.obj, false), this.items.delete(A), this.drag?.key === A && this.cancelGesture();
  }
  targetOf(A) {
    const t = ry(A, this.opts.grid);
    return { x: t.x, z: t.z, deg: t.rot };
  }
  list() {
    return [...this.items.values()].map((A) => ({ ...A.item }));
  }
  cellOf(A) {
    const t = this.items.get(A);
    return t ? { ...t.item } : null;
  }
  setCell(A, t) {
    const i = this.items.get(A);
    i && (i.item = { ...i.item, gx: t.gx, gy: t.gy, rot: t.rot }, i.target = this.targetOf(i.item), this.selected === A && this.select(A));
  }
  setEdit(A) {
    this.edit !== A && (this.edit = A, this.gridLines.visible = A, this.cancelGesture());
  }
  select(A) {
    if (this.selected = A && this.items.has(A) ? A : null, this.outline.visible = !!this.selected, !this.selected) return;
    const t = this.items.get(this.selected).item, [i, n] = IV(t.size, t.rot, this.opts.grid);
    this.outline.geometry.dispose(), this.outline.geometry = mz(i, n, 0.035);
  }
  interact(A, t) {
    const i = this.items.get(A);
    return i ? (i.pulse = this.timer.getElapsed(), t && ["light", "fire", "spin", "twinkle", "candle"].includes(t) && (i.on = !i.on), (t === "steam" || t === "sparkle" || t === "purr" || t === "strum" || t === "tilt") && (i.on = true), i.on) : false;
  }
  screenPos(A) {
    const t = this.items.get(A);
    if (!t) return null;
    const i = new ao().setFromObject(t.obj).getCenter(new uA()), n = new uA(t.obj.position.x, Math.max(0.05, i.y * 1.3), t.obj.position.z).project(this.camera), s = this.renderer.domElement.getBoundingClientRect();
    return { x: (n.x + 1) / 2 * s.width, y: (1 - n.y) / 2 * s.height };
  }
  screenOfCell(A, t) {
    const i = ry({ ...A, size: t }, this.opts.grid), n = new uA(i.x, 0, i.z).project(this.camera), s = this.renderer.domElement.getBoundingClientRect();
    return { x: (n.x + 1) / 2 * s.width, y: (1 - n.y) / 2 * s.height };
  }
  pointer(A, t) {
    const i = this.renderer.domElement.getBoundingClientRect();
    return new oe((A - i.left) / i.width * 2 - 1, -((t - i.top) / i.height) * 2 + 1);
  }
  pick(A, t) {
    this.raycaster.setFromCamera(this.pointer(A, t), this.camera);
    const i = this.raycaster.intersectObjects([...this.items.values()].map((r) => r.obj), true), n = (r) => !!(typeof r == "string" && this.items.get(r)?.item.flat), s = i.find((r) => r.object.userData.key && !n(r.object.userData.key)) ?? i.find((r) => r.object.userData.key);
    if (s && !n(s.object.userData.key)) return s.object.userData.key;
    if (this.frames && !this.edit) {
      const r = this.raycaster.intersectObject(this.frames, true).find((g) => g.object.userData.key);
      if (r && (!s || r.distance < s.distance)) return r.object.userData.key;
    }
    const a = this.nearest(A, t, !!s);
    return a || (s ? s.object.userData.key : null);
  }
  nearest(A, t, i) {
    const n = this.renderer.domElement.getBoundingClientRect(), s = A - n.left, a = t - n.top;
    let r = null;
    const g = new ao(), I = new uA();
    for (const [C, B] of this.items) {
      if (i && B.item.flat || (g.setFromObject(B.obj), g.isEmpty())) continue;
      let c = 1 / 0, E = -1 / 0, d = 1 / 0, f = -1 / 0;
      for (let S = 0; S < 8; S++) {
        I.set(S & 1 ? g.max.x : g.min.x, S & 2 ? g.max.y : g.min.y, S & 4 ? g.max.z : g.min.z).project(this.camera);
        const b = (I.x + 1) / 2 * n.width, L = (1 - I.y) / 2 * n.height;
        c = Math.min(c, b), E = Math.max(E, b), d = Math.min(d, L), f = Math.max(f, L);
      }
      const m = Math.hypot(Math.max(c - s, 0, s - E), Math.max(d - a, 0, a - f));
      if (m > WXA) continue;
      const p = Math.hypot((c + E) / 2 - s, (d + f) / 2 - a);
      (!r || r.flat && !B.item.flat || r.flat === B.item.flat && (m < r.d || m === r.d && p < r.c)) && (r = { key: C, d: m, c: p, flat: !!B.item.flat });
    }
    return r?.key ?? null;
  }
  floorAt(A, t) {
    this.raycaster.setFromCamera(this.pointer(A, t), this.camera);
    const i = new uA();
    return this.raycaster.ray.intersectPlane(this.floorPlane, i);
  }
  onDown = (A) => {
    if (A.pointerType === "mouse" && A.button !== 0) return;
    if (this.down) {
      this.clearPress(), this.press = null;
      return;
    }
    this.down = { x: A.clientX, y: A.clientY, id: A.pointerId }, this.last = { x: A.clientX, y: A.clientY };
    const t = this.pick(A.clientX, A.clientY);
    this.press = t ? { key: t } : null, this.edit && t && (this.pressTimer = window.setTimeout(this.startDrag, this.opts.longPressMs ?? e_A));
  };
  onMove = (A) => {
    if (!(this.down && A.pointerId !== this.down.id)) {
      if (this.last = { x: A.clientX, y: A.clientY }, this.drag) {
        this.dragTo(A.clientX, A.clientY);
        return;
      }
      this.down && Math.hypot(A.clientX - this.down.x, A.clientY - this.down.y) > dz && (this.clearPress(), this.press = null);
    }
  };
  startDrag = () => {
    this.pressTimer = void 0;
    const A = this.press?.key, t = A ? this.items.get(A) : null;
    if (!A || !t || !this.edit || !this.down) return;
    const i = this.floorAt(this.last.x, this.last.y) ?? new uA(t.target.x, 0, t.target.z), n = { gx: t.item.gx, gy: t.item.gy, rot: t.item.rot };
    this.drag = { key: A, offset: i.sub(new uA(t.target.x, 0, t.target.z)), origin: n, cell: n, check: { ok: true } }, this.controls.enabled = false;
    try {
      this.renderer.domElement.setPointerCapture(this.down.id);
    } catch {
    }
    this.select(A), this.showPreview(n, t.item.size, { ok: true }), this.opts.onDrag?.({ key: A, check: { ok: true } });
  };
  dragTo(A, t) {
    const i = this.drag, n = this.items.get(i.key), s = this.floorAt(A, t);
    if (!n || !s) return;
    const { width: a, depth: r } = this.opts.grid, g = Math.min(a / 2 + 0.6, Math.max(-a / 2 - 0.6, s.x - i.offset.x)), I = Math.min(r / 2 + 0.6, Math.max(-r / 2 - 0.6, s.z - i.offset.z));
    n.target = { x: g, z: I, deg: n.target.deg };
    const C = i_A({ x: g, z: I, rot: n.item.rot * 90 }, n.item.size, this.opts.grid);
    if (C.gx === i.cell.gx && C.gy === i.cell.gy) return;
    const B = this.opts.check(i.key, C), c = B.ok !== i.check.ok;
    i.cell = C, i.check = B, this.showPreview(C, n.item.size, B), c && this.opts.onDrag?.({ key: i.key, check: B });
  }
  showPreview(A, t, i) {
    const n = ry({ ...A, size: t }, this.opts.grid), [s, a] = IV(t, A.rot, this.opts.grid);
    this.preview.position.set(n.x, 0.03, n.z), this.preview.scale.set(s, a, 1), this.previewEdge.geometry.dispose(), this.previewEdge.geometry = mz(s, a, 0.03), this.previewEdge.position.set(n.x, 0.032, n.z);
    const r = i.ok ? this.opts.colors.ok : this.opts.colors.bad;
    this.preview.material.color.set(r), this.previewEdge.material.color.set(r), this.preview.visible = this.previewEdge.visible = true;
  }
  finishDrag(A) {
    const t = this.drag;
    if (!t) return;
    this.drag = null, this.controls.enabled = true, this.preview.visible = this.previewEdge.visible = false;
    const i = this.items.get(t.key);
    if (i) {
      const s = A && t.check.ok ? t.cell : t.origin;
      i.item = { ...i.item, gx: s.gx, gy: s.gy, rot: s.rot }, i.target = this.targetOf(i.item), this.select(t.key);
    }
    this.opts.onDrag?.(null), A && this.opts.onDrop(t.key, t.cell, t.check);
  }
  onUp = (A) => {
    this.down && A.pointerId !== this.down.id || (this.clearPress(), this.drag ? this.finishDrag(true) : this.down && Math.hypot(A.clientX - this.down.x, A.clientY - this.down.y) <= dz && this.opts.onTap(this.press?.key ?? null), this.down = null, this.press = null);
  };
  onCancel = () => {
    this.cancelGesture();
  };
  clearPress() {
    this.pressTimer !== void 0 && window.clearTimeout(this.pressTimer), this.pressTimer = void 0;
  }
  cancelGesture() {
    this.clearPress(), this.drag && this.finishDrag(false), this.down = null, this.press = null;
  }
  resize() {
    const A = this.host.clientWidth, t = this.host.clientHeight;
    !A || !t || (this.renderer.setSize(A, t, false), this.composer?.setSize(A, t), this.camera.aspect = A / t, this.camera.fov = A / t < 0.8 ? 40 : 32, this.camera.updateProjectionMatrix(), this.touchedView || (this.applyDefaultView(), this.controls.update()));
  }
  frame = (A) => {
    this.timer.update(A);
    const t = Math.min(this.timer.getDelta(), 0.1), i = this.timer.getElapsed(), n = !this.opts.still;
    this.shell?.tick(i, t, n);
    const s = 1 - Math.exp(-t * 14);
    for (const a of this.items.values()) {
      const r = a.obj;
      r.position.x += (a.target.x - r.position.x) * s, r.position.z += (a.target.z - r.position.z) * s;
      let I = -a.target.deg * Math.PI / 180 - r.rotation.y;
      I = Math.atan2(Math.sin(I), Math.cos(I)), r.rotation.y += I * s, r.position.y += ((this.drag?.key === a.item.key ? 0.07 : 0) - r.position.y) * s, KXA(a, i, t, n);
    }
    if (this.outline.visible = !!this.selected && !this.drag, this.selected && !this.drag) {
      const a = this.items.get(this.selected);
      if (a) {
        const r = ry(a.item, this.opts.grid);
        this.outline.position.x = r.x, this.outline.position.z = r.z, this.outline.material.opacity = n ? 0.6 + 0.3 * Math.sin(i * 4) : 0.85;
      }
    }
    this.controls.update(), this.composer ? this.composer.render(t) : this.renderer.render(this.scene, this.camera);
  };
  dispose() {
    if (this.disposed) return;
    this.disposed = true, this.clearPress(), this.stopDrawing();
    const A = this.renderer.domElement;
    A.removeEventListener("pointerdown", this.onDown), A.removeEventListener("pointermove", this.onMove), A.removeEventListener("pointerup", this.onUp), A.removeEventListener("pointercancel", this.onCancel), this.timer.dispose(), this.ro.disconnect(), this.controls.dispose(), this.composer?.dispose(), Hh(this.scene, true), Ez(), this.environment?.dispose(), this.renderer.dispose(), A.remove();
  }
}
function mz(e, A, t) {
  const i = new du();
  i.moveTo(-e / 2, -A / 2), i.lineTo(e / 2, -A / 2), i.lineTo(e / 2, A / 2), i.lineTo(-e / 2, A / 2), i.lineTo(-e / 2, -A / 2);
  const n = new qb(), s = Math.max(0.01, e / 2 - t), a = Math.max(0.01, A / 2 - t);
  n.moveTo(-s, -a), n.lineTo(-s, a), n.lineTo(s, a), n.lineTo(s, -a), n.lineTo(-s, -a), i.holes.push(n);
  const r = new SM(i);
  return r.rotateX(-Math.PI / 2), r;
}
function KXA(e, A, t, i) {
  const { parts: n } = e, s = A - e.pulse;
  if (n.light) {
    const a = e.on ? n.flames ? 4 + (i ? Math.sin(A * 13) * 0.6 + Math.sin(A * 7.3) * 0.5 : 0) : n.bulbs ? 1.6 : 6 : 0;
    n.light.intensity += (a * 0.55 * (n.flames && n.flames.length === 1 ? 0.2 : 1) - n.light.intensity) * Math.min(1, t * 10);
  }
  for (const a of n.glow ?? []) a.emissiveIntensity += ((e.on ? a.userData.on ?? 1.5 : 0.02) - a.emissiveIntensity) * Math.min(1, t * 8);
  if (n.flames && n.flames.forEach((a, r) => {
    a.visible = e.on, i && a.scale.set(1, 0.85 + Math.sin(A * (9 + r * 2.1) + r) * 0.18, 1);
  }), n.bulbs && n.bulbs.forEach((a, r) => {
    a.emissiveIntensity = e.on ? i ? 1.6 + Math.sin(A * 2.4 + r * 1.7) * 1.2 : 2 : 0.03;
  }), n.spin && e.on && (n.spin.rotation.y -= t * 3.5), n.swing && i && (n.swing.rotation.z = Math.sin(A * 2.2) * 0.22), n.breathe) {
    const a = e.item.model === "cat" || e.item.key === "cat", r = a ? 1 + Math.sin(A * (s < 4 ? 5 : 1.6)) * (s < 4 ? 0.06 : i ? 0.02 : 0) : 1 + (s < 1.2 ? Math.sin(s * 12) * 0.05 * (1.2 - s) : 0);
    n.breathe.scale.set(r, a ? r : 1, r);
  }
  if (n.steam) {
    n.steam.visible = n.steam.userData.always === true || s < 6;
    const a = n.steam.userData.base ?? 0.84, r = n.steam.userData.step ?? 0.06;
    n.steam.visible && i && n.steam.children.forEach((g, I) => g.position.y = a + I * r + (s * 0.15 + I * 0.05) % (r * 3));
  }
  n.tilt && (n.tilt.rotation.z += ((s < 5 ? 0.75 : 0.35) - n.tilt.rotation.z) * Math.min(1, t * 3)), n.strum && (n.strum.rotation.z = s < 1.5 ? Math.sin(s * 40) * 0.02 * (1.5 - s) : 0);
}
function Hh(e, A) {
  e.traverse((t) => {
    const i = t;
    i.isLight && i.dispose();
    const n = t;
    if (!n.geometry && !n.material) return;
    n.geometry?.dispose();
    const s = Array.isArray(n.material) ? n.material : n.material ? [n.material] : [];
    for (const a of s) if (!(!A && a.userData.shared)) {
      for (const r of Object.values(a)) r instanceof gn && (A || !r.userData.shared) && r.dispose();
      a.dispose();
    }
  });
}
const ZXA = ["light", "fire", "spin", "twinkle", "candle"], aF = { living: "客廳", bedroom: "臥室", kitchen: "廚房", balcony: "陽台" };
function pz(e) {
  return (e.wall ?? []).map((A) => ({ memoryId: A.memoryId, title: A.title, date: A.date }));
}
function oF(e, A) {
  const t = getComputedStyle(document.documentElement).getPropertyValue(e).trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t) || /^rgba?\([\d.,\s%]+\)$/i.test(t) ? t.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/i, "rgb($1,$2,$3)") : A;
}
function qXA(e) {
  const { characterId: A, name: t, house: i, extras: n, room: s, onRoomChange: a, onHouse: r, onInteract: g, interactLine: I, onOpinion: C, onNotes: B, onEditChange: c, onResult: E, onFrame: d } = e, f = Ct(), m = M.useRef(null), p = M.useRef(null), [y, S] = M.useState(false), [b, L] = M.useState(false), [x, J] = M.useState(null), [R, Y] = M.useState(null), [O, P] = M.useState(false), [z, q] = M.useState(null), [H, W] = M.useState(null), [_, nA] = M.useState(null), [rA, CA] = M.useState(null), [BA, hA] = M.useState(false), mA = M.useMemo(() => MoA(i), [i.grid.cols, i.grid.rows, i.grid.maxPerRoom, i.roomSize.width, i.roomSize.depth]), IA = M.useRef({ characterId: A, house: i, room: s, edit: b, extras: n, onHouse: r, onInteract: g, onOpinion: C, onResult: E, onFrame: d });
  IA.current = { characterId: A, house: i, room: s, edit: b, extras: n, onHouse: r, onInteract: g, onOpinion: C, onResult: E, onFrame: d };
  const V = M.useRef(null), EA = M.useRef(null), cA = M.useRef(null);
  cA.current = x;
  const aA = M.useRef(null), dA = M.useCallback((G, Z = "info") => W({ text: G, kind: Z, id: Date.now() + Math.random() }), []);
  M.useEffect(() => {
    if (!H) return;
    const G = window.setTimeout(() => W((Z) => Z?.id === H.id ? null : Z), H.kind === "ta" ? 5200 : 3200);
    return () => window.clearTimeout(G);
  }, [H]);
  const xA = M.useCallback((G) => {
    const { house: Z, extras: iA } = IA.current, tA = Z.catalog[G], fA = iA?.items[G], XA = tA?.interact ?? (fA ? { verb: fA.interact.verb, kind: fA.interact.kind ?? null, lines: fA.interact.lines } : null);
    return { name: tA?.name ?? fA?.name ?? G, model: tA?.model ?? null, flat: tA ? !!tA.flat : !!fA?.flat, base: tA ? !!tA.base : !!iA?.base.includes(G), cells: tA?.cells ?? null, interact: XA, memory: (tA?.memory?.length ? tA.memory : fA?.memory) ?? [], action: tA?.action ?? null, actionLabel: tA?.actionLabel ?? null };
  }, []), te = M.useCallback((G) => xA(G).flat, [xA]), vA = M.useCallback((G) => xA(G).name, [xA]), Ae = M.useCallback((G, Z) => Xh(G, Z).map((iA) => {
    const tA = G.catalog[iA.key];
    return { key: iA.key, gx: iA.gx, gy: iA.gy, rot: iA.rot, size: iA.size, model: tA?.model ?? null, label: tA?.name, flat: tA ? !!tA.flat : !!IA.current.extras?.items[iA.key]?.flat, kind: tA?.interact?.kind ?? IA.current.extras?.items[iA.key]?.interact.kind ?? null };
  }), []), Fe = M.useCallback(() => {
    const G = IA.current.room;
    return (p.current?.list() ?? []).map((Z) => ({ key: Z.key, room: G, gx: Z.gx, gy: Z.gy, rot: Z.rot, size: Z.size }));
  }, []), VA = M.useCallback((G) => {
    IA.current.onHouse(G.house), IA.current.onResult?.(G), !G.ok && G.reason === "needs_opinion" && G.opinion && (IA.current.onOpinion ? IA.current.onOpinion(G.opinion) : nA(G.opinion));
  }, []), DA = M.useCallback((G, Z) => {
    const iA = G instanceof To ? G.body : void 0;
    if (iA?.house) {
      const fA = FA.current.busyKeys();
      Z && fA.delete(Z), p.current?.setItems(Ae(iA.house, IA.current.room), fA), IA.current.onHouse(iA.house);
    }
    const tA = iA?.reason ? ag(iA.reason, { with: iA.with, nameOf: vA, max: mA.maxPerRoom, fallback: iA.error }) : iA?.error ?? (G instanceof Error ? G.message : "沒有存成功");
    dA(tA, "error");
  }, [mA.maxPerRoom, vA, dA, Ae]), FA = M.useRef(null);
  FA.current || (FA.current = new o_A(i.ui?.saveDelayMs ?? A_A, async (G, Z) => {
    try {
      const iA = await oA.post(`${homeBase}${IA.current.characterId}/furniture`, { key: G, ...Z });
      VA(iA);
    } catch (iA) {
      DA(iA, G);
    }
  }));
  const ne = M.useCallback((G) => {
    const Z = xA(G), iA = ZXA.includes(Z.interact?.kind ?? "");
    let tA = p.current?.interact(G, Z.interact?.kind) ?? true;
    iA && !tA && Z.action && (tA = p.current?.interact(G, Z.interact?.kind) ?? true);
    const fA = Z.interact?.lines ?? [];
    Y(fA.length ? iA && fA.length > 1 ? fA[tA ? 0 : 1] : fA[Math.floor(Math.random() * fA.length)] : null), IA.current.onInteract?.(G);
  }, [xA]);
  M.useEffect(() => {
    if (!m.current) return;
    const G = document.documentElement, Z = (/* @__PURE__ */ new Date()).getHours();
    try {
      const tA = new $b(m.current, { room: IA.current.room, grid: mA, colors: { ok: oF("--ok", "#5fe0b0"), bad: oF("--danger", "#ff7d93"), accent: oF("--accent", "#6fb4ff") }, lite: G.dataset.fx === "lite", still: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || gG().motion === "off", night: Z >= 19 || Z < 6, longPressMs: IA.current.house.ui?.longPressMs, check: (fA, XA) => {
        const ie = p.current?.cellOf(fA);
        return ie ? cV(Fe(), { key: fA, room: IA.current.room, ...XA, size: ie.size }, mA, te) : { ok: false, reason: "out_of_bounds" };
      }, onTap: (fA) => {
        const XA = IA.current;
        if (fA?.startsWith(Xb)) {
          XA.onFrame?.(fA.slice(Xb.length));
          return;
        }
        if (P(false), !fA) {
          p.current?.select(null), J(null), Y(null);
          return;
        }
        if (p.current?.select(fA), J(fA), XA.edit) {
          Y(null);
          return;
        }
        ne(fA);
      }, onDrop: (fA, XA, ie) => {
        if (!ie.ok) {
          dA(ag(ie.reason, { with: ie.with, nameOf: vA, max: mA.maxPerRoom }), "error");
          return;
        }
        const $A = Xh(IA.current.house, IA.current.room).find((ZA) => ZA.key === fA);
        $A && $A.gx === XA.gx && $A.gy === XA.gy && $A.rot === XA.rot && !FA.current.busy(fA) || FA.current.push(fA, { room: IA.current.room, gx: XA.gx, gy: XA.gy, rot: XA.rot });
      }, onDrag: (fA) => {
        V.current = fA?.key ?? null, q(fA), fA && J(fA.key);
      } });
      p.current = tA, tA.setItems(Ae(IA.current.house, IA.current.room)), tA.setFrames(pz(IA.current.house));
    } catch {
      S(true);
    }
    const iA = FA.current;
    return () => {
      iA.flush(), p.current?.dispose(), p.current = null;
    };
  }, [A, mA]), M.useEffect(() => () => FA.current.dispose(), []), M.useEffect(() => {
    const G = p.current;
    if (!G) return;
    G.currentRoom() !== s && (G.setRoom(s), J(null), Y(null), P(false));
    const Z = FA.current.busyKeys();
    V.current && Z.add(V.current), G.setItems(Ae(i, s), Z), EA.current && G.cellOf(EA.current) ? (G.select(EA.current), J(EA.current), EA.current = null) : cA.current && !G.cellOf(cA.current) && V.current !== cA.current && (G.select(null), J(null), Y(null));
  }, [i, s, Ae]), M.useEffect(() => {
    p.current?.setFrames(pz(i));
  }, [i.wall, s]), M.useEffect(() => {
    p.current?.setEdit(b), c?.(b), b || FA.current.flush();
  }, [b]);
  const se = _ ?? (!C && i.pending && i.pending.id !== rA ? i.pending : null), pe = (G) => {
    const Z = p.current, iA = x ? Z?.cellOf(x) : null;
    if (!Z || !iA || !x) return;
    const tA = aA.current, XA = tA && tA.key === x && tA.last.gx === iA.gx && tA.last.gy === iA.gy && tA.last.rot === iA.rot ? tA.origin : { gx: iA.gx, gy: iA.gy, rot: iA.rot, size: iA.size }, ie = n_A(iA, G, mA, XA), $A = cV(Fe(), { key: x, room: s, ...ie, size: iA.size }, mA, te);
    if (!$A.ok) {
      dA(`轉不過來：${ag($A.reason, { with: $A.with, nameOf: vA, max: mA.maxPerRoom })}`, "error");
      return;
    }
    aA.current = { key: x, origin: XA, last: ie }, Z.setCell(x, ie), FA.current.push(x, { room: s, gx: ie.gx, gy: ie.gy, rot: ie.rot });
  }, de = async (G) => {
    const Z = xA(G);
    if (Z.base) {
      dA(ag("base_item"), "error");
      return;
    }
    hA(true);
    try {
      await FA.current.drop(G);
      const iA = await oA.del(`${homeBase}${A}/furniture/${encodeURIComponent(G)}`);
      VA(iA), p.current?.select(null), J(null), dA(`${Z.name}收進收納了`);
    } catch (iA) {
      DA(iA, G);
    } finally {
      hA(false);
    }
  }, Me = async (G, Z) => {
    const iA = p.current, tA = iA?.cellOf(G);
    if (!tA) return;
    const fA = Xh(i, Z).filter(($A) => $A.key !== G), XA = QG(fA, { key: G, room: Z, gx: tA.gx, gy: tA.gy, rot: tA.rot, size: tA.size }, mA, te), ie = i.rooms.find(($A) => $A.id === Z)?.name ?? aF[Z];
    if (!XA) {
      dA(fA.length >= mA.maxPerRoom ? ag("room_full", { max: mA.maxPerRoom }) : `${ie}放不下了，先收起一些家具`, "error");
      return;
    }
    hA(true);
    try {
      await FA.current.drop(G);
      const $A = await oA.post(`${homeBase}${A}/furniture`, { key: G, room: Z, ...XA });
      VA($A), iA?.select(null), J(null), dA(`${xA(G).name}搬到${ie}了`);
    } catch ($A) {
      DA($A, G);
    } finally {
      hA(false);
    }
  }, Te = async (G) => {
    const Z = i.catalog[G];
    if (!Z) return;
    const iA = Fe();
    if (iA.length >= mA.maxPerRoom) {
      dA(ag("room_full", { max: mA.maxPerRoom }), "error");
      return;
    }
    const tA = NoA(Z, mA), fA = QG(iA, { key: G, room: s, ...tA, size: Z.cells }, mA, te);
    if (!fA) {
      dA("這個房間放不下了，換個房間或先收起一些家具", "error");
      return;
    }
    hA(true);
    try {
      const XA = await oA.post(`${homeBase}${A}/furniture`, { key: G, room: s, ...fA });
      XA.ok ? (EA.current = G, P(false), dA(`${Z.name}放進${aF[s]}了`)) : XA.reason === "needs_opinion" && P(false), VA(XA);
    } catch (XA) {
      DA(XA, null);
    } finally {
      hA(false);
    }
  }, yA = async (G, Z) => {
    hA(true);
    try {
      const iA = await oA.post(`${homeBase}${A}/opinion/${G.id}`, { choice: Z });
      iA.placed && (EA.current = G.key), r(iA.house), dA(`${t}：${iA.ourHomeLine ?? iA.line}`, "ta");
    } catch (iA) {
      DA(iA, null);
    } finally {
      nA(null), CA(G.id), hA(false);
    }
  }, gA = (G) => {
    const Z = `/character/${A}`;
    G === "notes" ? B() : f(G === "phone" ? `/c/${A}/phone` : G === "diary" ? `${Z}/diary` : G === "facts" ? `${Z}/memories` : `${Z}/memories?tab=${G}`);
  };
  if (y) return o.jsxs("div", { className: "r3d r3d-fail", children: [o.jsx("p", { children: "這台裝置的瀏覽器開不了 3D 畫面（沒有 WebGL）。" }), o.jsx("p", { className: "small", children: "家具清單和留言匣在下面還是可以用。" })] });
  const YA = (G) => i.rooms.find((Z) => Z.id === G)?.name ?? aF[G], eA = x ? xA(x) : null, k = x && I?.key === x ? I.text : R, v = s_A(i, (G) => !!ogA(G, i.catalog[G])), F = Xh(i, s).length;
  return o.jsxs("div", { className: "r3d", "data-room": s, "data-edit": b ? "1" : "0", "data-sel": x ?? "", "data-drag": z ? z.check.ok ? "ok" : "bad" : "", "data-items": F, children: [o.jsx("div", { className: "r3d-canvas", ref: m, "aria-label": `和 ${t} 的家：${YA(s)}（3D）。${b ? "按住家具拖動，放開會對齊格子。" : "點一下家具會互動。"}`, role: "img" }), o.jsxs("div", { className: "r3d-top", children: [o.jsx("div", { className: "r3d-tabs", role: "tablist", "aria-label": "房間", children: lV.map((G) => o.jsx("button", { type: "button", role: "tab", "aria-selected": G === s, className: `r3d-tab ${G === s ? "on" : ""}`, onClick: () => G !== s && a(G), children: YA(G) }, G)) }), o.jsxs("button", { type: "button", className: `r3d-edit ${b ? "on" : ""}`, "aria-pressed": b, onClick: () => L((G) => !G), children: [b ? o.jsx(Sc, { size: 15 }) : o.jsx(gT, { size: 15 }), " ", b ? "完成" : "布置"] })] }), H ? o.jsx("p", { className: `r3d-toast ${H.kind}`, role: H.kind === "error" ? "alert" : "status", children: H.text }, H.id) : z ? o.jsx("p", { className: `r3d-hint ${z.check.ok ? "ok" : "bad"}`, role: "status", children: z.check.ok ? "放開就放在這裡" : ag(z.check.reason, { with: z.check.with, nameOf: vA, max: mA.maxPerRoom }) }) : !x && o.jsx("p", { className: "r3d-hint", children: b ? "按住家具 0.3 秒拖動・放開會對齊格子" : "點家具互動・滑動空白處轉視角" }), x && eA && !z && o.jsxs("div", { className: "r3d-panel", role: "dialog", "aria-label": eA.name, children: [o.jsxs("div", { className: "r3d-head", children: [o.jsx("b", { children: eA.name }), o.jsxs("span", { className: "r3d-tools", children: [b && o.jsxs(o.Fragment, { children: [o.jsx("button", { type: "button", className: "r3d-ic", "aria-label": "往左轉", disabled: BA, onClick: () => pe(-1), children: o.jsx(Mb, { size: 16 }) }), o.jsx("button", { type: "button", className: "r3d-ic", "aria-label": "往右轉", disabled: BA, onClick: () => pe(1), children: o.jsx(GJA, { size: 16 }) }), o.jsx("button", { type: "button", className: "r3d-ic", "aria-label": "收起來", disabled: BA, onClick: () => {
    de(x);
  }, children: o.jsx(PsA, { size: 16 }) })] }), o.jsx("button", { type: "button", className: "r3d-ic", "aria-label": "關閉", onClick: () => {
    p.current?.select(null), J(null), Y(null);
  }, children: o.jsx(rn, { size: 16 }) })] })] }), b ? o.jsxs("div", { className: "r3d-move", children: [o.jsx("span", { className: "r3d-sub", children: eA.base ? "基本家具・可以搬到：" : "搬到：" }), lV.filter((G) => G !== s).map((G) => o.jsx("button", { type: "button", className: "r3d-chip", disabled: BA, onClick: () => {
    Me(x, G);
  }, children: YA(G) }, G))] }) : o.jsxs(o.Fragment, { children: [k && o.jsx("p", { className: "r3d-line", children: k }), o.jsxs("div", { className: "r3d-acts", children: [eA.interact && o.jsxs("button", { type: "button", className: "r3d-btn main", onClick: () => ne(x), children: [o.jsx(Bp, { size: 15 }), " ", eA.actionLabel ?? eA.interact.verb] }), eA.memory.map((G) => o.jsxs("button", { type: "button", className: "r3d-btn mem", onClick: () => gA(G.to), children: [o.jsx(WC, { size: 15 }), " ", G.label] }, G.to + G.label))] })] })] }), b && !x && !z && o.jsxs("div", { className: `r3d-store ${O ? "open" : ""}`, children: [o.jsxs("button", { type: "button", className: "r3d-store-btn", "aria-expanded": O, onClick: () => P((G) => !G), children: [o.jsx(Sb, { size: 16 }), " 收納 ", v.length > 0 && o.jsx("span", { className: "r3d-count", children: v.length }), o.jsxs("span", { className: "r3d-sub", children: [YA(s), " ", F, "/", mA.maxPerRoom] })] }), O && o.jsxs("div", { className: "r3d-shelf", role: "list", "aria-label": "收納裡的家具", children: [v.length === 0 && o.jsx("p", { className: "r3d-sub r3d-empty", children: "收納是空的：家裡的家具都擺出來了。" }), v.map((G) => {
    const Z = i.catalog[G], iA = Z?.gift ?? null;
    return o.jsxs("button", { type: "button", role: "listitem", className: "r3d-item", disabled: BA, onClick: () => {
      Te(G);
    }, children: [o.jsx("b", { children: Z?.name ?? G }), o.jsxs("span", { className: "r3d-sub", children: [Z ? `${Z.cells[0]}×${Z.cells[1]} 格` : "", iA ? `・${iA.label}` : "", koA(Z) ? "・要和 TA 商量" : ""] })] }, G);
  })] })] }), se && !z && o.jsxs("div", { className: "r3d-panel r3d-opinion", role: "dialog", "aria-label": `${t}的想法`, children: [o.jsxs("p", { className: "r3d-line", children: [o.jsxs("b", { children: [t, "："] }), se.line] }), o.jsxs("div", { className: "r3d-acts", children: [o.jsx("button", { type: "button", className: "r3d-btn main", disabled: BA, onClick: () => {
    yA(se, "defer");
  }, children: "聽你的" }), o.jsx("button", { type: "button", className: "r3d-btn", disabled: BA, onClick: () => {
    yA(se, "insist");
  }, children: "堅持放" }), o.jsx("button", { type: "button", className: "r3d-btn ghost", onClick: () => {
    nA(null), CA(se.id);
  }, children: "等一下再說" })] })] })] });
}
const VXA = Object.freeze(Object.defineProperty({ __proto__: null, default: qXA }, Symbol.toStringTag, { value: "Module" }));
return { city: tXA.default, home: VXA.default };
}
