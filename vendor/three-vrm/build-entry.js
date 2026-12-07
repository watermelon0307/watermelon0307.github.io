/* 餘溫 · VRM 專用的 three.js 組合包（os/avatar-stage.js 用）
   重新打包：npm i three@0.187.0 @pixiv/three-vrm@3.6.1 esbuild，然後
   npx esbuild build-entry.js --bundle --format=esm --minify --target=es2019 --legal-comments=none --outfile=three-vrm.bundle.min.js
   three 0.187.0 + GLTFLoader（three/examples）+ @pixiv/three-vrm 3.6.1，用 esbuild 打包成一個 ES 模組。
   跟 vendor/three/three.min.js（其他頁面用的精簡版）分開放，互不影響。 */
export {
  WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, AmbientLight, HemisphereLight, Clock,
  Vector3, Quaternion, Euler, Object3D, Box3, Color, MathUtils, SRGBColorSpace, NoToneMapping
} from 'three';
export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
export { VRMLoaderPlugin, VRMUtils, VRMExpressionPresetName, VRMHumanBoneName } from '@pixiv/three-vrm';
export const REVISION_INFO = { three: '0.187.0', threeVrm: '3.6.1' };
