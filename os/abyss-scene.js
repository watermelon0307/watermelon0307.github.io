// The original WARMTH lake and shared scene geometry. Keep this factory
// self-contained for both WebGL on the page and the canvas worker.
document.currentScript.warmthScene = function createOpeningGeometry() {
var j6=Object.create;var Fc=Object.defineProperty;var eh=Object.getOwnPropertyDescriptor;var th=Object.getOwnPropertyNames;var nh=Object.getPrototypeOf,ih=Object.prototype.hasOwnProperty;var rh=(n,e)=>()=>{try{return e||n((e={exports:{}}).exports,e),e.exports}catch(t){throw e=0,t}};var sh=(n,e,t,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let r of th(e))!ih.call(n,r)&&r!==t&&Fc(n,r,{get:()=>e[r],enumerable:!(i=eh(e,r))||i.enumerable});return n};var oh=(n,e,t)=>(t=n!=null?j6(nh(n)):{},sh(e||!n||!n.__esModule?Fc(t,"default",{value:n,enumerable:!0}):t,n));
var y3=0,Jl=1,Q3=2;var Ko=1,E3=2,Ds=3,Mn=0,l0=1,mt=2,Wi=0,Ns=1,Lt=2,jl=3,e2=4,bn=5;var Wr=100,M3=101,b3=102,w3=103,_3=104,S3=200,W0=201,T3=202,A3=203,t2=204,Ei=205,R3=206,C3=207,P3=208,L3=209,I3=210,F3=211,D3=212,N3=213,H3=214,p1=0,m1=1,v1=2,Es=3,g1=4,x1=5,y1=6,Q1=7,n2=0,U3=1,B3=2,Hn=0,Jo=1,jo=2,ea=3,ta=4,na=5,Xr=6,ai=7;var i2=300,qr=301,Hs=302,X1=303,q1=304,an=1e3,K0=1001,Ms=1002,G0=1003,k3=1004;var ia=1005;var M0=1006,Z1=1007;var X0=1008;var Un=1009,r2=1010,s2=1011,Us=1012,Y1=1013,li=1014,$n=1015,o0=1016,$1=1017,K1=1018,Zr=1020,o2=35902,a2=35899,l2=1021,c2=1022,Bn=1023,Oi=1026,Xi=1027,J1=1028,j1=1029,ur=1030,e5=1031;var t5=1033,ra=33776,sa=33777,oa=33778,aa=33779,n5=35840,i5=35841,r5=35842,s5=35843,o5=36196,a5=37492,l5=37496,c5=37488,u5=37489,la=37490,h5=37491,d5=37808,f5=37809,p5=37810,m5=37811,v5=37812,g5=37813,x5=37814,y5=37815,Q5=37816,E5=37817,M5=37818,b5=37819,w5=37820,_5=37821,S5=36492,T5=36494,A5=36495,R5=36283,C5=36284,ca=36285,P5=36286;var _o=2300,E1=2301,d1=2302,kl=2303,Ol=2400,zl=2401,Vl=2402;var O3=3200;var u2=0,z3=1,q0="",h0="srgb",So="srgb-linear",To="linear",t0="srgb";var f1=7680;var V3=519,G3=512,W3=513,X3=514,h2=515,q3=516,Z3=517,d2=518,f2=519,Y3=35044,T0=35048;var p2="300 es",qn=2e3,Ao=2001;function ah(n){for(let e=n.length-1;e>=0;--e)if(n[e]>=65535)return!0;return!1}function lh(n){return ArrayBuffer.isView(n)&&!(n instanceof DataView)}function Ro(n){return document.createElementNS("http://www.w3.org/1999/xhtml",n)}function $3(){let n=Ro("canvas");return n.style.display="block",n}var Dc={},bs=null;function m2(...n){let e="THREE."+n.shift();bs?bs("log",e,...n):console.log(e,...n)}function K3(n){let e=n[0];if(typeof e=="string"&&e.startsWith("TSL:")){let t=n[1];t&&t.isStackTrace?n[0]+=" "+t.getLocation():n[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return n}function wt(...n){n=K3(n);let e="THREE."+n.shift();if(bs)bs("warn",e,...n);else{let t=n[0];t&&t.isStackTrace?console.warn(t.getError(e)):console.warn(e,...n)}}function At(...n){n=K3(n);let e="THREE."+n.shift();if(bs)bs("error",e,...n);else{let t=n[0];t&&t.isStackTrace?console.error(t.getError(e)):console.error(e,...n)}}function Qo(...n){let e=n.join(" ");e in Dc||(Dc[e]=!0,wt(...n))}function J3(n,e,t){return new Promise(function(i,r){function s(){switch(n.clientWaitSync(e,n.SYNC_FLUSH_COMMANDS_BIT,0)){case n.WAIT_FAILED:r();break;case n.TIMEOUT_EXPIRED:setTimeout(s,t);break;default:i()}}setTimeout(s,t)})}var j3={[p1]:p1,[v1]:y1,[g1]:g1,[Es]:x1,[m1]:m1,[y1]:v1,[Q1]:Q1,[x1]:Es},gi=class{addEventListener(e,t){this._listeners===void 0&&(this._listeners={});let i=this._listeners;i[e]===void 0&&(i[e]=[]),i[e].indexOf(t)===-1&&i[e].push(t)}hasEventListener(e,t){let i=this._listeners;return i===void 0?!1:i[e]!==void 0&&i[e].indexOf(t)!==-1}removeEventListener(e,t){let i=this._listeners;if(i===void 0)return;let r=i[e];if(r!==void 0){let s=r.indexOf(t);s!==-1&&r.splice(s,1)}}dispatchEvent(e){let t=this._listeners;if(t===void 0)return;let i=t[e.type];if(i!==void 0){e.target=this;let r=i.slice(0);for(let s=0,o=r.length;s<o;s++)r[s].call(this,e);e.target=null}}},sn=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"],Nc=1234567,Eo=Math.PI/180,ws=180/Math.PI;function Yr(){let n=Math.random()*4294967295|0,e=Math.random()*4294967295|0,t=Math.random()*4294967295|0,i=Math.random()*4294967295|0;return(sn[n&255]+sn[n>>8&255]+sn[n>>16&255]+sn[n>>24&255]+"-"+sn[e&255]+sn[e>>8&255]+"-"+sn[e>>16&15|64]+sn[e>>24&255]+"-"+sn[t&63|128]+sn[t>>8&255]+"-"+sn[t>>16&255]+sn[t>>24&255]+sn[i&255]+sn[i>>8&255]+sn[i>>16&255]+sn[i>>24&255]).toLowerCase()}function zt(n,e,t){return Math.max(e,Math.min(t,n))}function v2(n,e){return(n%e+e)%e}function ch(n,e,t,i,r){return i+(n-e)*(r-i)/(t-e)}function uh(n,e,t){return n!==e?(t-n)/(e-n):0}function Mo(n,e,t){return(1-t)*n+t*e}function hh(n,e,t,i){return Mo(n,e,1-Math.exp(-t*i))}function dh(n,e=1){return e-Math.abs(v2(n,e*2)-e)}function fh(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*(3-2*n))}function ph(n,e,t){return n<=e?0:n>=t?1:(n=(n-e)/(t-e),n*n*n*(n*(n*6-15)+10))}function mh(n,e){return n+Math.floor(Math.random()*(e-n+1))}function vh(n,e){return n+Math.random()*(e-n)}function gh(n){return n*(.5-Math.random())}function xh(n){n!==void 0&&(Nc=n);let e=Nc+=1831565813;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}function yh(n){return n*Eo}function Qh(n){return n*ws}function Eh(n){return n>0&&Number.isInteger(n)&&2**Math.round(Math.log2(n))===n}function Mh(n){return Math.pow(2,Math.ceil(Math.log(n)/Math.LN2))}function g2(n){return Math.pow(2,Math.floor(Math.log(n)/Math.LN2))}function bh(n,e,t,i,r){let s=Math.cos,o=Math.sin,l=s(t/2),a=o(t/2),c=s((e+i)/2),u=o((e+i)/2),d=s((e-i)/2),h=o((e-i)/2),f=s((i-e)/2),m=o((i-e)/2);switch(r){case"XYX":n.set(l*u,a*d,a*h,l*c);break;case"YZY":n.set(a*h,l*u,a*d,l*c);break;case"ZXZ":n.set(a*d,a*h,l*u,l*c);break;case"XZX":n.set(l*u,a*m,a*f,l*c);break;case"YXY":n.set(a*f,l*u,a*m,l*c);break;case"ZYZ":n.set(a*m,a*f,l*u,l*c);break;default:wt("MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: "+r)}}function x2(n){switch(n.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function eu(n,e){if(e.constructor===Float32Array)return n;let t=x2(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(n/t,-1)}function tu(n,e){if(e.constructor===Float32Array)return n;let t=x2(e);if(t===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(n*t)}var p0={DEG2RAD:Eo,RAD2DEG:ws,generateUUID:Yr,clamp:zt,euclideanModulo:v2,mapLinear:ch,inverseLerp:uh,lerp:Mo,damp:hh,pingpong:dh,smoothstep:fh,smootherstep:ph,randInt:mh,randFloat:vh,randFloatSpread:gh,seededRandom:xh,degToRad:yh,radToDeg:Qh,isPowerOfTwo:Eh,ceilPowerOfTwo:Mh,floorPowerOfTwo:g2,setQuaternionFromProperEuler:bh,normalize:tu,denormalize:eu},w2=class w2{constructor(e=0,t=0){this.x=e,this.y=t}get width(){return this.x}set width(e){this.x=e}get height(){return this.y}set height(e){this.y=e}set(e,t){return this.x=e,this.y=t,this}setScalar(e){return this.x=e,this.y=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;default:throw new Error("THREE.Vector2: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y)}copy(e){return this.x=e.x,this.y=e.y,this}add(e){return this.x+=e.x,this.y+=e.y,this}addScalar(e){return this.x+=e,this.y+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this}subScalar(e){return this.x-=e,this.y-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this}multiply(e){return this.x*=e.x,this.y*=e.y,this}multiplyScalar(e){return this.x*=e,this.y*=e,this}divide(e){return this.x/=e.x,this.y/=e.y,this}divideScalar(e){return this.multiplyScalar(1/e)}applyMatrix3(e){let t=this.x,i=this.y,r=e.elements;return this.x=r[0]*t+r[3]*i+r[6],this.y=r[1]*t+r[4]*i+r[7],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this}clamp(e,t){return this.x=zt(this.x,e.x,t.x),this.y=zt(this.y,e.y,t.y),this}clampScalar(e,t){return this.x=zt(this.x,e,t),this.y=zt(this.y,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(zt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(e){return this.x*e.x+this.y*e.y}cross(e){return this.x*e.y-this.y*e.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(zt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y;return t*t+i*i}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this}equals(e){return e.x===this.x&&e.y===this.y}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this}rotateAround(e,t){let i=Math.cos(t),r=Math.sin(t),s=this.x-e.x,o=this.y-e.y;return this.x=s*i-o*r+e.x,this.y=s*r+o*i+e.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}};w2.prototype.isVector2=!0;var De=w2,n0=class{constructor(e=0,t=0,i=0,r=1){this.isQuaternion=!0,this._x=e,this._y=t,this._z=i,this._w=r}static slerpFlat(e,t,i,r,s,o,l){let a=i[r+0],c=i[r+1],u=i[r+2],d=i[r+3],h=s[o+0],f=s[o+1],m=s[o+2],E=s[o+3];if(d!==E||a!==h||c!==f||u!==m){let g=a*h+c*f+u*m+d*E;g<0&&(h=-h,f=-f,m=-m,E=-E,g=-g);let p=1-l;if(g<.9995){let x=Math.acos(g),M=Math.sin(x);p=Math.sin(p*x)/M,l=Math.sin(l*x)/M,a=a*p+h*l,c=c*p+f*l,u=u*p+m*l,d=d*p+E*l}else{a=a*p+h*l,c=c*p+f*l,u=u*p+m*l,d=d*p+E*l;let x=1/Math.sqrt(a*a+c*c+u*u+d*d);a*=x,c*=x,u*=x,d*=x}}e[t]=a,e[t+1]=c,e[t+2]=u,e[t+3]=d}static multiplyQuaternionsFlat(e,t,i,r,s,o){let l=i[r],a=i[r+1],c=i[r+2],u=i[r+3],d=s[o],h=s[o+1],f=s[o+2],m=s[o+3];return e[t]=l*m+u*d+a*f-c*h,e[t+1]=a*m+u*h+c*d-l*f,e[t+2]=c*m+u*f+l*h-a*d,e[t+3]=u*m-l*d-a*h-c*f,e}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get w(){return this._w}set w(e){this._w=e,this._onChangeCallback()}set(e,t,i,r){return this._x=e,this._y=t,this._z=i,this._w=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(e){return this._x=e.x,this._y=e.y,this._z=e.z,this._w=e.w,this._onChangeCallback(),this}setFromEuler(e,t=!0){let i=e._x,r=e._y,s=e._z,o=e._order,l=Math.cos,a=Math.sin,c=l(i/2),u=l(r/2),d=l(s/2),h=a(i/2),f=a(r/2),m=a(s/2);switch(o){case"XYZ":this._x=h*u*d+c*f*m,this._y=c*f*d-h*u*m,this._z=c*u*m+h*f*d,this._w=c*u*d-h*f*m;break;case"YXZ":this._x=h*u*d+c*f*m,this._y=c*f*d-h*u*m,this._z=c*u*m-h*f*d,this._w=c*u*d+h*f*m;break;case"ZXY":this._x=h*u*d-c*f*m,this._y=c*f*d+h*u*m,this._z=c*u*m+h*f*d,this._w=c*u*d-h*f*m;break;case"ZYX":this._x=h*u*d-c*f*m,this._y=c*f*d+h*u*m,this._z=c*u*m-h*f*d,this._w=c*u*d+h*f*m;break;case"YZX":this._x=h*u*d+c*f*m,this._y=c*f*d+h*u*m,this._z=c*u*m-h*f*d,this._w=c*u*d-h*f*m;break;case"XZY":this._x=h*u*d-c*f*m,this._y=c*f*d-h*u*m,this._z=c*u*m+h*f*d,this._w=c*u*d+h*f*m;break;default:wt("Quaternion: .setFromEuler() encountered an unknown order: "+o)}return t===!0&&this._onChangeCallback(),this}setFromAxisAngle(e,t){let i=t/2,r=Math.sin(i);return this._x=e.x*r,this._y=e.y*r,this._z=e.z*r,this._w=Math.cos(i),this._onChangeCallback(),this}setFromRotationMatrix(e){let t=e.elements,i=t[0],r=t[4],s=t[8],o=t[1],l=t[5],a=t[9],c=t[2],u=t[6],d=t[10],h=i+l+d;if(h>0){let f=.5/Math.sqrt(h+1);this._w=.25/f,this._x=(u-a)*f,this._y=(s-c)*f,this._z=(o-r)*f}else if(i>l&&i>d){let f=2*Math.sqrt(1+i-l-d);this._w=(u-a)/f,this._x=.25*f,this._y=(r+o)/f,this._z=(s+c)/f}else if(l>d){let f=2*Math.sqrt(1+l-i-d);this._w=(s-c)/f,this._x=(r+o)/f,this._y=.25*f,this._z=(a+u)/f}else{let f=2*Math.sqrt(1+d-i-l);this._w=(o-r)/f,this._x=(s+c)/f,this._y=(a+u)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(e,t){let i=e.dot(t)+1;return i<1e-8?(i=0,Math.abs(e.x)>Math.abs(e.z)?(this._x=-e.y,this._y=e.x,this._z=0,this._w=i):(this._x=0,this._y=-e.z,this._z=e.y,this._w=i)):(this._x=e.y*t.z-e.z*t.y,this._y=e.z*t.x-e.x*t.z,this._z=e.x*t.y-e.y*t.x,this._w=i),this.normalize()}angleTo(e){return 2*Math.acos(Math.abs(zt(this.dot(e),-1,1)))}rotateTowards(e,t){let i=this.angleTo(e);if(i===0)return this;let r=Math.min(1,t/i);return this.slerp(e,r),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(e){return this._x*e._x+this._y*e._y+this._z*e._z+this._w*e._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let e=this.length();return e===0?(this._x=0,this._y=0,this._z=0,this._w=1):(e=1/e,this._x=this._x*e,this._y=this._y*e,this._z=this._z*e,this._w=this._w*e),this._onChangeCallback(),this}multiply(e){return this.multiplyQuaternions(this,e)}premultiply(e){return this.multiplyQuaternions(e,this)}multiplyQuaternions(e,t){let i=e._x,r=e._y,s=e._z,o=e._w,l=t._x,a=t._y,c=t._z,u=t._w;return this._x=i*u+o*l+r*c-s*a,this._y=r*u+o*a+s*l-i*c,this._z=s*u+o*c+i*a-r*l,this._w=o*u-i*l-r*a-s*c,this._onChangeCallback(),this}slerp(e,t){let i=e._x,r=e._y,s=e._z,o=e._w,l=this.dot(e);l<0&&(i=-i,r=-r,s=-s,o=-o,l=-l);let a=1-t;if(l<.9995){let c=Math.acos(l),u=Math.sin(c);a=Math.sin(a*c)/u,t=Math.sin(t*c)/u,this._x=this._x*a+i*t,this._y=this._y*a+r*t,this._z=this._z*a+s*t,this._w=this._w*a+o*t,this._onChangeCallback()}else this._x=this._x*a+i*t,this._y=this._y*a+r*t,this._z=this._z*a+s*t,this._w=this._w*a+o*t,this.normalize();return this}slerpQuaternions(e,t,i){return this.copy(e).slerp(t,i)}random(){let e=2*Math.PI*Math.random(),t=2*Math.PI*Math.random(),i=Math.random(),r=Math.sqrt(1-i),s=Math.sqrt(i);return this.set(r*Math.sin(e),r*Math.cos(e),s*Math.sin(t),s*Math.cos(t))}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._w===this._w}fromArray(e,t=0){return this._x=e[t],this._y=e[t+1],this._z=e[t+2],this._w=e[t+3],this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._w,e}fromBufferAttribute(e,t){return this._x=e.getX(t),this._y=e.getY(t),this._z=e.getZ(t),this._w=e.getW(t),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},_2=class _2{constructor(e=0,t=0,i=0){this.x=e,this.y=t,this.z=i}set(e,t,i){return i===void 0&&(i=this.z),this.x=e,this.y=t,this.z=i,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;default:throw new Error("THREE.Vector3: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this}multiplyVectors(e,t){return this.x=e.x*t.x,this.y=e.y*t.y,this.z=e.z*t.z,this}applyEuler(e){return this.applyQuaternion(Hc.setFromEuler(e))}applyAxisAngle(e,t){return this.applyQuaternion(Hc.setFromAxisAngle(e,t))}applyMatrix3(e){let t=this.x,i=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[3]*i+s[6]*r,this.y=s[1]*t+s[4]*i+s[7]*r,this.z=s[2]*t+s[5]*i+s[8]*r,this}applyNormalMatrix(e){return this.applyMatrix3(e).normalize()}applyMatrix4(e){let t=this.x,i=this.y,r=this.z,s=e.elements,o=1/(s[3]*t+s[7]*i+s[11]*r+s[15]);return this.x=(s[0]*t+s[4]*i+s[8]*r+s[12])*o,this.y=(s[1]*t+s[5]*i+s[9]*r+s[13])*o,this.z=(s[2]*t+s[6]*i+s[10]*r+s[14])*o,this}applyQuaternion(e){let t=this.x,i=this.y,r=this.z,s=e.x,o=e.y,l=e.z,a=e.w,c=2*(o*r-l*i),u=2*(l*t-s*r),d=2*(s*i-o*t);return this.x=t+a*c+o*d-l*u,this.y=i+a*u+l*c-s*d,this.z=r+a*d+s*u-o*c,this}project(e){return this.applyMatrix4(e.matrixWorldInverse).applyMatrix4(e.projectionMatrix)}unproject(e){return this.applyMatrix4(e.projectionMatrixInverse).applyMatrix4(e.matrixWorld)}transformDirection(e){let t=this.x,i=this.y,r=this.z,s=e.elements;return this.x=s[0]*t+s[4]*i+s[8]*r,this.y=s[1]*t+s[5]*i+s[9]*r,this.z=s[2]*t+s[6]*i+s[10]*r,this.normalize()}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this}divideScalar(e){return this.multiplyScalar(1/e)}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this}clamp(e,t){return this.x=zt(this.x,e.x,t.x),this.y=zt(this.y,e.y,t.y),this.z=zt(this.z,e.z,t.z),this}clampScalar(e,t){return this.x=zt(this.x,e,t),this.y=zt(this.y,e,t),this.z=zt(this.z,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(zt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this}cross(e){return this.crossVectors(this,e)}crossVectors(e,t){let i=e.x,r=e.y,s=e.z,o=t.x,l=t.y,a=t.z;return this.x=r*a-s*l,this.y=s*o-i*a,this.z=i*l-r*o,this}projectOnVector(e){let t=e.lengthSq();if(t===0)return this.set(0,0,0);let i=e.dot(this)/t;return this.copy(e).multiplyScalar(i)}projectOnPlane(e){return gl.copy(this).projectOnVector(e),this.sub(gl)}reflect(e){return this.sub(gl.copy(e).multiplyScalar(2*this.dot(e)))}angleTo(e){let t=Math.sqrt(this.lengthSq()*e.lengthSq());if(t===0)return Math.PI/2;let i=this.dot(e)/t;return Math.acos(zt(i,-1,1))}distanceTo(e){return Math.sqrt(this.distanceToSquared(e))}distanceToSquared(e){let t=this.x-e.x,i=this.y-e.y,r=this.z-e.z;return t*t+i*i+r*r}manhattanDistanceTo(e){return Math.abs(this.x-e.x)+Math.abs(this.y-e.y)+Math.abs(this.z-e.z)}setFromSpherical(e){return this.setFromSphericalCoords(e.radius,e.phi,e.theta)}setFromSphericalCoords(e,t,i){let r=Math.sin(t)*e;return this.x=r*Math.sin(i),this.y=Math.cos(t)*e,this.z=r*Math.cos(i),this}setFromCylindrical(e){return this.setFromCylindricalCoords(e.radius,e.theta,e.y)}setFromCylindricalCoords(e,t,i){return this.x=e*Math.sin(t),this.y=i,this.z=e*Math.cos(t),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this}setFromMatrixScale(e){let t=this.setFromMatrixColumn(e,0).length(),i=this.setFromMatrixColumn(e,1).length(),r=this.setFromMatrixColumn(e,2).length();return this.x=t,this.y=i,this.z=r,this}setFromMatrixColumn(e,t){return this.fromArray(e.elements,t*4)}setFromMatrix3Column(e,t){return this.fromArray(e.elements,t*3)}setFromEuler(e){return this.x=e._x,this.y=e._y,this.z=e._z,this}setFromColor(e){return this.x=e.r,this.y=e.g,this.z=e.b,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let e=Math.random()*Math.PI*2,t=Math.random()*2-1,i=Math.sqrt(1-t*t);return this.x=i*Math.cos(e),this.y=t,this.z=i*Math.sin(e),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}};_2.prototype.isVector3=!0;var R=_2,gl=new R,Hc=new n0,S2=class S2{constructor(e,t,i,r,s,o,l,a,c){this.elements=[1,0,0,0,1,0,0,0,1],e!==void 0&&this.set(e,t,i,r,s,o,l,a,c)}set(e,t,i,r,s,o,l,a,c){let u=this.elements;return u[0]=e,u[1]=r,u[2]=l,u[3]=t,u[4]=s,u[5]=a,u[6]=i,u[7]=o,u[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],this}extractBasis(e,t,i){return e.setFromMatrix3Column(this,0),t.setFromMatrix3Column(this,1),i.setFromMatrix3Column(this,2),this}setFromMatrix4(e){let t=e.elements;return this.set(t[0],t[4],t[8],t[1],t[5],t[9],t[2],t[6],t[10]),this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,r=t.elements,s=this.elements,o=i[0],l=i[3],a=i[6],c=i[1],u=i[4],d=i[7],h=i[2],f=i[5],m=i[8],E=r[0],g=r[3],p=r[6],x=r[1],M=r[4],y=r[7],w=r[2],b=r[5],v=r[8];return s[0]=o*E+l*x+a*w,s[3]=o*g+l*M+a*b,s[6]=o*p+l*y+a*v,s[1]=c*E+u*x+d*w,s[4]=c*g+u*M+d*b,s[7]=c*p+u*y+d*v,s[2]=h*E+f*x+m*w,s[5]=h*g+f*M+m*b,s[8]=h*p+f*y+m*v,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[3]*=e,t[6]*=e,t[1]*=e,t[4]*=e,t[7]*=e,t[2]*=e,t[5]*=e,t[8]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[1],r=e[2],s=e[3],o=e[4],l=e[5],a=e[6],c=e[7],u=e[8];return t*o*u-t*l*c-i*s*u+i*l*a+r*s*c-r*o*a}invert(){let e=this.elements,t=e[0],i=e[1],r=e[2],s=e[3],o=e[4],l=e[5],a=e[6],c=e[7],u=e[8],d=u*o-l*c,h=l*a-u*s,f=c*s-o*a,m=t*d+i*h+r*f;if(m===0)return this.set(0,0,0,0,0,0,0,0,0);let E=1/m;return e[0]=d*E,e[1]=(r*c-u*i)*E,e[2]=(l*i-r*o)*E,e[3]=h*E,e[4]=(u*t-r*a)*E,e[5]=(r*s-l*t)*E,e[6]=f*E,e[7]=(i*a-c*t)*E,e[8]=(o*t-i*s)*E,this}transpose(){let e,t=this.elements;return e=t[1],t[1]=t[3],t[3]=e,e=t[2],t[2]=t[6],t[6]=e,e=t[5],t[5]=t[7],t[7]=e,this}getNormalMatrix(e){return this.setFromMatrix4(e).invert().transpose()}transposeIntoArray(e){let t=this.elements;return e[0]=t[0],e[1]=t[3],e[2]=t[6],e[3]=t[1],e[4]=t[4],e[5]=t[7],e[6]=t[2],e[7]=t[5],e[8]=t[8],this}setUvTransform(e,t,i,r,s,o,l){let a=Math.cos(s),c=Math.sin(s);return this.set(i*a,i*c,-i*(a*o+c*l)+o+e,-r*c,r*a,-r*(-c*o+a*l)+l+t,0,0,1),this}scale(e,t){return Qo("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply(xl.makeScale(e,t)),this}rotate(e){return Qo("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply(xl.makeRotation(-e)),this}translate(e,t){return Qo("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply(xl.makeTranslation(e,t)),this}makeTranslation(e,t){return e.isVector2?this.set(1,0,e.x,0,1,e.y,0,0,1):this.set(1,0,e,0,1,t,0,0,1),this}makeRotation(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,i,t,0,0,0,1),this}makeScale(e,t){return this.set(e,0,0,0,t,0,0,0,1),this}equals(e){let t=this.elements,i=e.elements;for(let r=0;r<9;r++)if(t[r]!==i[r])return!1;return!0}fromArray(e,t=0){for(let i=0;i<9;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e}clone(){return new this.constructor().fromArray(this.elements)}};S2.prototype.isMatrix3=!0;var yt=S2,xl=new yt,Uc=new yt().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),Bc=new yt().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function wh(){let n={enabled:!0,workingColorSpace:So,spaces:{},convert:function(r,s,o){return this.enabled===!1||s===o||!s||!o||(this.spaces[s].transfer===t0&&(r.r=ki(r.r),r.g=ki(r.g),r.b=ki(r.b)),this.spaces[s].primaries!==this.spaces[o].primaries&&(r.applyMatrix3(this.spaces[s].toXYZ),r.applyMatrix3(this.spaces[o].fromXYZ)),this.spaces[o].transfer===t0&&(r.r=Qs(r.r),r.g=Qs(r.g),r.b=Qs(r.b))),r},workingToColorSpace:function(r,s){return this.convert(r,this.workingColorSpace,s)},colorSpaceToWorking:function(r,s){return this.convert(r,s,this.workingColorSpace)},getPrimaries:function(r){return this.spaces[r].primaries},getTransfer:function(r){return r===q0?To:this.spaces[r].transfer},getToneMappingMode:function(r){return this.spaces[r].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(r,s=this.workingColorSpace){return r.fromArray(this.spaces[s].luminanceCoefficients)},define:function(r){Object.assign(this.spaces,r)},_getMatrix:function(r,s,o){return r.copy(this.spaces[o].fromXYZ).multiply(this.spaces[s].toXYZ)},_getDrawingBufferColorSpace:function(r){return this.spaces[r].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(r=this.workingColorSpace){return this.spaces[r].workingColorSpaceConfig.unpackColorSpace}},e=[.64,.33,.3,.6,.15,.06],t=[.2126,.7152,.0722],i=[.3127,.329];return n.define({[So]:{primaries:e,whitePoint:i,transfer:To,toXYZ:Uc,fromXYZ:Bc,luminanceCoefficients:t,workingColorSpaceConfig:{unpackColorSpace:h0},outputColorSpaceConfig:{drawingBufferColorSpace:h0}},[h0]:{primaries:e,whitePoint:i,transfer:t0,toXYZ:Uc,fromXYZ:Bc,luminanceCoefficients:t,outputColorSpaceConfig:{drawingBufferColorSpace:h0}}}),n}var Wt=wh();function ki(n){return n<.04045?n*.0773993808:Math.pow(n*.9478672986+.0521327014,2.4)}function Qs(n){return n<.0031308?n*12.92:1.055*Math.pow(n,.41666)-.055}var os,M1=class{static getDataURL(e,t="image/png"){if(/^data:/i.test(e.src)||typeof HTMLCanvasElement>"u")return e.src;let i;if(e instanceof HTMLCanvasElement)i=e;else{os===void 0&&(os=Ro("canvas")),os.width=e.width,os.height=e.height;let r=os.getContext("2d");e instanceof ImageData?r.putImageData(e,0,0):r.drawImage(e,0,0,e.width,e.height),i=os}return i.toDataURL(t)}static sRGBToLinear(e){if(typeof HTMLImageElement<"u"&&e instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&e instanceof ImageBitmap){let t=Ro("canvas");t.width=e.width,t.height=e.height;let i=t.getContext("2d");i.drawImage(e,0,0,e.width,e.height);let r=i.getImageData(0,0,e.width,e.height),s=r.data;for(let o=0;o<s.length;o++)s[o]=ki(s[o]/255)*255;return i.putImageData(r,0,0),t}else if(e.data){let t=e.data.slice(0);for(let i=0;i<t.length;i++)t instanceof Uint8Array||t instanceof Uint8ClampedArray?t[i]=Math.floor(ki(t[i]/255)*255):t[i]=ki(t[i]);return{data:t,width:e.width,height:e.height}}else return wt("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),e}},_h=0,_s=class{constructor(e=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:_h++}),this.uuid=Yr(),this.data=e,this.dataReady=!0,this.version=0}getSize(e){let t=this.data;return typeof HTMLVideoElement<"u"&&t instanceof HTMLVideoElement?e.set(t.videoWidth,t.videoHeight,0):typeof VideoFrame<"u"&&t instanceof VideoFrame?e.set(t.displayWidth,t.displayHeight,0):t!==null?e.set(t.width||0,t.height||0,t.depth||0):e.set(0,0,0),e}set needsUpdate(e){e===!0&&this.version++}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.images[this.uuid]!==void 0)return e.images[this.uuid];let i={uuid:this.uuid,url:""},r=this.data;if(r!==null){let s;if(Array.isArray(r)){s=[];for(let o=0,l=r.length;o<l;o++)r[o].isDataTexture?s.push(yl(r[o].image)):s.push(yl(r[o]))}else s=yl(r);i.url=s}return t||(e.images[this.uuid]=i),i}};function yl(n){return typeof HTMLImageElement<"u"&&n instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&n instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&n instanceof ImageBitmap?M1.getDataURL(n):n.data?{data:Array.from(n.data),width:n.width,height:n.height,type:n.data.constructor.name}:(wt("Texture: Unable to serialize Texture."),{})}var Sh=0,Ql=new R,vn=class n extends gi{constructor(e=n.DEFAULT_IMAGE,t=n.DEFAULT_MAPPING,i=K0,r=K0,s=M0,o=X0,l=Bn,a=Un,c=n.DEFAULT_ANISOTROPY,u=q0){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Sh++}),this.uuid=Yr(),this.name="",this.source=new _s(e),this.mipmaps=[],this.mapping=t,this.channel=0,this.wrapS=i,this.wrapT=r,this.magFilter=s,this.minFilter=o,this.anisotropy=c,this.format=l,this.internalFormat=null,this.type=a,this.offset=new De(0,0),this.repeat=new De(1,1),this.center=new De(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new yt,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=u,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(e&&e.depth&&e.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Ql).x}get height(){return this.source.getSize(Ql).y}get depth(){return this.source.getSize(Ql).z}get image(){return this.source.data}set image(e){this.source.data=e}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(e){return this.name=e.name,this.source=e.source,this.mipmaps=e.mipmaps.slice(0),this.mapping=e.mapping,this.channel=e.channel,this.wrapS=e.wrapS,this.wrapT=e.wrapT,this.magFilter=e.magFilter,this.minFilter=e.minFilter,this.anisotropy=e.anisotropy,this.format=e.format,this.internalFormat=e.internalFormat,this.type=e.type,this.normalized=e.normalized,this.offset.copy(e.offset),this.repeat.copy(e.repeat),this.center.copy(e.center),this.rotation=e.rotation,this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrix.copy(e.matrix),this.generateMipmaps=e.generateMipmaps,this.mipmapsAutoUpdate=e.mipmapsAutoUpdate,this.premultiplyAlpha=e.premultiplyAlpha,this.flipY=e.flipY,this.unpackAlignment=e.unpackAlignment,this.colorSpace=e.colorSpace,this.renderTarget=e.renderTarget,this.isRenderTargetTexture=e.isRenderTargetTexture,this.isPMREMTexture=e.isPMREMTexture,this.isArrayTexture=e.isArrayTexture,this.userData=JSON.parse(JSON.stringify(e.userData)),this.needsUpdate=!0,this}setValues(e){for(let t in e){let i=e[t];if(i===void 0){wt(`Texture.setValues(): parameter '${t}' has value of undefined.`);continue}let r=this[t];if(r===void 0){wt(`Texture.setValues(): property '${t}' does not exist.`);continue}r&&i&&r.isVector2&&i.isVector2||r&&i&&r.isVector3&&i.isVector3||r&&i&&r.isMatrix3&&i.isMatrix3?r.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";if(!t&&e.textures[this.uuid]!==void 0)return e.textures[this.uuid];let i={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(e).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(i.userData=this.userData),t||(e.textures[this.uuid]=i),i}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(e){if(this.mapping!==i2)return e;if(e.applyMatrix3(this.matrix),e.x<0||e.x>1)switch(this.wrapS){case an:e.x=e.x-Math.floor(e.x);break;case K0:e.x=e.x<0?0:1;break;case Ms:Math.abs(Math.floor(e.x)%2)===1?e.x=Math.ceil(e.x)-e.x:e.x=e.x-Math.floor(e.x);break}if(e.y<0||e.y>1)switch(this.wrapT){case an:e.y=e.y-Math.floor(e.y);break;case K0:e.y=e.y<0?0:1;break;case Ms:Math.abs(Math.floor(e.y)%2)===1?e.y=Math.ceil(e.y)-e.y:e.y=e.y-Math.floor(e.y);break}return this.flipY&&(e.y=1-e.y),e}set needsUpdate(e){e===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(e){e===!0&&this.pmremVersion++}};vn.DEFAULT_IMAGE=null;vn.DEFAULT_MAPPING=i2;vn.DEFAULT_ANISOTROPY=1;var T2=class T2{constructor(e=0,t=0,i=0,r=1){this.x=e,this.y=t,this.z=i,this.w=r}get width(){return this.z}set width(e){this.z=e}get height(){return this.w}set height(e){this.w=e}set(e,t,i,r){return this.x=e,this.y=t,this.z=i,this.w=r,this}setScalar(e){return this.x=e,this.y=e,this.z=e,this.w=e,this}setX(e){return this.x=e,this}setY(e){return this.y=e,this}setZ(e){return this.z=e,this}setW(e){return this.w=e,this}setComponent(e,t){switch(e){case 0:this.x=t;break;case 1:this.y=t;break;case 2:this.z=t;break;case 3:this.w=t;break;default:throw new Error("THREE.Vector4: index is out of range: "+e)}return this}getComponent(e){switch(e){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+e)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(e){return this.x=e.x,this.y=e.y,this.z=e.z,this.w=e.w!==void 0?e.w:1,this}add(e){return this.x+=e.x,this.y+=e.y,this.z+=e.z,this.w+=e.w,this}addScalar(e){return this.x+=e,this.y+=e,this.z+=e,this.w+=e,this}addVectors(e,t){return this.x=e.x+t.x,this.y=e.y+t.y,this.z=e.z+t.z,this.w=e.w+t.w,this}addScaledVector(e,t){return this.x+=e.x*t,this.y+=e.y*t,this.z+=e.z*t,this.w+=e.w*t,this}sub(e){return this.x-=e.x,this.y-=e.y,this.z-=e.z,this.w-=e.w,this}subScalar(e){return this.x-=e,this.y-=e,this.z-=e,this.w-=e,this}subVectors(e,t){return this.x=e.x-t.x,this.y=e.y-t.y,this.z=e.z-t.z,this.w=e.w-t.w,this}multiply(e){return this.x*=e.x,this.y*=e.y,this.z*=e.z,this.w*=e.w,this}multiplyScalar(e){return this.x*=e,this.y*=e,this.z*=e,this.w*=e,this}applyMatrix4(e){let t=this.x,i=this.y,r=this.z,s=this.w,o=e.elements;return this.x=o[0]*t+o[4]*i+o[8]*r+o[12]*s,this.y=o[1]*t+o[5]*i+o[9]*r+o[13]*s,this.z=o[2]*t+o[6]*i+o[10]*r+o[14]*s,this.w=o[3]*t+o[7]*i+o[11]*r+o[15]*s,this}divide(e){return this.x/=e.x,this.y/=e.y,this.z/=e.z,this.w/=e.w,this}divideScalar(e){return this.multiplyScalar(1/e)}setAxisAngleFromQuaternion(e){this.w=2*Math.acos(e.w);let t=Math.sqrt(1-e.w*e.w);return t<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=e.x/t,this.y=e.y/t,this.z=e.z/t),this}setAxisAngleFromRotationMatrix(e){let t,i,r,s,a=e.elements,c=a[0],u=a[4],d=a[8],h=a[1],f=a[5],m=a[9],E=a[2],g=a[6],p=a[10];if(Math.abs(u-h)<.01&&Math.abs(d-E)<.01&&Math.abs(m-g)<.01){if(Math.abs(u+h)<.1&&Math.abs(d+E)<.1&&Math.abs(m+g)<.1&&Math.abs(c+f+p-3)<.1)return this.set(1,0,0,0),this;t=Math.PI;let M=(c+1)/2,y=(f+1)/2,w=(p+1)/2,b=(u+h)/4,v=(d+E)/4,Q=(m+g)/4;return M>y&&M>w?M<.01?(i=0,r=.707106781,s=.707106781):(i=Math.sqrt(M),r=b/i,s=v/i):y>w?y<.01?(i=.707106781,r=0,s=.707106781):(r=Math.sqrt(y),i=b/r,s=Q/r):w<.01?(i=.707106781,r=.707106781,s=0):(s=Math.sqrt(w),i=v/s,r=Q/s),this.set(i,r,s,t),this}let x=Math.sqrt((g-m)*(g-m)+(d-E)*(d-E)+(h-u)*(h-u));return Math.abs(x)<.001&&(x=1),this.x=(g-m)/x,this.y=(d-E)/x,this.z=(h-u)/x,this.w=Math.acos((c+f+p-1)/2),this}setFromMatrixPosition(e){let t=e.elements;return this.x=t[12],this.y=t[13],this.z=t[14],this.w=t[15],this}min(e){return this.x=Math.min(this.x,e.x),this.y=Math.min(this.y,e.y),this.z=Math.min(this.z,e.z),this.w=Math.min(this.w,e.w),this}max(e){return this.x=Math.max(this.x,e.x),this.y=Math.max(this.y,e.y),this.z=Math.max(this.z,e.z),this.w=Math.max(this.w,e.w),this}clamp(e,t){return this.x=zt(this.x,e.x,t.x),this.y=zt(this.y,e.y,t.y),this.z=zt(this.z,e.z,t.z),this.w=zt(this.w,e.w,t.w),this}clampScalar(e,t){return this.x=zt(this.x,e,t),this.y=zt(this.y,e,t),this.z=zt(this.z,e,t),this.w=zt(this.w,e,t),this}clampLength(e,t){let i=this.length();return this.divideScalar(i||1).multiplyScalar(zt(i,e,t))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(e){return this.x*e.x+this.y*e.y+this.z*e.z+this.w*e.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(e){return this.normalize().multiplyScalar(e)}lerp(e,t){return this.x+=(e.x-this.x)*t,this.y+=(e.y-this.y)*t,this.z+=(e.z-this.z)*t,this.w+=(e.w-this.w)*t,this}lerpVectors(e,t,i){return this.x=e.x+(t.x-e.x)*i,this.y=e.y+(t.y-e.y)*i,this.z=e.z+(t.z-e.z)*i,this.w=e.w+(t.w-e.w)*i,this}equals(e){return e.x===this.x&&e.y===this.y&&e.z===this.z&&e.w===this.w}fromArray(e,t=0){return this.x=e[t],this.y=e[t+1],this.z=e[t+2],this.w=e[t+3],this}toArray(e=[],t=0){return e[t]=this.x,e[t+1]=this.y,e[t+2]=this.z,e[t+3]=this.w,e}fromBufferAttribute(e,t){return this.x=e.getX(t),this.y=e.getY(t),this.z=e.getZ(t),this.w=e.getW(t),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}};T2.prototype.isVector4=!0;var Ut=T2,b1=class extends gi{constructor(e=1,t=1,i={}){super(),i=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:M0,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},i),this.isRenderTarget=!0,this.width=e,this.height=t,this.depth=i.depth,this.scissor=new Ut(0,0,e,t),this.scissorTest=!1,this.viewport=new Ut(0,0,e,t),this.textures=[];let r=i.count;for(let s=0;s<r;s++)this.textures[s]=new vn({width:e,height:t,depth:i.depth}),this.textures[s].isRenderTargetTexture=!0,this.textures[s].renderTarget=this;this._setTextureOptions(i),this.depthBuffer=i.depthBuffer,this.stencilBuffer=i.stencilBuffer,this.resolveColorBuffer=i.resolveColorBuffer,this.resolveDepthBuffer=i.resolveDepthBuffer,this.resolveStencilBuffer=i.resolveStencilBuffer,this.storeMultisampledColorBuffer=i.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=i.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=i.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=i.depthTexture,this.samples=i.samples,this.multiview=i.multiview,this.useArrayDepthTexture=i.useArrayDepthTexture}_setTextureOptions(e={}){let t={minFilter:M0,generateMipmaps:!1,flipY:!1,internalFormat:null};e.mapping!==void 0&&(t.mapping=e.mapping),e.wrapS!==void 0&&(t.wrapS=e.wrapS),e.wrapT!==void 0&&(t.wrapT=e.wrapT),e.wrapR!==void 0&&(t.wrapR=e.wrapR),e.magFilter!==void 0&&(t.magFilter=e.magFilter),e.minFilter!==void 0&&(t.minFilter=e.minFilter),e.format!==void 0&&(t.format=e.format),e.type!==void 0&&(t.type=e.type),e.anisotropy!==void 0&&(t.anisotropy=e.anisotropy),e.colorSpace!==void 0&&(t.colorSpace=e.colorSpace),e.flipY!==void 0&&(t.flipY=e.flipY),e.generateMipmaps!==void 0&&(t.generateMipmaps=e.generateMipmaps),e.mipmapsAutoUpdate!==void 0&&(t.mipmapsAutoUpdate=e.mipmapsAutoUpdate),e.internalFormat!==void 0&&(t.internalFormat=e.internalFormat);for(let i=0;i<this.textures.length;i++)this.textures[i].setValues(t)}get texture(){return this.textures[0]}set texture(e){this.textures[0]=e}set depthTexture(e){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),e!==null&&e.renderTarget===null&&(e.renderTarget=this),this._depthTexture=e}get depthTexture(){return this._depthTexture}setSize(e,t,i=1){if(this.width!==e||this.height!==t||this.depth!==i){this.width=e,this.height=t,this.depth=i;for(let r=0,s=this.textures.length;r<s;r++)this.textures[r].image.width=e,this.textures[r].image.height=t,this.textures[r].image.depth=i,this.textures[r].isData3DTexture!==!0&&(this.textures[r].isArrayTexture=this.textures[r].image.depth>1);this.dispose()}this.viewport.set(0,0,e,t),this.scissor.set(0,0,e,t)}clone(){return new this.constructor().copy(this)}copy(e){this.width=e.width,this.height=e.height,this.depth=e.depth,this.scissor.copy(e.scissor),this.scissorTest=e.scissorTest,this.viewport.copy(e.viewport),this.textures.length=0;for(let t=0,i=e.textures.length;t<i;t++){this.textures[t]=e.textures[t].clone(),this.textures[t].isRenderTargetTexture=!0,this.textures[t].renderTarget=this;let r=Object.assign({},e.textures[t].image);this.textures[t].source=new _s(r)}if(this.depthBuffer=e.depthBuffer,this.stencilBuffer=e.stencilBuffer,this.resolveColorBuffer=e.resolveColorBuffer,this.resolveDepthBuffer=e.resolveDepthBuffer,this.resolveStencilBuffer=e.resolveStencilBuffer,this.storeMultisampledColorBuffer=e.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=e.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=e.storeMultisampledStencilBuffer,e.depthTexture!==null)if(e.depthTexture.renderTarget===e){let t=e.depthTexture.clone();t.renderTarget=null,this.depthTexture=t}else this.depthTexture=e.depthTexture;else this.depthTexture=null;return this.samples=e.samples,this.multiview=e.multiview,this.useArrayDepthTexture=e.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},qt=class extends b1{constructor(e=1,t=1,i={}){super(e,t,i),this.isWebGLRenderTarget=!0}},Co=class extends vn{constructor(e=null,t=1,i=1,r=1){super(null),this.isDataArrayTexture=!0,this.image={data:e,width:t,height:i,depth:r},this.magFilter=G0,this.minFilter=G0,this.wrapR=K0,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}addLayerUpdate(e){this.layerUpdates.add(e)}clearLayerUpdates(){this.layerUpdates.clear()}};var w1=class extends vn{constructor(e=null,t=1,i=1,r=1){super(null),this.isData3DTexture=!0,this.image={data:e,width:t,height:i,depth:r},this.magFilter=G0,this.minFilter=G0,this.wrapR=K0,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(e){return super.copy(e),this.wrapR=e.wrapR,this}};var W1=class W1{constructor(e,t,i,r,s,o,l,a,c,u,d,h,f,m,E,g){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],e!==void 0&&this.set(e,t,i,r,s,o,l,a,c,u,d,h,f,m,E,g)}set(e,t,i,r,s,o,l,a,c,u,d,h,f,m,E,g){let p=this.elements;return p[0]=e,p[4]=t,p[8]=i,p[12]=r,p[1]=s,p[5]=o,p[9]=l,p[13]=a,p[2]=c,p[6]=u,p[10]=d,p[14]=h,p[3]=f,p[7]=m,p[11]=E,p[15]=g,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new W1().fromArray(this.elements)}copy(e){let t=this.elements,i=e.elements;return t[0]=i[0],t[1]=i[1],t[2]=i[2],t[3]=i[3],t[4]=i[4],t[5]=i[5],t[6]=i[6],t[7]=i[7],t[8]=i[8],t[9]=i[9],t[10]=i[10],t[11]=i[11],t[12]=i[12],t[13]=i[13],t[14]=i[14],t[15]=i[15],this}copyPosition(e){let t=this.elements,i=e.elements;return t[12]=i[12],t[13]=i[13],t[14]=i[14],this}setFromMatrix3(e){let t=e.elements;return this.set(t[0],t[3],t[6],0,t[1],t[4],t[7],0,t[2],t[5],t[8],0,0,0,0,1),this}extractBasis(e,t,i){return this.determinantAffine()===0?(e.set(1,0,0),t.set(0,1,0),i.set(0,0,1),this):(e.setFromMatrixColumn(this,0),t.setFromMatrixColumn(this,1),i.setFromMatrixColumn(this,2),this)}makeBasis(e,t,i){return this.set(e.x,t.x,i.x,0,e.y,t.y,i.y,0,e.z,t.z,i.z,0,0,0,0,1),this}extractRotation(e){if(e.determinantAffine()===0)return this.identity();let t=this.elements,i=e.elements,r=1/as.setFromMatrixColumn(e,0).length(),s=1/as.setFromMatrixColumn(e,1).length(),o=1/as.setFromMatrixColumn(e,2).length();return t[0]=i[0]*r,t[1]=i[1]*r,t[2]=i[2]*r,t[3]=0,t[4]=i[4]*s,t[5]=i[5]*s,t[6]=i[6]*s,t[7]=0,t[8]=i[8]*o,t[9]=i[9]*o,t[10]=i[10]*o,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromEuler(e){let t=this.elements,i=e.x,r=e.y,s=e.z,o=Math.cos(i),l=Math.sin(i),a=Math.cos(r),c=Math.sin(r),u=Math.cos(s),d=Math.sin(s);if(e.order==="XYZ"){let h=o*u,f=o*d,m=l*u,E=l*d;t[0]=a*u,t[4]=-a*d,t[8]=c,t[1]=f+m*c,t[5]=h-E*c,t[9]=-l*a,t[2]=E-h*c,t[6]=m+f*c,t[10]=o*a}else if(e.order==="YXZ"){let h=a*u,f=a*d,m=c*u,E=c*d;t[0]=h+E*l,t[4]=m*l-f,t[8]=o*c,t[1]=o*d,t[5]=o*u,t[9]=-l,t[2]=f*l-m,t[6]=E+h*l,t[10]=o*a}else if(e.order==="ZXY"){let h=a*u,f=a*d,m=c*u,E=c*d;t[0]=h-E*l,t[4]=-o*d,t[8]=m+f*l,t[1]=f+m*l,t[5]=o*u,t[9]=E-h*l,t[2]=-o*c,t[6]=l,t[10]=o*a}else if(e.order==="ZYX"){let h=o*u,f=o*d,m=l*u,E=l*d;t[0]=a*u,t[4]=m*c-f,t[8]=h*c+E,t[1]=a*d,t[5]=E*c+h,t[9]=f*c-m,t[2]=-c,t[6]=l*a,t[10]=o*a}else if(e.order==="YZX"){let h=o*a,f=o*c,m=l*a,E=l*c;t[0]=a*u,t[4]=E-h*d,t[8]=m*d+f,t[1]=d,t[5]=o*u,t[9]=-l*u,t[2]=-c*u,t[6]=f*d+m,t[10]=h-E*d}else if(e.order==="XZY"){let h=o*a,f=o*c,m=l*a,E=l*c;t[0]=a*u,t[4]=-d,t[8]=c*u,t[1]=h*d+E,t[5]=o*u,t[9]=f*d-m,t[2]=m*d-f,t[6]=l*u,t[10]=E*d+h}return t[3]=0,t[7]=0,t[11]=0,t[12]=0,t[13]=0,t[14]=0,t[15]=1,this}makeRotationFromQuaternion(e){return this.compose(Th,e,Ah)}lookAt(e,t,i){let r=this.elements;return Cn.subVectors(e,t),Cn.lengthSq()===0&&(Cn.z=1),Cn.normalize(),tr.crossVectors(i,Cn),tr.lengthSq()===0&&(Math.abs(i.z)===1?Cn.x+=1e-4:Cn.z+=1e-4,Cn.normalize(),tr.crossVectors(i,Cn)),tr.normalize(),Ba.crossVectors(Cn,tr),r[0]=tr.x,r[4]=Ba.x,r[8]=Cn.x,r[1]=tr.y,r[5]=Ba.y,r[9]=Cn.y,r[2]=tr.z,r[6]=Ba.z,r[10]=Cn.z,this}multiply(e){return this.multiplyMatrices(this,e)}premultiply(e){return this.multiplyMatrices(e,this)}multiplyMatrices(e,t){let i=e.elements,r=t.elements,s=this.elements,o=i[0],l=i[4],a=i[8],c=i[12],u=i[1],d=i[5],h=i[9],f=i[13],m=i[2],E=i[6],g=i[10],p=i[14],x=i[3],M=i[7],y=i[11],w=i[15],b=r[0],v=r[4],Q=r[8],_=r[12],T=r[1],A=r[5],C=r[9],se=r[13],I=r[2],H=r[6],ie=r[10],k=r[14],X=r[3],ne=r[7],pe=r[11],xe=r[15];return s[0]=o*b+l*T+a*I+c*X,s[4]=o*v+l*A+a*H+c*ne,s[8]=o*Q+l*C+a*ie+c*pe,s[12]=o*_+l*se+a*k+c*xe,s[1]=u*b+d*T+h*I+f*X,s[5]=u*v+d*A+h*H+f*ne,s[9]=u*Q+d*C+h*ie+f*pe,s[13]=u*_+d*se+h*k+f*xe,s[2]=m*b+E*T+g*I+p*X,s[6]=m*v+E*A+g*H+p*ne,s[10]=m*Q+E*C+g*ie+p*pe,s[14]=m*_+E*se+g*k+p*xe,s[3]=x*b+M*T+y*I+w*X,s[7]=x*v+M*A+y*H+w*ne,s[11]=x*Q+M*C+y*ie+w*pe,s[15]=x*_+M*se+y*k+w*xe,this}multiplyScalar(e){let t=this.elements;return t[0]*=e,t[4]*=e,t[8]*=e,t[12]*=e,t[1]*=e,t[5]*=e,t[9]*=e,t[13]*=e,t[2]*=e,t[6]*=e,t[10]*=e,t[14]*=e,t[3]*=e,t[7]*=e,t[11]*=e,t[15]*=e,this}determinant(){let e=this.elements,t=e[0],i=e[4],r=e[8],s=e[12],o=e[1],l=e[5],a=e[9],c=e[13],u=e[2],d=e[6],h=e[10],f=e[14],m=e[3],E=e[7],g=e[11],p=e[15],x=a*f-c*h,M=l*f-c*d,y=l*h-a*d,w=o*f-c*u,b=o*h-a*u,v=o*d-l*u;return t*(E*x-g*M+p*y)-i*(m*x-g*w+p*b)+r*(m*M-E*w+p*v)-s*(m*y-E*b+g*v)}determinantAffine(){let e=this.elements,t=e[0],i=e[4],r=e[8],s=e[1],o=e[5],l=e[9],a=e[2],c=e[6],u=e[10];return t*(o*u-l*c)-i*(s*u-l*a)+r*(s*c-o*a)}transpose(){let e=this.elements,t;return t=e[1],e[1]=e[4],e[4]=t,t=e[2],e[2]=e[8],e[8]=t,t=e[6],e[6]=e[9],e[9]=t,t=e[3],e[3]=e[12],e[12]=t,t=e[7],e[7]=e[13],e[13]=t,t=e[11],e[11]=e[14],e[14]=t,this}setPosition(e,t,i){let r=this.elements;return e.isVector3?(r[12]=e.x,r[13]=e.y,r[14]=e.z):(r[12]=e,r[13]=t,r[14]=i),this}invert(){let e=this.elements,t=e[0],i=e[1],r=e[2],s=e[3],o=e[4],l=e[5],a=e[6],c=e[7],u=e[8],d=e[9],h=e[10],f=e[11],m=e[12],E=e[13],g=e[14],p=e[15],x=t*l-i*o,M=t*a-r*o,y=t*c-s*o,w=i*a-r*l,b=i*c-s*l,v=r*c-s*a,Q=u*E-d*m,_=u*g-h*m,T=u*p-f*m,A=d*g-h*E,C=d*p-f*E,se=h*p-f*g,I=x*se-M*C+y*A+w*T-b*_+v*Q;if(I===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let H=1/I;return e[0]=(l*se-a*C+c*A)*H,e[1]=(r*C-i*se-s*A)*H,e[2]=(E*v-g*b+p*w)*H,e[3]=(h*b-d*v-f*w)*H,e[4]=(a*T-o*se-c*_)*H,e[5]=(t*se-r*T+s*_)*H,e[6]=(g*y-m*v-p*M)*H,e[7]=(u*v-h*y+f*M)*H,e[8]=(o*C-l*T+c*Q)*H,e[9]=(i*T-t*C-s*Q)*H,e[10]=(m*b-E*y+p*x)*H,e[11]=(d*y-u*b-f*x)*H,e[12]=(l*_-o*A-a*Q)*H,e[13]=(t*A-i*_+r*Q)*H,e[14]=(E*M-m*w-g*x)*H,e[15]=(u*w-d*M+h*x)*H,this}scale(e){let t=this.elements,i=e.x,r=e.y,s=e.z;return t[0]*=i,t[4]*=r,t[8]*=s,t[1]*=i,t[5]*=r,t[9]*=s,t[2]*=i,t[6]*=r,t[10]*=s,t[3]*=i,t[7]*=r,t[11]*=s,this}getMaxScaleOnAxis(){let e=this.elements,t=e[0]*e[0]+e[1]*e[1]+e[2]*e[2],i=e[4]*e[4]+e[5]*e[5]+e[6]*e[6],r=e[8]*e[8]+e[9]*e[9]+e[10]*e[10];return Math.sqrt(Math.max(t,i,r))}makeTranslation(e,t,i){return e.isVector3?this.set(1,0,0,e.x,0,1,0,e.y,0,0,1,e.z,0,0,0,1):this.set(1,0,0,e,0,1,0,t,0,0,1,i,0,0,0,1),this}makeRotationX(e){let t=Math.cos(e),i=Math.sin(e);return this.set(1,0,0,0,0,t,-i,0,0,i,t,0,0,0,0,1),this}makeRotationY(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,0,i,0,0,1,0,0,-i,0,t,0,0,0,0,1),this}makeRotationZ(e){let t=Math.cos(e),i=Math.sin(e);return this.set(t,-i,0,0,i,t,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(e,t){let i=Math.cos(t),r=Math.sin(t),s=1-i,o=e.x,l=e.y,a=e.z,c=s*o,u=s*l;return this.set(c*o+i,c*l-r*a,c*a+r*l,0,c*l+r*a,u*l+i,u*a-r*o,0,c*a-r*l,u*a+r*o,s*a*a+i,0,0,0,0,1),this}makeScale(e,t,i){return this.set(e,0,0,0,0,t,0,0,0,0,i,0,0,0,0,1),this}makeShear(e,t,i,r,s,o){return this.set(1,i,s,0,e,1,o,0,t,r,1,0,0,0,0,1),this}compose(e,t,i){let r=this.elements,s=t._x,o=t._y,l=t._z,a=t._w,c=s+s,u=o+o,d=l+l,h=s*c,f=s*u,m=s*d,E=o*u,g=o*d,p=l*d,x=a*c,M=a*u,y=a*d,w=i.x,b=i.y,v=i.z;return r[0]=(1-(E+p))*w,r[1]=(f+y)*w,r[2]=(m-M)*w,r[3]=0,r[4]=(f-y)*b,r[5]=(1-(h+p))*b,r[6]=(g+x)*b,r[7]=0,r[8]=(m+M)*v,r[9]=(g-x)*v,r[10]=(1-(h+E))*v,r[11]=0,r[12]=e.x,r[13]=e.y,r[14]=e.z,r[15]=1,this}decompose(e,t,i){let r=this.elements;e.x=r[12],e.y=r[13],e.z=r[14];let s=this.determinantAffine();if(s===0)return i.set(1,1,1),t.identity(),this;let o=as.set(r[0],r[1],r[2]).length(),l=as.set(r[4],r[5],r[6]).length(),a=as.set(r[8],r[9],r[10]).length();s<0&&(o=-o),ni.copy(this);let c=1/o,u=1/l,d=1/a;return ni.elements[0]*=c,ni.elements[1]*=c,ni.elements[2]*=c,ni.elements[4]*=u,ni.elements[5]*=u,ni.elements[6]*=u,ni.elements[8]*=d,ni.elements[9]*=d,ni.elements[10]*=d,t.setFromRotationMatrix(ni),i.x=o,i.y=l,i.z=a,this}makePerspective(e,t,i,r,s,o,l=qn,a=!1){let c=this.elements,u=2*s/(t-e),d=2*s/(i-r),h=(t+e)/(t-e),f=(i+r)/(i-r),m,E;if(a)m=s/(o-s),E=o*s/(o-s);else if(l===qn)m=-(o+s)/(o-s),E=-2*o*s/(o-s);else if(l===Ao)m=-o/(o-s),E=-o*s/(o-s);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+l);return c[0]=u,c[4]=0,c[8]=h,c[12]=0,c[1]=0,c[5]=d,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=m,c[14]=E,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(e,t,i,r,s,o,l=qn,a=!1){let c=this.elements,u=2/(t-e),d=2/(i-r),h=-(t+e)/(t-e),f=-(i+r)/(i-r),m,E;if(a)m=1/(o-s),E=o/(o-s);else if(l===qn)m=-2/(o-s),E=-(o+s)/(o-s);else if(l===Ao)m=-1/(o-s),E=-s/(o-s);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+l);return c[0]=u,c[4]=0,c[8]=0,c[12]=h,c[1]=0,c[5]=d,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=m,c[14]=E,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(e){let t=this.elements,i=e.elements;for(let r=0;r<16;r++)if(t[r]!==i[r])return!1;return!0}fromArray(e,t=0){for(let i=0;i<16;i++)this.elements[i]=e[i+t];return this}toArray(e=[],t=0){let i=this.elements;return e[t]=i[0],e[t+1]=i[1],e[t+2]=i[2],e[t+3]=i[3],e[t+4]=i[4],e[t+5]=i[5],e[t+6]=i[6],e[t+7]=i[7],e[t+8]=i[8],e[t+9]=i[9],e[t+10]=i[10],e[t+11]=i[11],e[t+12]=i[12],e[t+13]=i[13],e[t+14]=i[14],e[t+15]=i[15],e}};W1.prototype.isMatrix4=!0;var Mt=W1,as=new R,ni=new Mt,Th=new R(0,0,0),Ah=new R(1,1,1),tr=new R,Ba=new R,Cn=new R,kc=new Mt,Oc=new n0,b0=class n{constructor(e=0,t=0,i=0,r=n.DEFAULT_ORDER){this.isEuler=!0,this._x=e,this._y=t,this._z=i,this._order=r}get x(){return this._x}set x(e){this._x=e,this._onChangeCallback()}get y(){return this._y}set y(e){this._y=e,this._onChangeCallback()}get z(){return this._z}set z(e){this._z=e,this._onChangeCallback()}get order(){return this._order}set order(e){this._order=e,this._onChangeCallback()}set(e,t,i,r=this._order){return this._x=e,this._y=t,this._z=i,this._order=r,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(e){return this._x=e._x,this._y=e._y,this._z=e._z,this._order=e._order,this._onChangeCallback(),this}setFromRotationMatrix(e,t=this._order,i=!0){let r=e.elements,s=r[0],o=r[4],l=r[8],a=r[1],c=r[5],u=r[9],d=r[2],h=r[6],f=r[10];switch(t){case"XYZ":this._y=Math.asin(zt(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-u,f),this._z=Math.atan2(-o,s)):(this._x=Math.atan2(h,c),this._z=0);break;case"YXZ":this._x=Math.asin(-zt(u,-1,1)),Math.abs(u)<.9999999?(this._y=Math.atan2(l,f),this._z=Math.atan2(a,c)):(this._y=Math.atan2(-d,s),this._z=0);break;case"ZXY":this._x=Math.asin(zt(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(-d,f),this._z=Math.atan2(-o,c)):(this._y=0,this._z=Math.atan2(a,s));break;case"ZYX":this._y=Math.asin(-zt(d,-1,1)),Math.abs(d)<.9999999?(this._x=Math.atan2(h,f),this._z=Math.atan2(a,s)):(this._x=0,this._z=Math.atan2(-o,c));break;case"YZX":this._z=Math.asin(zt(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(-u,c),this._y=Math.atan2(-d,s)):(this._x=0,this._y=Math.atan2(l,f));break;case"XZY":this._z=Math.asin(-zt(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(h,c),this._y=Math.atan2(l,s)):(this._x=Math.atan2(-u,f),this._y=0);break;default:wt("Euler: .setFromRotationMatrix() encountered an unknown order: "+t)}return this._order=t,i===!0&&this._onChangeCallback(),this}setFromQuaternion(e,t,i){return kc.makeRotationFromQuaternion(e),this.setFromRotationMatrix(kc,t,i)}setFromVector3(e,t=this._order){return this.set(e.x,e.y,e.z,t)}reorder(e){return Oc.setFromEuler(this),this.setFromQuaternion(Oc,e)}equals(e){return e._x===this._x&&e._y===this._y&&e._z===this._z&&e._order===this._order}fromArray(e){return this._x=e[0],this._y=e[1],this._z=e[2],e[3]!==void 0&&(this._order=e[3]),this._onChangeCallback(),this}toArray(e=[],t=0){return e[t]=this._x,e[t+1]=this._y,e[t+2]=this._z,e[t+3]=this._order,e}_onChange(e){return this._onChangeCallback=e,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};b0.DEFAULT_ORDER="XYZ";var Po=class{constructor(){this.mask=1}set(e){this.mask=(1<<e|0)>>>0}enable(e){this.mask|=1<<e|0}enableAll(){this.mask=-1}toggle(e){this.mask^=1<<e|0}disable(e){this.mask&=~(1<<e|0)}disableAll(){this.mask=0}test(e){return(this.mask&e.mask)!==0}isEnabled(e){return(this.mask&(1<<e|0))!==0}},Rh=0,zc=new R,ls=new n0,Fi=new Mt,ka=new R,ho=new R,Ch=new R,Ph=new n0,Vc=new R(1,0,0),Gc=new R(0,1,0),Wc=new R(0,0,1),Xc={type:"added"},Lh={type:"removed"},cs={type:"childadded",child:null},El={type:"childremoved",child:null},Qn=class n extends gi{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Rh++}),this.uuid=Yr(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=n.DEFAULT_UP.clone();let e=new R,t=new b0,i=new n0,r=new R(1,1,1);function s(){i.setFromEuler(t,!1)}function o(){t.setFromQuaternion(i,void 0,!1)}t._onChange(s),i._onChange(o),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:e},rotation:{configurable:!0,enumerable:!0,value:t},quaternion:{configurable:!0,enumerable:!0,value:i},scale:{configurable:!0,enumerable:!0,value:r},modelViewMatrix:{value:new Mt},normalMatrix:{value:new yt}}),this.matrix=new Mt,this.matrixWorld=new Mt,this.matrixAutoUpdate=n.DEFAULT_MATRIX_AUTO_UPDATE,this.matrixWorldAutoUpdate=n.DEFAULT_MATRIX_WORLD_AUTO_UPDATE,this.matrixWorldNeedsUpdate=!1,this.layers=new Po,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(e){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(e),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(e){return this.quaternion.premultiply(e),this}setRotationFromAxisAngle(e,t){this.quaternion.setFromAxisAngle(e,t)}setRotationFromEuler(e){this.quaternion.setFromEuler(e,!0)}setRotationFromMatrix(e){this.quaternion.setFromRotationMatrix(e)}setRotationFromQuaternion(e){this.quaternion.copy(e)}rotateOnAxis(e,t){return ls.setFromAxisAngle(e,t),this.quaternion.multiply(ls),this}rotateOnWorldAxis(e,t){return ls.setFromAxisAngle(e,t),this.quaternion.premultiply(ls),this}rotateX(e){return this.rotateOnAxis(Vc,e)}rotateY(e){return this.rotateOnAxis(Gc,e)}rotateZ(e){return this.rotateOnAxis(Wc,e)}translateOnAxis(e,t){return zc.copy(e).applyQuaternion(this.quaternion),this.position.add(zc.multiplyScalar(t)),this}translateX(e){return this.translateOnAxis(Vc,e)}translateY(e){return this.translateOnAxis(Gc,e)}translateZ(e){return this.translateOnAxis(Wc,e)}localToWorld(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(this.matrixWorld)}worldToLocal(e){return this.updateWorldMatrix(!0,!1),e.applyMatrix4(Fi.copy(this.matrixWorld).invert())}lookAt(e,t,i){e.isVector3?ka.copy(e):ka.set(e,t,i);let r=this.parent;this.updateWorldMatrix(!0,!1),ho.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?Fi.lookAt(ho,ka,this.up):Fi.lookAt(ka,ho,this.up),this.quaternion.setFromRotationMatrix(Fi),r&&(Fi.extractRotation(r.matrixWorld),ls.setFromRotationMatrix(Fi),this.quaternion.premultiply(ls.invert()))}add(e){if(arguments.length>1){for(let t=0;t<arguments.length;t++)this.add(arguments[t]);return this}return e===this?(At("Object3D.add: object can't be added as a child of itself.",e),this):(e&&e.isObject3D?(e.removeFromParent(),e.parent=this,this.children.push(e),e.dispatchEvent(Xc),cs.child=e,this.dispatchEvent(cs),cs.child=null):At("Object3D.add: object not an instance of THREE.Object3D.",e),this)}remove(e){if(arguments.length>1){for(let i=0;i<arguments.length;i++)this.remove(arguments[i]);return this}let t=this.children.indexOf(e);return t!==-1&&(e.parent=null,this.children.splice(t,1),e.dispatchEvent(Lh),El.child=e,this.dispatchEvent(El),El.child=null),this}removeFromParent(){let e=this.parent;return e!==null&&e.remove(this),this}clear(){return this.remove(...this.children)}attach(e){return this.updateWorldMatrix(!0,!1),Fi.copy(this.matrixWorld).invert(),e.parent!==null&&(e.parent.updateWorldMatrix(!0,!1),Fi.multiply(e.parent.matrixWorld)),e.applyMatrix4(Fi),e.removeFromParent(),e.parent=this,this.children.push(e),e.updateWorldMatrix(!1,!0),e.dispatchEvent(Xc),cs.child=e,this.dispatchEvent(cs),cs.child=null,this}getObjectById(e){return this.getObjectByProperty("id",e)}getObjectByName(e){return this.getObjectByProperty("name",e)}getObjectByProperty(e,t){if(this[e]===t)return this;for(let i=0,r=this.children.length;i<r;i++){let o=this.children[i].getObjectByProperty(e,t);if(o!==void 0)return o}}getObjectsByProperty(e,t,i=[]){this[e]===t&&i.push(this);let r=this.children;for(let s=0,o=r.length;s<o;s++)r[s].getObjectsByProperty(e,t,i);return i}getWorldPosition(e){return this.updateWorldMatrix(!0,!1),e.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ho,e,Ch),e}getWorldScale(e){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(ho,Ph,e),e}getWorldDirection(e){this.updateWorldMatrix(!0,!1);let t=this.matrixWorld.elements;return e.set(t[8],t[9],t[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(e){e(this);let t=this.children;for(let i=0,r=t.length;i<r;i++)t[i].traverse(e)}traverseVisible(e){if(this.visible===!1)return;e(this);let t=this.children;for(let i=0,r=t.length;i<r;i++)t[i].traverseVisible(e)}traverseAncestors(e){let t=this.parent;t!==null&&(e(t),t.traverseAncestors(e))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let e=this.pivot;if(e!==null){let t=e.x,i=e.y,r=e.z,s=this.matrix.elements;s[12]+=t-s[0]*t-s[4]*i-s[8]*r,s[13]+=i-s[1]*t-s[5]*i-s[9]*r,s[14]+=r-s[2]*t-s[6]*i-s[10]*r}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(e){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||e)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,e=!0);let t=this.children;for(let i=0,r=t.length;i<r;i++)t[i].updateMatrixWorld(e)}updateWorldMatrix(e,t,i=!1){let r=this.parent;if(e===!0&&r!==null&&r.updateWorldMatrix(!0,!1),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||i)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,i=!0),t===!0){let s=this.children;for(let o=0,l=s.length;o<l;o++)s[o].updateWorldMatrix(!1,!0,i)}}toJSON(e){let t=e===void 0||typeof e=="string",i={};t&&(e={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},i.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let r={};r.uuid=this.uuid,r.type=this.type,r.name=this.name,r.castShadow=this.castShadow,r.receiveShadow=this.receiveShadow,r.visible=this.visible,r.frustumCulled=this.frustumCulled,r.renderOrder=this.renderOrder,r.static=this.static,r.matrixAutoUpdate=this.matrixAutoUpdate,Object.keys(this.userData).length>0&&(r.userData=this.userData),r.layers=this.layers.mask,r.matrix=this.matrix.toArray(),r.up=this.up.toArray(),this.pivot!==null&&(r.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(r.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(r.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isInstancedMesh&&(r.type="InstancedMesh",r.count=this.count,r.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(r.instanceColor=this.instanceColor.toJSON())),this.isBatchedMesh&&(r.type="BatchedMesh",r.perObjectFrustumCulled=this.perObjectFrustumCulled,r.sortObjects=this.sortObjects,r.drawRanges=this._drawRanges,r.reservedRanges=this._reservedRanges,r.geometryInfo=this._geometryInfo.map(l=>({...l,boundingBox:l.boundingBox?l.boundingBox.toJSON():void 0,boundingSphere:l.boundingSphere?l.boundingSphere.toJSON():void 0})),r.instanceInfo=this._instanceInfo.map(l=>({...l})),r.availableInstanceIds=this._availableInstanceIds.slice(),r.availableGeometryIds=this._availableGeometryIds.slice(),r.nextIndexStart=this._nextIndexStart,r.nextVertexStart=this._nextVertexStart,r.geometryCount=this._geometryCount,r.maxInstanceCount=this._maxInstanceCount,r.maxVertexCount=this._maxVertexCount,r.maxIndexCount=this._maxIndexCount,r.geometryInitialized=this._geometryInitialized,r.matricesTexture=this._matricesTexture.toJSON(e),r.indirectTexture=this._indirectTexture.toJSON(e),this._colorsTexture!==null&&(r.colorsTexture=this._colorsTexture.toJSON(e)),this.boundingSphere!==null&&(r.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(r.boundingBox=this.boundingBox.toJSON()));function s(l,a){return l[a.uuid]===void 0&&(l[a.uuid]=a.toJSON(e)),a.uuid}if(this.isScene)this.background&&(this.background.isColor?r.background=this.background.toJSON():this.background.isTexture&&(r.background=this.background.toJSON(e).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(r.environment=this.environment.toJSON(e).uuid);else if(this.isMesh||this.isLine||this.isPoints){r.geometry=s(e.geometries,this.geometry);let l=this.geometry.parameters;if(l!==void 0&&l.shapes!==void 0){let a=l.shapes;if(Array.isArray(a))for(let c=0,u=a.length;c<u;c++){let d=a[c];s(e.shapes,d)}else s(e.shapes,a)}}if(this.isSkinnedMesh&&(r.bindMode=this.bindMode,r.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(s(e.skeletons,this.skeleton),r.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let l=[];for(let a=0,c=this.material.length;a<c;a++)l.push(s(e.materials,this.material[a]));r.material=l}else r.material=s(e.materials,this.material);if(this.children.length>0){r.children=[];for(let l=0;l<this.children.length;l++)r.children.push(this.children[l].toJSON(e).object)}if(this.animations.length>0){r.animations=[];for(let l=0;l<this.animations.length;l++){let a=this.animations[l];r.animations.push(s(e.animations,a))}}if(t){let l=o(e.geometries),a=o(e.materials),c=o(e.textures),u=o(e.images),d=o(e.shapes),h=o(e.skeletons),f=o(e.animations),m=o(e.nodes);l.length>0&&(i.geometries=l),a.length>0&&(i.materials=a),c.length>0&&(i.textures=c),u.length>0&&(i.images=u),d.length>0&&(i.shapes=d),h.length>0&&(i.skeletons=h),f.length>0&&(i.animations=f),m.length>0&&(i.nodes=m)}return i.object=r,i;function o(l){let a=[];for(let c in l){let u=l[c];delete u.metadata,a.push(u)}return a}}clone(e){return new this.constructor().copy(this,e)}copy(e,t=!0){if(this.name=e.name,this.up.copy(e.up),this.position.copy(e.position),this.rotation.order=e.rotation.order,this.quaternion.copy(e.quaternion),this.scale.copy(e.scale),this.pivot=e.pivot!==null?e.pivot.clone():null,this.matrix.copy(e.matrix),this.matrixWorld.copy(e.matrixWorld),this.matrixAutoUpdate=e.matrixAutoUpdate,this.matrixWorldAutoUpdate=e.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=e.matrixWorldNeedsUpdate,this.layers.mask=e.layers.mask,this.visible=e.visible,this.castShadow=e.castShadow,this.receiveShadow=e.receiveShadow,this.frustumCulled=e.frustumCulled,this.renderOrder=e.renderOrder,this.static=e.static,this.animations=e.animations.slice(),this.userData=JSON.parse(JSON.stringify(e.userData)),t===!0)for(let i=0;i<e.children.length;i++){let r=e.children[i];this.add(r.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}};Qn.DEFAULT_UP=new R(0,1,0);Qn.DEFAULT_MATRIX_AUTO_UPDATE=!0;Qn.DEFAULT_MATRIX_WORLD_AUTO_UPDATE=!0;var ot=class extends Qn{constructor(){super(),this.isGroup=!0,this.type="Group"}},Ih={type:"move"},Ss=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new ot,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new ot,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new R,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new R),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new ot,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new R,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new R,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(e){return this._targetRay!==null&&this._targetRay.dispatchEvent(e),this._grip!==null&&this._grip.dispatchEvent(e),this._hand!==null&&this._hand.dispatchEvent(e),this}connect(e){if(e&&e.hand){let t=this._hand;if(t)for(let i of e.hand.values())this._getHandJoint(t,i)}return this.dispatchEvent({type:"connected",data:e}),this}disconnect(e){return this.dispatchEvent({type:"disconnected",data:e}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(e,t,i){let r=null,s=null,o=null,l=this._targetRay,a=this._grip,c=this._hand;if(e&&t.session.visibilityState!=="visible-blurred"){if(c&&e.hand){o=!0;for(let E of e.hand.values()){let g=t.getJointPose(E,i),p=this._getHandJoint(c,E);g!==null&&(p.matrix.fromArray(g.transform.matrix),p.matrix.decompose(p.position,p.quaternion,p.scale),p.matrixWorldNeedsUpdate=!0,p.jointRadius=g.radius),p.visible=g!==null}let u=c.joints["index-finger-tip"],d=c.joints["thumb-tip"],h=u.position.distanceTo(d.position),f=.02,m=.005;c.inputState.pinching&&h>f+m?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:e.handedness,target:this})):!c.inputState.pinching&&h<=f-m&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:e.handedness,target:this}))}else a!==null&&e.gripSpace&&(s=t.getPose(e.gripSpace,i),s!==null&&(a.matrix.fromArray(s.transform.matrix),a.matrix.decompose(a.position,a.quaternion,a.scale),a.matrixWorldNeedsUpdate=!0,s.linearVelocity?(a.hasLinearVelocity=!0,a.linearVelocity.copy(s.linearVelocity)):a.hasLinearVelocity=!1,s.angularVelocity?(a.hasAngularVelocity=!0,a.angularVelocity.copy(s.angularVelocity)):a.hasAngularVelocity=!1,a.eventsEnabled&&a.dispatchEvent({type:"gripUpdated",data:e,target:this})));l!==null&&(r=t.getPose(e.targetRaySpace,i),r===null&&s!==null&&(r=s),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1,this.dispatchEvent(Ih)))}return l!==null&&(l.visible=r!==null),a!==null&&(a.visible=s!==null),c!==null&&(c.visible=o!==null),this}_getHandJoint(e,t){if(e.joints[t.jointName]===void 0){let i=new ot;i.matrixAutoUpdate=!1,i.visible=!1,e.joints[t.jointName]=i,e.add(i)}return e.joints[t.jointName]}},nu={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},nr={h:0,s:0,l:0},Oa={h:0,s:0,l:0};function Ml(n,e,t){return t<0&&(t+=1),t>1&&(t-=1),t<1/6?n+(e-n)*6*t:t<1/2?e:t<2/3?n+(e-n)*6*(2/3-t):n}var Ve=class{constructor(e,t,i){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(e,t,i)}set(e,t,i){if(t===void 0&&i===void 0){let r=e;r&&r.isColor?this.copy(r):typeof r=="number"?this.setHex(r):typeof r=="string"&&this.setStyle(r)}else this.setRGB(e,t,i);return this}setScalar(e){return this.r=e,this.g=e,this.b=e,this}setHex(e,t=h0){return e=Math.floor(e),this.r=(e>>16&255)/255,this.g=(e>>8&255)/255,this.b=(e&255)/255,Wt.colorSpaceToWorking(this,t),this}setRGB(e,t,i,r=Wt.workingColorSpace){return this.r=e,this.g=t,this.b=i,Wt.colorSpaceToWorking(this,r),this}setHSL(e,t,i,r=Wt.workingColorSpace){if(e=v2(e,1),t=zt(t,0,1),i=zt(i,0,1),t===0)this.r=this.g=this.b=i;else{let s=i<=.5?i*(1+t):i+t-i*t,o=2*i-s;this.r=Ml(o,s,e+1/3),this.g=Ml(o,s,e),this.b=Ml(o,s,e-1/3)}return Wt.colorSpaceToWorking(this,r),this}setStyle(e,t=h0){function i(s){s!==void 0&&parseFloat(s)<1&&wt("Color: Alpha component of "+e+" will be ignored.")}let r;if(r=/^(\w+)\(([^\)]*)\)/.exec(e)){let s,o=r[1],l=r[2];switch(o){case"rgb":case"rgba":if(s=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(s[4]),this.setRGB(Math.min(255,parseInt(s[1],10))/255,Math.min(255,parseInt(s[2],10))/255,Math.min(255,parseInt(s[3],10))/255,t);if(s=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(s[4]),this.setRGB(Math.min(100,parseFloat(s[1]))/100,Math.min(100,parseFloat(s[2]))/100,Math.min(100,parseFloat(s[3]))/100,t);break;case"hsl":case"hsla":if(s=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(l))return i(s[4]),this.setHSL(parseFloat(s[1])/360,parseFloat(s[2])/100,parseFloat(s[3])/100,t);break;default:wt("Color: Unknown color model "+e)}}else if(r=/^\#([A-Fa-f\d]+)$/.exec(e)){let s=r[1],o=s.length;if(o===3)return this.setRGB(parseInt(s.charAt(0),16)/15,parseInt(s.charAt(1),16)/15,parseInt(s.charAt(2),16)/15,t);if(o===6)return this.setHex(parseInt(s,16),t);wt("Color: Invalid hex color "+e)}else if(e&&e.length>0)return this.setColorName(e,t);return this}setColorName(e,t=h0){let i=nu[e.toLowerCase()];return i!==void 0?this.setHex(i,t):wt("Color: Unknown color "+e),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(e){return this.r=e.r,this.g=e.g,this.b=e.b,this}copySRGBToLinear(e){return this.r=ki(e.r),this.g=ki(e.g),this.b=ki(e.b),this}copyLinearToSRGB(e){return this.r=Qs(e.r),this.g=Qs(e.g),this.b=Qs(e.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(e=h0){return Wt.workingToColorSpace(on.copy(this),e),Math.round(zt(on.r*255,0,255))*65536+Math.round(zt(on.g*255,0,255))*256+Math.round(zt(on.b*255,0,255))}getHexString(e=h0){return("000000"+this.getHex(e).toString(16)).slice(-6)}getHSL(e,t=Wt.workingColorSpace){Wt.workingToColorSpace(on.copy(this),t);let i=on.r,r=on.g,s=on.b,o=Math.max(i,r,s),l=Math.min(i,r,s),a,c,u=(l+o)/2;if(l===o)a=0,c=0;else{let d=o-l;switch(c=u<=.5?d/(o+l):d/(2-o-l),o){case i:a=(r-s)/d+(r<s?6:0);break;case r:a=(s-i)/d+2;break;case s:a=(i-r)/d+4;break}a/=6}return e.h=a,e.s=c,e.l=u,e}getRGB(e,t=Wt.workingColorSpace){return Wt.workingToColorSpace(on.copy(this),t),e.r=on.r,e.g=on.g,e.b=on.b,e}getStyle(e=h0){Wt.workingToColorSpace(on.copy(this),e);let t=on.r,i=on.g,r=on.b;return e!==h0?`color(${e} ${t.toFixed(3)} ${i.toFixed(3)} ${r.toFixed(3)})`:`rgb(${Math.round(t*255)},${Math.round(i*255)},${Math.round(r*255)})`}offsetHSL(e,t,i){return this.getHSL(nr),this.setHSL(nr.h+e,nr.s+t,nr.l+i)}add(e){return this.r+=e.r,this.g+=e.g,this.b+=e.b,this}addColors(e,t){return this.r=e.r+t.r,this.g=e.g+t.g,this.b=e.b+t.b,this}addScalar(e){return this.r+=e,this.g+=e,this.b+=e,this}sub(e){return this.r=Math.max(0,this.r-e.r),this.g=Math.max(0,this.g-e.g),this.b=Math.max(0,this.b-e.b),this}multiply(e){return this.r*=e.r,this.g*=e.g,this.b*=e.b,this}multiplyScalar(e){return this.r*=e,this.g*=e,this.b*=e,this}lerp(e,t){return this.r+=(e.r-this.r)*t,this.g+=(e.g-this.g)*t,this.b+=(e.b-this.b)*t,this}lerpColors(e,t,i){return this.r=e.r+(t.r-e.r)*i,this.g=e.g+(t.g-e.g)*i,this.b=e.b+(t.b-e.b)*i,this}lerpHSL(e,t){this.getHSL(nr),e.getHSL(Oa);let i=Mo(nr.h,Oa.h,t),r=Mo(nr.s,Oa.s,t),s=Mo(nr.l,Oa.l,t);return this.setHSL(i,r,s),this}setFromVector3(e){return this.r=e.x,this.g=e.y,this.b=e.z,this}applyMatrix3(e){let t=this.r,i=this.g,r=this.b,s=e.elements;return this.r=s[0]*t+s[3]*i+s[6]*r,this.g=s[1]*t+s[4]*i+s[7]*r,this.b=s[2]*t+s[5]*i+s[8]*r,this}equals(e){return e.r===this.r&&e.g===this.g&&e.b===this.b}fromArray(e,t=0){return this.r=e[t],this.g=e[t+1],this.b=e[t+2],this}toArray(e=[],t=0){return e[t]=this.r,e[t+1]=this.g,e[t+2]=this.b,e}fromBufferAttribute(e,t){return this.r=e.getX(t),this.g=e.getY(t),this.b=e.getZ(t),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},on=new Ve;Ve.NAMES=nu;var ln=class extends Qn{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new b0,this.environmentIntensity=1,this.environmentRotation=new b0,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(e,t){return super.copy(e,t),this.background=e.background!==null?e.background.clone():null,this.environment=e.environment!==null?e.environment.clone():null,this.fog=e.fog!==null?e.fog.clone():null,this.backgroundBlurriness=e.backgroundBlurriness,this.backgroundIntensity=e.backgroundIntensity,this.backgroundRotation.copy(e.backgroundRotation),this.environmentIntensity=e.environmentIntensity,this.environmentRotation.copy(e.environmentRotation),this.overrideMaterial=e.overrideMaterial!==null?e.overrideMaterial.clone():null,this.matrixAutoUpdate=e.matrixAutoUpdate,this}toJSON(e){let t=super.toJSON(e);return this.fog!==null&&(t.object.fog=this.fog.toJSON()),t.object.backgroundBlurriness=this.backgroundBlurriness,t.object.backgroundIntensity=this.backgroundIntensity,t.object.backgroundRotation=this.backgroundRotation.toArray(),t.object.environmentIntensity=this.environmentIntensity,t.object.environmentRotation=this.environmentRotation.toArray(),t}},ii=new R,Di=new R,bl=new R,Ni=new R,us=new R,hs=new R,qc=new R,wl=new R,_l=new R,Sl=new R,Tl=new Ut,Al=new Ut,Rl=new Ut,or=class n{constructor(e=new R,t=new R,i=new R){this.a=e,this.b=t,this.c=i}static getNormal(e,t,i,r){r.subVectors(i,t),ii.subVectors(e,t),r.cross(ii);let s=r.lengthSq();return s>0?r.multiplyScalar(1/Math.sqrt(s)):r.set(0,0,0)}static getBarycoord(e,t,i,r,s){ii.subVectors(r,t),Di.subVectors(i,t),bl.subVectors(e,t);let o=ii.dot(ii),l=ii.dot(Di),a=ii.dot(bl),c=Di.dot(Di),u=Di.dot(bl),d=o*c-l*l;if(d===0)return s.set(0,0,0),null;let h=1/d,f=(c*a-l*u)*h,m=(o*u-l*a)*h;return s.set(1-f-m,m,f)}static containsPoint(e,t,i,r){return this.getBarycoord(e,t,i,r,Ni)===null?!1:Ni.x>=0&&Ni.y>=0&&Ni.x+Ni.y<=1}static getInterpolation(e,t,i,r,s,o,l,a){return this.getBarycoord(e,t,i,r,Ni)===null?(a.x=0,a.y=0,"z"in a&&(a.z=0),"w"in a&&(a.w=0),null):(a.setScalar(0),a.addScaledVector(s,Ni.x),a.addScaledVector(o,Ni.y),a.addScaledVector(l,Ni.z),a)}static getInterpolatedAttribute(e,t,i,r,s,o){return Tl.setScalar(0),Al.setScalar(0),Rl.setScalar(0),Tl.fromBufferAttribute(e,t),Al.fromBufferAttribute(e,i),Rl.fromBufferAttribute(e,r),o.setScalar(0),o.addScaledVector(Tl,s.x),o.addScaledVector(Al,s.y),o.addScaledVector(Rl,s.z),o}static isFrontFacing(e,t,i,r){return ii.subVectors(i,t),Di.subVectors(e,t),ii.cross(Di).dot(r)<0}set(e,t,i){return this.a.copy(e),this.b.copy(t),this.c.copy(i),this}setFromPointsAndIndices(e,t,i,r){return this.a.copy(e[t]),this.b.copy(e[i]),this.c.copy(e[r]),this}setFromAttributeAndIndices(e,t,i,r){return this.a.fromBufferAttribute(e,t),this.b.fromBufferAttribute(e,i),this.c.fromBufferAttribute(e,r),this}clone(){return new this.constructor().copy(this)}copy(e){return this.a.copy(e.a),this.b.copy(e.b),this.c.copy(e.c),this}getArea(){return ii.subVectors(this.c,this.b),Di.subVectors(this.a,this.b),ii.cross(Di).length()*.5}getMidpoint(e){return e.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(e){return n.getNormal(this.a,this.b,this.c,e)}getPlane(e){return e.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(e,t){return n.getBarycoord(e,this.a,this.b,this.c,t)}getInterpolation(e,t,i,r,s){return n.getInterpolation(e,this.a,this.b,this.c,t,i,r,s)}containsPoint(e){return n.containsPoint(e,this.a,this.b,this.c)}isFrontFacing(e){return n.isFrontFacing(this.a,this.b,this.c,e)}intersectsBox(e){return e.intersectsTriangle(this)}closestPointToPoint(e,t){let i=this.a,r=this.b,s=this.c,o,l;us.subVectors(r,i),hs.subVectors(s,i),wl.subVectors(e,i);let a=us.dot(wl),c=hs.dot(wl);if(a<=0&&c<=0)return t.copy(i);_l.subVectors(e,r);let u=us.dot(_l),d=hs.dot(_l);if(u>=0&&d<=u)return t.copy(r);let h=a*d-u*c;if(h<=0&&a>=0&&u<=0&&a-u>0)return o=a/(a-u),t.copy(i).addScaledVector(us,o);Sl.subVectors(e,s);let f=us.dot(Sl),m=hs.dot(Sl);if(m>=0&&f<=m)return t.copy(s);let E=f*c-a*m;if(E<=0&&c>=0&&m<=0)return l=c/(c-m),t.copy(i).addScaledVector(hs,l);let g=u*m-f*d;if(g<=0&&d-u>=0&&f-m>=0)return qc.subVectors(s,r),l=(d-u)/(d-u+(f-m)),t.copy(r).addScaledVector(qc,l);let p=1/(g+E+h);return o=E*p,l=h*p,t.copy(i).addScaledVector(us,o).addScaledVector(hs,l)}equals(e){return e.a.equals(this.a)&&e.b.equals(this.b)&&e.c.equals(this.c)}},xi=class{constructor(e=new R(1/0,1/0,1/0),t=new R(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromArray(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t+=3)this.expandByPoint(ri.fromArray(e,t));return this}setFromBufferAttribute(e){this.makeEmpty();for(let t=0,i=e.count;t<i;t++)this.expandByPoint(ri.fromBufferAttribute(e,t));return this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=ri.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}setFromObject(e,t=!1){return this.makeEmpty(),this.expandByObject(e,t)}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(e){return this.isEmpty()?e.set(0,0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}expandByObject(e,t=!1){e.updateWorldMatrix(!1,!1);let i=e.geometry;if(i!==void 0){let s=i.getAttribute("position");if(t===!0&&s!==void 0&&e.isInstancedMesh!==!0&&e.isBatchedMesh!==!0)for(let o=0,l=s.count;o<l;o++)e.isMesh===!0?e.getVertexPosition(o,ri):ri.fromBufferAttribute(s,o),ri.applyMatrix4(e.matrixWorld),this.expandByPoint(ri);else e.boundingBox!==void 0?(e.boundingBox===null&&e.computeBoundingBox(),za.copy(e.boundingBox)):(i.boundingBox===null&&i.computeBoundingBox(),za.copy(i.boundingBox)),za.applyMatrix4(e.matrixWorld),this.union(za)}let r=e.children;for(let s=0,o=r.length;s<o;s++)this.expandByObject(r[s],t);return this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y&&e.z>=this.min.z&&e.z<=this.max.z}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y&&this.min.z<=e.min.z&&e.max.z<=this.max.z}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y),(e.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y&&e.max.z>=this.min.z&&e.min.z<=this.max.z}intersectsSphere(e){return this.clampPoint(e.center,ri),ri.distanceToSquared(e.center)<=e.radius*e.radius}intersectsPlane(e){let t,i;return e.normal.x>0?(t=e.normal.x*this.min.x,i=e.normal.x*this.max.x):(t=e.normal.x*this.max.x,i=e.normal.x*this.min.x),e.normal.y>0?(t+=e.normal.y*this.min.y,i+=e.normal.y*this.max.y):(t+=e.normal.y*this.max.y,i+=e.normal.y*this.min.y),e.normal.z>0?(t+=e.normal.z*this.min.z,i+=e.normal.z*this.max.z):(t+=e.normal.z*this.max.z,i+=e.normal.z*this.min.z),t<=-e.constant&&i>=-e.constant}intersectsTriangle(e){if(this.isEmpty())return!1;this.getCenter(fo),Va.subVectors(this.max,fo),ds.subVectors(e.a,fo),fs.subVectors(e.b,fo),ps.subVectors(e.c,fo),ir.subVectors(fs,ds),rr.subVectors(ps,fs),Fr.subVectors(ds,ps);let t=[0,-ir.z,ir.y,0,-rr.z,rr.y,0,-Fr.z,Fr.y,ir.z,0,-ir.x,rr.z,0,-rr.x,Fr.z,0,-Fr.x,-ir.y,ir.x,0,-rr.y,rr.x,0,-Fr.y,Fr.x,0];return!Cl(t,ds,fs,ps,Va)||(t=[1,0,0,0,1,0,0,0,1],!Cl(t,ds,fs,ps,Va))?!1:(Ga.crossVectors(ir,rr),t=[Ga.x,Ga.y,Ga.z],Cl(t,ds,fs,ps,Va))}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,ri).distanceTo(e)}getBoundingSphere(e){return this.isEmpty()?e.makeEmpty():(this.getCenter(e.center),e.radius=this.getSize(ri).length()*.5),e}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}applyMatrix4(e){return this.isEmpty()?this:(Hi[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(e),Hi[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(e),Hi[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(e),Hi[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(e),Hi[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(e),Hi[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(e),Hi[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(e),Hi[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(e),this.setFromPoints(Hi),this)}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(e){return this.min.fromArray(e.min),this.max.fromArray(e.max),this}},Hi=[new R,new R,new R,new R,new R,new R,new R,new R],ri=new R,za=new xi,ds=new R,fs=new R,ps=new R,ir=new R,rr=new R,Fr=new R,fo=new R,Va=new R,Ga=new R,Dr=new R;function Cl(n,e,t,i,r){for(let s=0,o=n.length-3;s<=o;s+=3){Dr.fromArray(n,s);let l=r.x*Math.abs(Dr.x)+r.y*Math.abs(Dr.y)+r.z*Math.abs(Dr.z),a=e.dot(Dr),c=t.dot(Dr),u=i.dot(Dr);if(Math.max(-Math.max(a,c,u),Math.min(a,c,u))>l)return!1}return!0}var P0=new R,Wa=new De,Fh=0,ut=class extends gi{constructor(e,t,i=!1){if(super(),Array.isArray(e))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:Fh++}),this.name="",this.array=e,this.itemSize=t,this.count=e!==void 0?e.length/t:0,this.normalized=i,this.usage=Y3,this.updateRanges=[],this.gpuType=$n,this.version=0,this._normalizationScale=e!==void 0?x2(e):void 0}onUploadCallback(){}set needsUpdate(e){e===!0&&this.version++}setUsage(e){return this.usage=e,this}addUpdateRange(e,t){this.updateRanges.push({start:e,count:t})}clearUpdateRanges(){this.updateRanges.length=0}copy(e){return this.name=e.name,this.array=new e.array.constructor(e.array),this.itemSize=e.itemSize,this.count=e.count,this.normalized=e.normalized,this.usage=e.usage,this.gpuType=e.gpuType,this._normalizationScale=e._normalizationScale,this}copyAt(e,t,i){e*=this.itemSize,i*=t.itemSize;for(let r=0,s=this.itemSize;r<s;r++)this.array[e+r]=t.array[i+r];return this}copyArray(e){return this.array.set(e),this}applyMatrix3(e){if(this.itemSize===2)for(let t=0,i=this.count;t<i;t++)Wa.fromBufferAttribute(this,t),Wa.applyMatrix3(e),this.setXY(t,Wa.x,Wa.y);else if(this.itemSize===3)for(let t=0,i=this.count;t<i;t++)P0.fromBufferAttribute(this,t),P0.applyMatrix3(e),this.setXYZ(t,P0.x,P0.y,P0.z);return this}applyMatrix4(e){for(let t=0,i=this.count;t<i;t++)P0.fromBufferAttribute(this,t),P0.applyMatrix4(e),this.setXYZ(t,P0.x,P0.y,P0.z);return this}applyNormalMatrix(e){for(let t=0,i=this.count;t<i;t++)P0.fromBufferAttribute(this,t),P0.applyNormalMatrix(e),this.setXYZ(t,P0.x,P0.y,P0.z);return this}transformDirection(e){for(let t=0,i=this.count;t<i;t++)P0.fromBufferAttribute(this,t),P0.transformDirection(e),this.setXYZ(t,P0.x,P0.y,P0.z);return this}set(e,t=0){return this.array.set(e,t),this}getComponent(e,t){let i=this.array[e*this.itemSize+t];return this.normalized&&(i=this._denormalize(i)),i}setComponent(e,t,i){return this.normalized&&(i=this._normalize(i)),this.array[e*this.itemSize+t]=i,this}getX(e){let t=this.array[e*this.itemSize];return this.normalized&&(t=this._denormalize(t)),t}setX(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize]=t,this}getY(e){let t=this.array[e*this.itemSize+1];return this.normalized&&(t=this._denormalize(t)),t}setY(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+1]=t,this}getZ(e){let t=this.array[e*this.itemSize+2];return this.normalized&&(t=this._denormalize(t)),t}setZ(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+2]=t,this}getW(e){let t=this.array[e*this.itemSize+3];return this.normalized&&(t=this._denormalize(t)),t}setW(e,t){return this.normalized&&(t=this._normalize(t)),this.array[e*this.itemSize+3]=t,this}setXY(e,t,i){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i)),this.array[e+0]=t,this.array[e+1]=i,this}setXYZ(e,t,i,r){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),r=this._normalize(r)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=r,this}setXYZW(e,t,i,r,s){return e*=this.itemSize,this.normalized&&(t=this._normalize(t),i=this._normalize(i),r=this._normalize(r),s=this._normalize(s)),this.array[e+0]=t,this.array[e+1]=i,this.array[e+2]=r,this.array[e+3]=s,this}onUpload(e){return this.onUploadCallback=e,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let e={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return e.name=this.name,e.usage=this.usage,e.gpuType=this.gpuType,e}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(e){let t=this._normalizationScale;return t!==void 0?Math.max(e/t,-1):eu(e,this.array)}_normalize(e){let t=this._normalizationScale;return t!==void 0?Math.round(e*t):tu(e,this.array)}};var Lo=class extends ut{constructor(e,t,i){super(new Uint16Array(e),t,i)}};var Io=class extends ut{constructor(e,t,i){super(new Uint32Array(e),t,i)}};var st=class extends ut{constructor(e,t,i){super(new Float32Array(e),t,i)}},Dh=new xi,po=new R,Pl=new R,Zn=class{constructor(e=new R,t=-1){this.isSphere=!0,this.center=e,this.radius=t}set(e,t){return this.center.copy(e),this.radius=t,this}setFromPoints(e,t){let i=this.center;t!==void 0?i.copy(t):Dh.setFromPoints(e).getCenter(i);let r=0;for(let s=0,o=e.length;s<o;s++)r=Math.max(r,i.distanceToSquared(e[s]));return this.radius=Math.sqrt(r),this}copy(e){return this.center.copy(e.center),this.radius=e.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(e){return e.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(e){return e.distanceTo(this.center)-this.radius}intersectsSphere(e){let t=this.radius+e.radius;return e.center.distanceToSquared(this.center)<=t*t}intersectsBox(e){return e.intersectsSphere(this)}intersectsPlane(e){return Math.abs(e.distanceToPoint(this.center))<=this.radius}clampPoint(e,t){let i=this.center.distanceToSquared(e);return t.copy(e),i>this.radius*this.radius&&(t.sub(this.center).normalize(),t.multiplyScalar(this.radius).add(this.center)),t}getBoundingBox(e){return this.isEmpty()?(e.makeEmpty(),e):(e.set(this.center,this.center),e.expandByScalar(this.radius),e)}applyMatrix4(e){return this.center.applyMatrix4(e),this.radius=this.radius*e.getMaxScaleOnAxis(),this}translate(e){return this.center.add(e),this}expandByPoint(e){if(this.isEmpty())return this.center.copy(e),this.radius=0,this;po.subVectors(e,this.center);let t=po.lengthSq();if(t>this.radius*this.radius){let i=Math.sqrt(t),r=(i-this.radius)*.5;this.center.addScaledVector(po,r/i),this.radius+=r}return this}union(e){return e.isEmpty()?this:this.isEmpty()?(this.copy(e),this):(this.center.equals(e.center)===!0?this.radius=Math.max(this.radius,e.radius):(Pl.subVectors(e.center,this.center).setLength(e.radius),this.expandByPoint(po.copy(e.center).add(Pl)),this.expandByPoint(po.copy(e.center).sub(Pl))),this)}equals(e){return e.center.equals(this.center)&&e.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(e){return this.radius=e.radius,this.center.fromArray(e.center),this}},Nh=0,Xn=new Mt,Ll=new Qn,ms=new R,Pn=new xi,mo=new xi,V0=new R,ct=class n extends gi{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:Nh++}),this.uuid=Yr(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(e){return Array.isArray(e)?this.index=new(ah(e)?Io:Lo)(e,1):this.index=e,this}setIndirect(e,t=0){return this.indirect=e,this.indirectOffset=t,this}getIndirect(){return this.indirect}getAttribute(e){return this.attributes[e]}setAttribute(e,t){return this.attributes[e]=t,this}deleteAttribute(e){return delete this.attributes[e],this}hasAttribute(e){return this.attributes[e]!==void 0}addGroup(e,t,i=0){this.groups.push({start:e,count:t,materialIndex:i})}clearGroups(){this.groups=[]}setDrawRange(e,t){this.drawRange.start=e,this.drawRange.count=t}applyMatrix4(e){let t=this.attributes.position;t!==void 0&&(t.applyMatrix4(e),t.needsUpdate=!0);let i=this.attributes.normal;if(i!==void 0){let s=new yt().getNormalMatrix(e);i.applyNormalMatrix(s),i.needsUpdate=!0}let r=this.attributes.tangent;return r!==void 0&&(r.transformDirection(e),r.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(e){return Xn.makeRotationFromQuaternion(e),this.applyMatrix4(Xn),this}rotateX(e){return Xn.makeRotationX(e),this.applyMatrix4(Xn),this}rotateY(e){return Xn.makeRotationY(e),this.applyMatrix4(Xn),this}rotateZ(e){return Xn.makeRotationZ(e),this.applyMatrix4(Xn),this}translate(e,t,i){return Xn.makeTranslation(e,t,i),this.applyMatrix4(Xn),this}scale(e,t,i){return Xn.makeScale(e,t,i),this.applyMatrix4(Xn),this}lookAt(e){return Ll.lookAt(e),Ll.updateMatrix(),this.applyMatrix4(Ll.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(ms).negate(),this.translate(ms.x,ms.y,ms.z),this}setFromPoints(e){let t=this.getAttribute("position");if(t===void 0){let i=[];for(let r=0,s=e.length;r<s;r++){let o=e[r];i.push(o.x,o.y,o.z||0)}this.setAttribute("position",new st(i,3))}else{let i=Math.min(e.length,t.count);for(let r=0;r<i;r++){let s=e[r];t.setXYZ(r,s.x,s.y,s.z||0)}e.length>t.count&&wt("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),t.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new xi);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){At("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new R(-1/0,-1/0,-1/0),new R(1/0,1/0,1/0));return}if(e!==void 0){if(this.boundingBox.setFromBufferAttribute(e),t)for(let i=0,r=t.length;i<r;i++){let s=t[i];Pn.setFromBufferAttribute(s),this.morphTargetsRelative?(V0.addVectors(this.boundingBox.min,Pn.min),this.boundingBox.expandByPoint(V0),V0.addVectors(this.boundingBox.max,Pn.max),this.boundingBox.expandByPoint(V0)):(this.boundingBox.expandByPoint(Pn.min),this.boundingBox.expandByPoint(Pn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&At('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Zn);let e=this.attributes.position,t=this.morphAttributes.position;if(e&&e.isGLBufferAttribute){At("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new R,1/0);return}if(e){let i=this.boundingSphere.center;if(Pn.setFromBufferAttribute(e),t)for(let s=0,o=t.length;s<o;s++){let l=t[s];mo.setFromBufferAttribute(l),this.morphTargetsRelative?(V0.addVectors(Pn.min,mo.min),Pn.expandByPoint(V0),V0.addVectors(Pn.max,mo.max),Pn.expandByPoint(V0)):(Pn.expandByPoint(mo.min),Pn.expandByPoint(mo.max))}Pn.getCenter(i);let r=0;for(let s=0,o=e.count;s<o;s++)V0.fromBufferAttribute(e,s),r=Math.max(r,i.distanceToSquared(V0));if(t)for(let s=0,o=t.length;s<o;s++){let l=t[s],a=this.morphTargetsRelative;for(let c=0,u=l.count;c<u;c++)V0.fromBufferAttribute(l,c),a&&(ms.fromBufferAttribute(e,c),V0.add(ms)),r=Math.max(r,i.distanceToSquared(V0))}this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&At('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let e=this.index,t=this.attributes;if(e===null||t.position===void 0||t.normal===void 0||t.uv===void 0){At("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let i=t.position,r=t.normal,s=t.uv,o=this.getAttribute("tangent");(o===void 0||o.count!==i.count)&&(o=new ut(new Float32Array(4*i.count),4),this.setAttribute("tangent",o));let l=[],a=[],c=new Uint8Array(i.count);for(let _=0;_<i.count;_++)l[_]=new R,a[_]=new R;let u=new R,d=new R,h=new R,f=new De,m=new De,E=new De,g=new R,p=new R;function x(_,T,A){c[_]=c[T]=c[A]=1,u.fromBufferAttribute(i,_),d.fromBufferAttribute(i,T),h.fromBufferAttribute(i,A),f.fromBufferAttribute(s,_),m.fromBufferAttribute(s,T),E.fromBufferAttribute(s,A),d.sub(u),h.sub(u),m.sub(f),E.sub(f);let C=1/(m.x*E.y-E.x*m.y);isFinite(C)&&(g.copy(d).multiplyScalar(E.y).addScaledVector(h,-m.y).multiplyScalar(C),p.copy(h).multiplyScalar(m.x).addScaledVector(d,-E.x).multiplyScalar(C),l[_].add(g),l[T].add(g),l[A].add(g),a[_].add(p),a[T].add(p),a[A].add(p))}let M=this.groups;M.length===0&&(M=[{start:0,count:e.count}]);for(let _=0,T=M.length;_<T;++_){let A=M[_],C=A.start,se=A.count;for(let I=C,H=C+se;I<H;I+=3)x(e.getX(I+0),e.getX(I+1),e.getX(I+2))}let y=new R,w=new R,b=new R,v=new R;function Q(_){b.fromBufferAttribute(r,_),v.copy(b);let T=l[_];y.copy(T),y.sub(b.multiplyScalar(b.dot(T))).normalize(),w.crossVectors(v,T);let C=w.dot(a[_])<0?-1:1;o.setXYZW(_,y.x,y.y,y.z,C)}for(let _=0,T=i.count;_<T;++_)c[_]&&Q(_);this._transformed=!0}computeVertexNormals(){let e=this.index,t=this.getAttribute("position");if(t!==void 0){let i=this.getAttribute("normal");if(i===void 0||i.count!==t.count)i=new ut(new Float32Array(t.count*3),3),this.setAttribute("normal",i);else for(let h=0,f=i.count;h<f;h++)i.setXYZ(h,0,0,0);let r=new R,s=new R,o=new R,l=new R,a=new R,c=new R,u=new R,d=new R;if(e)for(let h=0,f=e.count;h<f;h+=3){let m=e.getX(h+0),E=e.getX(h+1),g=e.getX(h+2);r.fromBufferAttribute(t,m),s.fromBufferAttribute(t,E),o.fromBufferAttribute(t,g),u.subVectors(o,s),d.subVectors(r,s),u.cross(d),l.fromBufferAttribute(i,m),a.fromBufferAttribute(i,E),c.fromBufferAttribute(i,g),l.add(u),a.add(u),c.add(u),i.setXYZ(m,l.x,l.y,l.z),i.setXYZ(E,a.x,a.y,a.z),i.setXYZ(g,c.x,c.y,c.z)}else for(let h=0,f=t.count;h<f;h+=3)r.fromBufferAttribute(t,h+0),s.fromBufferAttribute(t,h+1),o.fromBufferAttribute(t,h+2),u.subVectors(o,s),d.subVectors(r,s),u.cross(d),i.setXYZ(h+0,u.x,u.y,u.z),i.setXYZ(h+1,u.x,u.y,u.z),i.setXYZ(h+2,u.x,u.y,u.z);this.normalizeNormals(),i.needsUpdate=!0}}normalizeNormals(){let e=this.attributes.normal;for(let t=0,i=e.count;t<i;t++)V0.fromBufferAttribute(e,t),V0.normalize(),e.setXYZ(t,V0.x,V0.y,V0.z)}toNonIndexed(){function e(l,a){let c=l.array,u=l.itemSize,d=l.normalized,h=new c.constructor(a.length*u),f=0,m=0;for(let E=0,g=a.length;E<g;E++){l.isInterleavedBufferAttribute?f=a[E]*l.data.stride+l.offset:f=a[E]*u;for(let p=0;p<u;p++)h[m++]=c[f++]}return new ut(h,u,d)}if(this.index===null)return wt("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let t=new n,i=this.index.array,r=this.attributes;for(let l in r){let a=r[l],c=e(a,i);t.setAttribute(l,c)}let s=this.morphAttributes;for(let l in s){let a=[],c=s[l];for(let u=0,d=c.length;u<d;u++){let h=c[u],f=e(h,i);a.push(f)}t.morphAttributes[l]=a}t.morphTargetsRelative=this.morphTargetsRelative;let o=this.groups;for(let l=0,a=o.length;l<a;l++){let c=o[l];t.addGroup(c.start,c.count,c.materialIndex)}return t}toJSON(){let e={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(e.uuid=this.uuid,e.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,e.name=this.name,Object.keys(this.userData).length>0&&(e.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let a=this.parameters;for(let c in a)a[c]!==void 0&&(e[c]=a[c]);return e}e.data={attributes:{}};let t=this.index;t!==null&&(e.data.index={type:t.array.constructor.name,array:Array.prototype.slice.call(t.array)});let i=this.attributes;for(let a in i){let c=i[a];e.data.attributes[a]=c.toJSON(e.data)}let r={},s=!1;for(let a in this.morphAttributes){let c=this.morphAttributes[a],u=[];for(let d=0,h=c.length;d<h;d++){let f=c[d];u.push(f.toJSON(e.data))}u.length>0&&(r[a]=u,s=!0)}s&&(e.data.morphAttributes=r,e.data.morphTargetsRelative=this.morphTargetsRelative);let o=this.groups;o.length>0&&(e.data.groups=JSON.parse(JSON.stringify(o)));let l=this.boundingSphere;return l!==null&&(e.data.boundingSphere=l.toJSON()),e}clone(){return new this.constructor().copy(this)}copy(e){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let t={};this.name=e.name;let i=e.index;i!==null&&this.setIndex(i.clone());let r=e.attributes;for(let c in r){let u=r[c];this.setAttribute(c,u.clone(t))}let s=e.morphAttributes;for(let c in s){let u=[],d=s[c];for(let h=0,f=d.length;h<f;h++)u.push(d[h].clone(t));this.morphAttributes[c]=u}this.morphTargetsRelative=e.morphTargetsRelative;let o=e.groups;for(let c=0,u=o.length;c<u;c++){let d=o[c];this.addGroup(d.start,d.count,d.materialIndex)}let l=e.boundingBox;l!==null&&(this.boundingBox=l.clone());let a=e.boundingSphere;return a!==null&&(this.boundingSphere=a.clone()),this.drawRange.start=e.drawRange.start,this.drawRange.count=e.drawRange.count,this.userData=e.userData,this._transformed=e._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}};var Il=new R,Hh=new R,Uh=new yt,Ln=class{constructor(e=new R(1,0,0),t=0){this.isPlane=!0,this.normal=e,this.constant=t}set(e,t){return this.normal.copy(e),this.constant=t,this}setComponents(e,t,i,r){return this.normal.set(e,t,i),this.constant=r,this}setFromNormalAndCoplanarPoint(e,t){return this.normal.copy(e),this.constant=-t.dot(this.normal),this}setFromCoplanarPoints(e,t,i){let r=Il.subVectors(i,t).cross(Hh.subVectors(e,t)).normalize();return this.setFromNormalAndCoplanarPoint(r,e),this}copy(e){return this.normal.copy(e.normal),this.constant=e.constant,this}normalize(){let e=1/this.normal.length();return this.normal.multiplyScalar(e),this.constant*=e,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(e){return this.normal.dot(e)+this.constant}distanceToSphere(e){return this.distanceToPoint(e.center)-e.radius}projectPoint(e,t){return t.copy(e).addScaledVector(this.normal,-this.distanceToPoint(e))}intersectLine(e,t,i=!0){let r=e.delta(Il),s=this.normal.dot(r);if(s===0)return this.distanceToPoint(e.start)===0?t.copy(e.start):null;let o=-(e.start.dot(this.normal)+this.constant)/s;return i===!0&&(o<0||o>1)?null:t.copy(e.start).addScaledVector(r,o)}intersectsLine(e){let t=this.distanceToPoint(e.start),i=this.distanceToPoint(e.end);return t<0&&i>0||i<0&&t>0}intersectsBox(e){return e.intersectsPlane(this)}intersectsSphere(e){return e.intersectsPlane(this)}coplanarPoint(e){return e.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(e,t){let i=t||Uh.getNormalMatrix(e),r=this.coplanarPoint(Il).applyMatrix4(e),s=this.normal.applyMatrix3(i).normalize();return this.constant=-r.dot(s),this}translate(e){return this.constant-=e.dot(this.normal),this}equals(e){return e.normal.equals(this.normal)&&e.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(e){return this.normal.fromArray(e.normal),this.constant=e.constant,this}},Bh=0,zi=class extends gi{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:Bh++}),this.uuid=Yr(),this.name="",this.type="Material",this.blending=Ns,this.side=Mn,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=t2,this.blendDst=Ei,this.blendEquation=Wr,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new Ve(0,0,0),this.blendAlpha=0,this.depthFunc=Es,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=V3,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=f1,this.stencilZFail=f1,this.stencilZPass=f1,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(e){this._alphaTest>0!=e>0&&this.version++,this._alphaTest=e}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(e){if(e!==void 0)for(let t in e){let i=e[t];if(i===void 0){wt(`Material: parameter '${t}' has value of undefined.`);continue}let r=this[t];if(r===void 0){wt(`Material: '${t}' is not a property of THREE.${this.type}.`);continue}r&&r.isColor?r.set(i):r&&r.isVector2&&i&&i.isVector2||r&&r.isEuler&&i&&i.isEuler||r&&r.isVector3&&i&&i.isVector3?r.copy(i):this[t]=i}}toJSON(e){let t=e===void 0||typeof e=="string";t&&(e={textures:{},images:{}});let i={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};i.uuid=this.uuid,i.type=this.type,i.blending=this.blending,i.side=this.side,i.shadowSide=this.shadowSide,i.vertexColors=this.vertexColors,i.opacity=this.opacity,i.transparent=this.transparent,i.blendSrc=this.blendSrc,i.blendDst=this.blendDst,i.blendEquation=this.blendEquation,i.blendSrcAlpha=this.blendSrcAlpha,i.blendDstAlpha=this.blendDstAlpha,i.blendEquationAlpha=this.blendEquationAlpha,i.blendColor=this.blendColor.getHex(),i.blendAlpha=this.blendAlpha,i.depthFunc=this.depthFunc,i.depthTest=this.depthTest,i.depthWrite=this.depthWrite,i.colorWrite=this.colorWrite,i.clipIntersection=this.clipIntersection,i.clipShadows=this.clipShadows,i.stencilWriteMask=this.stencilWriteMask,i.stencilFunc=this.stencilFunc,i.stencilRef=this.stencilRef,i.stencilFuncMask=this.stencilFuncMask,i.stencilFail=this.stencilFail,i.stencilZFail=this.stencilZFail,i.stencilZPass=this.stencilZPass,i.stencilWrite=this.stencilWrite,i.polygonOffset=this.polygonOffset,i.polygonOffsetFactor=this.polygonOffsetFactor,i.polygonOffsetUnits=this.polygonOffsetUnits,i.dithering=this.dithering,i.alphaTest=this.alphaTest,i.alphaHash=this.alphaHash,i.alphaToCoverage=this.alphaToCoverage,i.premultipliedAlpha=this.premultipliedAlpha,i.forceSinglePass=this.forceSinglePass,i.allowOverride=this.allowOverride,i.visible=this.visible,i.toneMapped=this.toneMapped,i.name=this.name,this.color&&this.color.isColor&&(i.color=this.color.getHex()),this.roughness!==void 0&&(i.roughness=this.roughness),this.metalness!==void 0&&(i.metalness=this.metalness),this.sheen!==void 0&&(i.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(i.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(i.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(i.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(i.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(i.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(i.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(i.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(i.shininess=this.shininess),this.clearcoat!==void 0&&(i.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(i.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(i.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(i.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(e).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(i.clearcoatMap=this.clearcoatMap.toJSON(e).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(i.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(e).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(i.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(e).uuid,i.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(i.sheenColorMap=this.sheenColorMap.toJSON(e).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(i.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(e).uuid),this.dispersion!==void 0&&(i.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(i.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(i.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(i.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(i.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(i.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(i.iridescenceMap=this.iridescenceMap.toJSON(e).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(i.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(e).uuid),this.anisotropy!==void 0&&(i.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(i.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(i.anisotropyMap=this.anisotropyMap.toJSON(e).uuid),this.map&&this.map.isTexture&&(i.map=this.map.toJSON(e).uuid),this.matcap&&this.matcap.isTexture&&(i.matcap=this.matcap.toJSON(e).uuid),this.alphaMap&&this.alphaMap.isTexture&&(i.alphaMap=this.alphaMap.toJSON(e).uuid),this.lightMap&&this.lightMap.isTexture&&(i.lightMap=this.lightMap.toJSON(e).uuid,i.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(i.aoMap=this.aoMap.toJSON(e).uuid,i.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(i.bumpMap=this.bumpMap.toJSON(e).uuid,i.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(i.normalMap=this.normalMap.toJSON(e).uuid,i.normalMapType=this.normalMapType,i.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(i.displacementMap=this.displacementMap.toJSON(e).uuid,i.displacementScale=this.displacementScale,i.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(i.roughnessMap=this.roughnessMap.toJSON(e).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(i.metalnessMap=this.metalnessMap.toJSON(e).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(i.emissiveMap=this.emissiveMap.toJSON(e).uuid),this.specularMap&&this.specularMap.isTexture&&(i.specularMap=this.specularMap.toJSON(e).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(i.specularIntensityMap=this.specularIntensityMap.toJSON(e).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(i.specularColorMap=this.specularColorMap.toJSON(e).uuid),this.envMap&&this.envMap.isTexture&&(i.envMap=this.envMap.toJSON(e).uuid,this.combine!==void 0&&(i.combine=this.combine)),this.envMapRotation!==void 0&&(i.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(i.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(i.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(i.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(i.gradientMap=this.gradientMap.toJSON(e).uuid),this.transmission!==void 0&&(i.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(i.transmissionMap=this.transmissionMap.toJSON(e).uuid),this.thickness!==void 0&&(i.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(i.thicknessMap=this.thicknessMap.toJSON(e).uuid),this.attenuationDistance!==void 0&&(i.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(i.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(i.size=this.size),this.sizeAttenuation!==void 0&&(i.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(i.clippingPlanes=this.clippingPlanes.map(s=>s.toJSON())),this.rotation!==void 0&&(i.rotation=this.rotation),this.depthPacking!==void 0&&(i.depthPacking=this.depthPacking),this.linewidth!==void 0&&(i.linewidth=this.linewidth),this.linecap!==void 0&&(i.linecap=this.linecap),this.linejoin!==void 0&&(i.linejoin=this.linejoin),this.dashSize!==void 0&&(i.dashSize=this.dashSize),this.gapSize!==void 0&&(i.gapSize=this.gapSize),this.scale!==void 0&&(i.scale=this.scale),this.wireframe!==void 0&&(i.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(i.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(i.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(i.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(i.flatShading=this.flatShading),this.fog!==void 0&&(i.fog=this.fog),Object.keys(this.userData).length>0&&(i.userData=this.userData);function r(s){let o=[];for(let l in s){let a=s[l];delete a.metadata,o.push(a)}return o}if(t){let s=r(e.textures),o=r(e.images);s.length>0&&(i.textures=s),o.length>0&&(i.images=o)}return i}fromJSON(e,t){if(e.uuid!==void 0&&(this.uuid=e.uuid),e.name!==void 0&&(this.name=e.name),e.color!==void 0&&this.color!==void 0&&this.color.setHex(e.color),e.roughness!==void 0&&(this.roughness=e.roughness),e.metalness!==void 0&&(this.metalness=e.metalness),e.sheen!==void 0&&(this.sheen=e.sheen),e.sheenColor!==void 0&&(this.sheenColor=new Ve().setHex(e.sheenColor)),e.sheenRoughness!==void 0&&(this.sheenRoughness=e.sheenRoughness),e.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(e.emissive),e.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(e.specular),e.specularIntensity!==void 0&&(this.specularIntensity=e.specularIntensity),e.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(e.specularColor),e.shininess!==void 0&&(this.shininess=e.shininess),e.clearcoat!==void 0&&(this.clearcoat=e.clearcoat),e.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=e.clearcoatRoughness),e.diffuseRoughness!==void 0&&(this.diffuseRoughness=e.diffuseRoughness),e.dispersion!==void 0&&(this.dispersion=e.dispersion),e.retroreflectivity!==void 0&&(this.retroreflectivity=e.retroreflectivity),e.iridescence!==void 0&&(this.iridescence=e.iridescence),e.iridescenceIOR!==void 0&&(this.iridescenceIOR=e.iridescenceIOR),e.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessMinimum),e.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=e.iridescenceThicknessMaximum),e.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=e.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=e.iridescenceThicknessRange[1]),e.transmission!==void 0&&(this.transmission=e.transmission),e.thickness!==void 0&&(this.thickness=e.thickness),e.attenuationDistance!==void 0&&(this.attenuationDistance=e.attenuationDistance),e.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(e.attenuationColor),e.anisotropy!==void 0&&(this.anisotropy=e.anisotropy),e.anisotropyRotation!==void 0&&(this.anisotropyRotation=e.anisotropyRotation),e.fog!==void 0&&(this.fog=e.fog),e.flatShading!==void 0&&(this.flatShading=e.flatShading),e.blending!==void 0&&(this.blending=e.blending),e.combine!==void 0&&(this.combine=e.combine),e.side!==void 0&&(this.side=e.side),e.shadowSide!==void 0&&(this.shadowSide=e.shadowSide),e.opacity!==void 0&&(this.opacity=e.opacity),e.transparent!==void 0&&(this.transparent=e.transparent),e.alphaTest!==void 0&&(this.alphaTest=e.alphaTest),e.alphaHash!==void 0&&(this.alphaHash=e.alphaHash),e.depthFunc!==void 0&&(this.depthFunc=e.depthFunc),e.depthTest!==void 0&&(this.depthTest=e.depthTest),e.depthWrite!==void 0&&(this.depthWrite=e.depthWrite),e.colorWrite!==void 0&&(this.colorWrite=e.colorWrite),e.clippingPlanes!==void 0&&(this.clippingPlanes=e.clippingPlanes.map(i=>new Ln().fromJSON(i))),e.clipIntersection!==void 0&&(this.clipIntersection=e.clipIntersection),e.clipShadows!==void 0&&(this.clipShadows=e.clipShadows),e.depthPacking!==void 0&&(this.depthPacking=e.depthPacking),e.blendSrc!==void 0&&(this.blendSrc=e.blendSrc),e.blendDst!==void 0&&(this.blendDst=e.blendDst),e.blendEquation!==void 0&&(this.blendEquation=e.blendEquation),e.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=e.blendSrcAlpha),e.blendDstAlpha!==void 0&&(this.blendDstAlpha=e.blendDstAlpha),e.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=e.blendEquationAlpha),e.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(e.blendColor),e.blendAlpha!==void 0&&(this.blendAlpha=e.blendAlpha),e.stencilWriteMask!==void 0&&(this.stencilWriteMask=e.stencilWriteMask),e.stencilFunc!==void 0&&(this.stencilFunc=e.stencilFunc),e.stencilRef!==void 0&&(this.stencilRef=e.stencilRef),e.stencilFuncMask!==void 0&&(this.stencilFuncMask=e.stencilFuncMask),e.stencilFail!==void 0&&(this.stencilFail=e.stencilFail),e.stencilZFail!==void 0&&(this.stencilZFail=e.stencilZFail),e.stencilZPass!==void 0&&(this.stencilZPass=e.stencilZPass),e.stencilWrite!==void 0&&(this.stencilWrite=e.stencilWrite),e.wireframe!==void 0&&(this.wireframe=e.wireframe),e.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=e.wireframeLinewidth),e.wireframeLinecap!==void 0&&(this.wireframeLinecap=e.wireframeLinecap),e.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=e.wireframeLinejoin),e.rotation!==void 0&&(this.rotation=e.rotation),e.linewidth!==void 0&&(this.linewidth=e.linewidth),e.linecap!==void 0&&(this.linecap=e.linecap),e.linejoin!==void 0&&(this.linejoin=e.linejoin),e.dashSize!==void 0&&(this.dashSize=e.dashSize),e.gapSize!==void 0&&(this.gapSize=e.gapSize),e.scale!==void 0&&(this.scale=e.scale),e.polygonOffset!==void 0&&(this.polygonOffset=e.polygonOffset),e.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=e.polygonOffsetFactor),e.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=e.polygonOffsetUnits),e.dithering!==void 0&&(this.dithering=e.dithering),e.alphaToCoverage!==void 0&&(this.alphaToCoverage=e.alphaToCoverage),e.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=e.premultipliedAlpha),e.forceSinglePass!==void 0&&(this.forceSinglePass=e.forceSinglePass),e.allowOverride!==void 0&&(this.allowOverride=e.allowOverride),e.visible!==void 0&&(this.visible=e.visible),e.toneMapped!==void 0&&(this.toneMapped=e.toneMapped),e.userData!==void 0&&(this.userData=e.userData),e.vertexColors!==void 0&&(typeof e.vertexColors=="number"?this.vertexColors=e.vertexColors>0:this.vertexColors=e.vertexColors),e.size!==void 0&&(this.size=e.size),e.sizeAttenuation!==void 0&&(this.sizeAttenuation=e.sizeAttenuation),e.map!==void 0&&(this.map=t[e.map]||null),e.matcap!==void 0&&(this.matcap=t[e.matcap]||null),e.alphaMap!==void 0&&(this.alphaMap=t[e.alphaMap]||null),e.bumpMap!==void 0&&(this.bumpMap=t[e.bumpMap]||null),e.bumpScale!==void 0&&(this.bumpScale=e.bumpScale),e.normalMap!==void 0&&(this.normalMap=t[e.normalMap]||null),e.normalMapType!==void 0&&(this.normalMapType=e.normalMapType),e.normalScale!==void 0){let i=e.normalScale;Array.isArray(i)===!1&&(i=[i,i]),this.normalScale=new De().fromArray(i)}return e.displacementMap!==void 0&&(this.displacementMap=t[e.displacementMap]||null),e.displacementScale!==void 0&&(this.displacementScale=e.displacementScale),e.displacementBias!==void 0&&(this.displacementBias=e.displacementBias),e.roughnessMap!==void 0&&(this.roughnessMap=t[e.roughnessMap]||null),e.metalnessMap!==void 0&&(this.metalnessMap=t[e.metalnessMap]||null),e.emissiveMap!==void 0&&(this.emissiveMap=t[e.emissiveMap]||null),e.emissiveIntensity!==void 0&&(this.emissiveIntensity=e.emissiveIntensity),e.specularMap!==void 0&&(this.specularMap=t[e.specularMap]||null),e.specularIntensityMap!==void 0&&(this.specularIntensityMap=t[e.specularIntensityMap]||null),e.specularColorMap!==void 0&&(this.specularColorMap=t[e.specularColorMap]||null),e.envMap!==void 0&&(this.envMap=t[e.envMap]||null),e.envMapRotation!==void 0&&this.envMapRotation.fromArray(e.envMapRotation),e.envMapIntensity!==void 0&&(this.envMapIntensity=e.envMapIntensity),e.reflectivity!==void 0&&(this.reflectivity=e.reflectivity),e.refractionRatio!==void 0&&(this.refractionRatio=e.refractionRatio),e.lightMap!==void 0&&(this.lightMap=t[e.lightMap]||null),e.lightMapIntensity!==void 0&&(this.lightMapIntensity=e.lightMapIntensity),e.aoMap!==void 0&&(this.aoMap=t[e.aoMap]||null),e.aoMapIntensity!==void 0&&(this.aoMapIntensity=e.aoMapIntensity),e.gradientMap!==void 0&&(this.gradientMap=t[e.gradientMap]||null),e.clearcoatMap!==void 0&&(this.clearcoatMap=t[e.clearcoatMap]||null),e.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=t[e.clearcoatRoughnessMap]||null),e.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=t[e.clearcoatNormalMap]||null),e.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new De().fromArray(e.clearcoatNormalScale)),e.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=t[e.diffuseRoughnessMap]||null),e.iridescenceMap!==void 0&&(this.iridescenceMap=t[e.iridescenceMap]||null),e.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=t[e.iridescenceThicknessMap]||null),e.transmissionMap!==void 0&&(this.transmissionMap=t[e.transmissionMap]||null),e.thicknessMap!==void 0&&(this.thicknessMap=t[e.thicknessMap]||null),e.anisotropyMap!==void 0&&(this.anisotropyMap=t[e.anisotropyMap]||null),e.sheenColorMap!==void 0&&(this.sheenColorMap=t[e.sheenColorMap]||null),e.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=t[e.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(e){this.name=e.name,this.blending=e.blending,this.side=e.side,this.vertexColors=e.vertexColors,this.opacity=e.opacity,this.transparent=e.transparent,this.blendSrc=e.blendSrc,this.blendDst=e.blendDst,this.blendEquation=e.blendEquation,this.blendSrcAlpha=e.blendSrcAlpha,this.blendDstAlpha=e.blendDstAlpha,this.blendEquationAlpha=e.blendEquationAlpha,this.blendColor.copy(e.blendColor),this.blendAlpha=e.blendAlpha,this.depthFunc=e.depthFunc,this.depthTest=e.depthTest,this.depthWrite=e.depthWrite,this.stencilWriteMask=e.stencilWriteMask,this.stencilFunc=e.stencilFunc,this.stencilRef=e.stencilRef,this.stencilFuncMask=e.stencilFuncMask,this.stencilFail=e.stencilFail,this.stencilZFail=e.stencilZFail,this.stencilZPass=e.stencilZPass,this.stencilWrite=e.stencilWrite;let t=e.clippingPlanes,i=null;if(t!==null){let r=t.length;i=new Array(r);for(let s=0;s!==r;++s)i[s]=t[s].clone()}return this.clippingPlanes=i,this.clipIntersection=e.clipIntersection,this.clipShadows=e.clipShadows,this.shadowSide=e.shadowSide,this.colorWrite=e.colorWrite,this.precision=e.precision,this.polygonOffset=e.polygonOffset,this.polygonOffsetFactor=e.polygonOffsetFactor,this.polygonOffsetUnits=e.polygonOffsetUnits,this.dithering=e.dithering,this.alphaTest=e.alphaTest,this.alphaHash=e.alphaHash,this.alphaToCoverage=e.alphaToCoverage,this.premultipliedAlpha=e.premultipliedAlpha,this.forceSinglePass=e.forceSinglePass,this.allowOverride=e.allowOverride,this.visible=e.visible,this.toneMapped=e.toneMapped,this.userData=JSON.parse(JSON.stringify(e.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(e){e===!0&&this.version++}};var Ui=new R,Fl=new R,Xa=new R,qa=new R,Ts=class{constructor(e=new R,t=new R(0,0,-1)){this.origin=e,this.direction=t}set(e,t){return this.origin.copy(e),this.direction.copy(t),this}copy(e){return this.origin.copy(e.origin),this.direction.copy(e.direction),this}at(e,t){return t.copy(this.origin).addScaledVector(this.direction,e)}lookAt(e){return this.direction.copy(e).sub(this.origin).normalize(),this}recast(e){return this.origin.copy(this.at(e,Ui)),this}closestPointToPoint(e,t){t.subVectors(e,this.origin);let i=t.dot(this.direction);return i<0?t.copy(this.origin):t.copy(this.origin).addScaledVector(this.direction,i)}distanceToPoint(e){return Math.sqrt(this.distanceSqToPoint(e))}distanceSqToPoint(e){let t=Ui.subVectors(e,this.origin).dot(this.direction);return t<0?this.origin.distanceToSquared(e):(Ui.copy(this.origin).addScaledVector(this.direction,t),Ui.distanceToSquared(e))}distanceSqToSegment(e,t,i,r){Fl.copy(e).add(t).multiplyScalar(.5),Xa.copy(t).sub(e).normalize(),qa.copy(this.origin).sub(Fl);let s=e.distanceTo(t)*.5,o=-this.direction.dot(Xa),l=qa.dot(this.direction),a=-qa.dot(Xa),c=qa.lengthSq(),u=Math.abs(1-o*o),d,h,f,m;if(u>0)if(d=o*a-l,h=o*l-a,m=s*u,d>=0)if(h>=-m)if(h<=m){let E=1/u;d*=E,h*=E,f=d*(d+o*h+2*l)+h*(o*d+h+2*a)+c}else h=s,d=Math.max(0,-(o*h+l)),f=-d*d+h*(h+2*a)+c;else h=-s,d=Math.max(0,-(o*h+l)),f=-d*d+h*(h+2*a)+c;else h<=-m?(d=Math.max(0,-(-o*s+l)),h=d>0?-s:Math.min(Math.max(-s,-a),s),f=-d*d+h*(h+2*a)+c):h<=m?(d=0,h=Math.min(Math.max(-s,-a),s),f=h*(h+2*a)+c):(d=Math.max(0,-(o*s+l)),h=d>0?s:Math.min(Math.max(-s,-a),s),f=-d*d+h*(h+2*a)+c);else h=o>0?-s:s,d=Math.max(0,-(o*h+l)),f=-d*d+h*(h+2*a)+c;return i&&i.copy(this.origin).addScaledVector(this.direction,d),r&&r.copy(Fl).addScaledVector(Xa,h),f}intersectSphere(e,t){if(e.radius<0)return null;Ui.subVectors(e.center,this.origin);let i=Ui.dot(this.direction),r=Ui.dot(Ui)-i*i,s=e.radius*e.radius;if(r>s)return null;let o=Math.sqrt(s-r),l=i-o,a=i+o;return a<0?null:l<0?this.at(a,t):this.at(l,t)}intersectsSphere(e){return e.radius<0?!1:this.distanceSqToPoint(e.center)<=e.radius*e.radius}distanceToPlane(e){let t=e.normal.dot(this.direction);if(t===0)return e.distanceToPoint(this.origin)===0?0:null;let i=-(this.origin.dot(e.normal)+e.constant)/t;return i>=0?i:null}intersectPlane(e,t){let i=this.distanceToPlane(e);return i===null?null:this.at(i,t)}intersectsPlane(e){let t=e.distanceToPoint(this.origin);return t===0||e.normal.dot(this.direction)*t<0}intersectBox(e,t){let i,r,s,o,l,a,c=1/this.direction.x,u=1/this.direction.y,d=1/this.direction.z,h=this.origin;return c>=0?(i=(e.min.x-h.x)*c,r=(e.max.x-h.x)*c):(i=(e.max.x-h.x)*c,r=(e.min.x-h.x)*c),u>=0?(s=(e.min.y-h.y)*u,o=(e.max.y-h.y)*u):(s=(e.max.y-h.y)*u,o=(e.min.y-h.y)*u),i>o||s>r||((s>i||isNaN(i))&&(i=s),(o<r||isNaN(r))&&(r=o),d>=0?(l=(e.min.z-h.z)*d,a=(e.max.z-h.z)*d):(l=(e.max.z-h.z)*d,a=(e.min.z-h.z)*d),i>a||l>r)||((l>i||i!==i)&&(i=l),(a<r||r!==r)&&(r=a),r<0)?null:this.at(i>=0?i:r,t)}intersectsBox(e){return this.intersectBox(e,Ui)!==null}intersectTriangle(e,t,i,r,s){let o=this.origin,l=this.direction,a=l.x,c=l.y,u=l.z,d=e.x-o.x,h=e.y-o.y,f=e.z-o.z,m=t.x-o.x,E=t.y-o.y,g=t.z-o.z,p=i.x-o.x,x=i.y-o.y,M=i.z-o.z,y=Math.abs(a),w=Math.abs(c),b=Math.abs(u),v,Q,_,T,A,C,se,I,H,ie,k,X;if(y>=w&&y>=b?(_=a,C=d,H=m,X=p,a>=0?(v=c,Q=u,T=h,A=f,se=E,I=g,ie=x,k=M):(v=u,Q=c,T=f,A=h,se=g,I=E,ie=M,k=x)):w>=b?(_=c,C=h,H=E,X=x,c>=0?(v=u,Q=a,T=f,A=d,se=g,I=m,ie=M,k=p):(v=a,Q=u,T=d,A=f,se=m,I=g,ie=p,k=M)):(_=u,C=f,H=g,X=M,u>=0?(v=a,Q=c,T=d,A=h,se=m,I=E,ie=p,k=x):(v=c,Q=a,T=h,A=d,se=E,I=m,ie=x,k=p)),_===0)return null;let ne=v/_,pe=Q/_,xe=1/_,Fe=T-ne*C,ze=A-pe*C,Pe=se-ne*H,ue=I-pe*H,me=ie-ne*X,W=k-pe*X,O=me*ue-W*Pe,P=Fe*W-ze*me,B=Pe*ze-ue*Fe;if(r){if(O<0||P<0||B<0)return null}else if((O<0||P<0||B<0)&&(O>0||P>0||B>0))return null;let oe=O+P+B;if(oe===0)return null;let J=xe*(O*C+P*H+B*X);return(oe>0?J<0:J>0)?null:this.at(J/oe,s)}applyMatrix4(e){return this.origin.applyMatrix4(e),this.direction.transformDirection(e),this}equals(e){return e.origin.equals(this.origin)&&e.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},w0=class extends zi{constructor(e){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new Ve(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new b0,this.combine=n2,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.lightMap=e.lightMap,this.lightMapIntensity=e.lightMapIntensity,this.aoMap=e.aoMap,this.aoMapIntensity=e.aoMapIntensity,this.specularMap=e.specularMap,this.alphaMap=e.alphaMap,this.envMap=e.envMap,this.envMapRotation.copy(e.envMapRotation),this.combine=e.combine,this.reflectivity=e.reflectivity,this.refractionRatio=e.refractionRatio,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.wireframeLinecap=e.wireframeLinecap,this.wireframeLinejoin=e.wireframeLinejoin,this.fog=e.fog,this}},Zc=new Mt,Nr=new Ts,Za=new Zn,Yc=new R,Ya=new R,$a=new R,Ka=new R,Dl=new R,Ja=new R,$c=new R,ja=new R,Ae=class extends Qn{constructor(e=new ct,t=new w0){super(),this.isMesh=!0,this.type="Mesh",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let r=t[i[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,o=r.length;s<o;s++){let l=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=s}}}}getVertexPosition(e,t){let i=this.geometry,r=i.attributes.position,s=i.morphAttributes.position,o=i.morphTargetsRelative;t.fromBufferAttribute(r,e);let l=this.morphTargetInfluences;if(s&&l){Ja.set(0,0,0);for(let a=0,c=s.length;a<c;a++){let u=l[a],d=s[a];u!==0&&(Dl.fromBufferAttribute(d,e),o?Ja.addScaledVector(Dl,u):Ja.addScaledVector(Dl.sub(t),u))}t.add(Ja)}return t}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,r=this.material,s=this.matrixWorld;r!==void 0&&(i.boundingSphere===null&&i.computeBoundingSphere(),Za.copy(i.boundingSphere),Za.applyMatrix4(s),Nr.copy(e.ray).recast(e.near),!(Za.containsPoint(Nr.origin)===!1&&(Nr.intersectSphere(Za,Yc)===null||Nr.origin.distanceToSquared(Yc)>(e.far-e.near)**2))&&(Zc.copy(s).invert(),Nr.copy(e.ray).applyMatrix4(Zc),!(i.boundingBox!==null&&Nr.intersectsBox(i.boundingBox)===!1)&&this._computeIntersections(e,t,Nr)))}_computeIntersections(e,t,i){let r,s=this.geometry,o=this.material,l=s.index,a=s.attributes.position,c=s.attributes.uv,u=s.attributes.uv1,d=s.attributes.normal,h=s.groups,f=s.drawRange;if(l!==null)if(Array.isArray(o))for(let m=0,E=h.length;m<E;m++){let g=h[m],p=o[g.materialIndex],x=Math.max(g.start,f.start),M=Math.min(l.count,Math.min(g.start+g.count,f.start+f.count));for(let y=x,w=M;y<w;y+=3){let b=l.getX(y),v=l.getX(y+1),Q=l.getX(y+2);r=e1(this,p,e,i,c,u,d,b,v,Q),r&&(r.faceIndex=Math.floor(y/3),r.face.materialIndex=g.materialIndex,t.push(r))}}else{let m=Math.max(0,f.start),E=Math.min(l.count,f.start+f.count);for(let g=m,p=E;g<p;g+=3){let x=l.getX(g),M=l.getX(g+1),y=l.getX(g+2);r=e1(this,o,e,i,c,u,d,x,M,y),r&&(r.faceIndex=Math.floor(g/3),t.push(r))}}else if(a!==void 0)if(Array.isArray(o))for(let m=0,E=h.length;m<E;m++){let g=h[m],p=o[g.materialIndex],x=Math.max(g.start,f.start),M=Math.min(a.count,Math.min(g.start+g.count,f.start+f.count));for(let y=x,w=M;y<w;y+=3){let b=y,v=y+1,Q=y+2;r=e1(this,p,e,i,c,u,d,b,v,Q),r&&(r.faceIndex=Math.floor(y/3),r.face.materialIndex=g.materialIndex,t.push(r))}}else{let m=Math.max(0,f.start),E=Math.min(a.count,f.start+f.count);for(let g=m,p=E;g<p;g+=3){let x=g,M=g+1,y=g+2;r=e1(this,o,e,i,c,u,d,x,M,y),r&&(r.faceIndex=Math.floor(g/3),t.push(r))}}}};function kh(n,e,t,i,r,s,o,l){let a;if(e.side===l0?a=i.intersectTriangle(o,s,r,!0,l):a=i.intersectTriangle(r,s,o,e.side===Mn,l),a===null)return null;ja.copy(l),ja.applyMatrix4(n.matrixWorld);let c=t.ray.origin.distanceTo(ja);return c<t.near||c>t.far?null:{distance:c,point:ja.clone(),object:n}}function e1(n,e,t,i,r,s,o,l,a,c){n.getVertexPosition(l,Ya),n.getVertexPosition(a,$a),n.getVertexPosition(c,Ka);let u=kh(n,e,t,i,Ya,$a,Ka,$c);if(u){let d=new R;or.getBarycoord($c,Ya,$a,Ka,d),r&&(u.uv=or.getInterpolatedAttribute(r,l,a,c,d,new De)),s&&(u.uv1=or.getInterpolatedAttribute(s,l,a,c,d,new De)),o&&(u.normal=or.getInterpolatedAttribute(o,l,a,c,d,new R),u.normal.dot(i.direction)>0&&u.normal.multiplyScalar(-1));let h={a:l,b:a,c,normal:new R,materialIndex:0};or.getNormal(Ya,$a,Ka,h.normal),u.face=h,u.barycoord=d}return u}var Ur=class extends vn{constructor(e=null,t=1,i=1,r,s,o,l,a,c=G0,u=G0,d,h){super(null,o,l,a,c,u,r,s,d,h),this.isDataTexture=!0,this.image={data:e,width:t,height:i},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var N0=class extends ut{constructor(e,t,i,r=1){super(e,t,i),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=r}copy(e){return super.copy(e),this.meshPerAttribute=e.meshPerAttribute,this}toJSON(){let e=super.toJSON();return e.meshPerAttribute=this.meshPerAttribute,e.isInstancedBufferAttribute=!0,e}},vs=new Mt,Kc=new Mt,t1=[],Jc=new xi,Oh=new Mt,vo=new Ae,go=new Zn,s0=class extends Ae{constructor(e,t,i){super(e,t),this.isInstancedMesh=!0,this.instanceMatrix=new N0(new Float32Array(i*16),16),this.instanceColor=null,this.morphTexture=null,this.count=i,this.boundingBox=null,this.boundingSphere=null;for(let r=0;r<i;r++)this.setMatrixAt(r,Oh)}computeBoundingBox(){let e=this.geometry,t=this.count;this.boundingBox===null&&(this.boundingBox=new xi),e.boundingBox===null&&e.computeBoundingBox(),this.boundingBox.makeEmpty();for(let i=0;i<t;i++)this.getMatrixAt(i,vs),Jc.copy(e.boundingBox).applyMatrix4(vs),this.boundingBox.union(Jc)}computeBoundingSphere(){let e=this.geometry,t=this.count;this.boundingSphere===null&&(this.boundingSphere=new Zn),e.boundingSphere===null&&e.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let i=0;i<t;i++)this.getMatrixAt(i,vs),go.copy(e.boundingSphere).applyMatrix4(vs),this.boundingSphere.union(go)}copy(e,t){return super.copy(e,t),this.instanceMatrix.copy(e.instanceMatrix),this.morphTexture=e.morphTexture!==null?e.morphTexture.clone():null,this.instanceColor=e.instanceColor!==null?e.instanceColor.clone():null,this.count=e.count,this.boundingBox=e.boundingBox!==null?e.boundingBox.clone():null,this.boundingSphere=e.boundingSphere!==null?e.boundingSphere.clone():null,this}getColorAt(e,t){return this.instanceColor===null?t.setRGB(1,1,1):t.fromArray(this.instanceColor.array,e*3)}getMatrixAt(e,t){return t.fromArray(this.instanceMatrix.array,e*16)}getMorphAt(e,t){let i=t.morphTargetInfluences,r=this.morphTexture.source.data.data,s=i.length+1,o=e*s+1;for(let l=0;l<i.length;l++)i[l]=r[o+l]}raycast(e,t){let i=this.matrixWorld,r=this.count;if(vo.geometry=this.geometry,vo.material=this.material,vo.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),go.copy(this.boundingSphere),go.applyMatrix4(i),e.ray.intersectsSphere(go)!==!1))for(let s=0;s<r;s++){this.getMatrixAt(s,vs),Kc.multiplyMatrices(i,vs),vo.matrixWorld=Kc,vo.raycast(e,t1);for(let o=0,l=t1.length;o<l;o++){let a=t1[o];a.instanceId=s,a.object=this,t.push(a)}t1.length=0}}setColorAt(e,t){return this.instanceColor===null&&(this.instanceColor=new N0(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),t.toArray(this.instanceColor.array,e*3),this}setMatrixAt(e,t){return t.toArray(this.instanceMatrix.array,e*16),this}setMorphAt(e,t){let i=t.morphTargetInfluences,r=i.length+1;this.morphTexture===null&&(this.morphTexture=new Ur(new Float32Array(r*this.count),r,this.count,J1,$n));let s=this.morphTexture.source.data.data,o=0;for(let c=0;c<i.length;c++)o+=i[c];let l=this.geometry.morphTargetsRelative?1:1-o,a=r*e;return s[a]=l,s.set(i,a+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.instanceMatrix.dispose(),this.instanceColor!==null&&this.instanceColor.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null)}},Hr=new Zn,zh=new De(.5,.5),n1=new R,Br=class{constructor(e=new Ln,t=new Ln,i=new Ln,r=new Ln,s=new Ln,o=new Ln){this.planes=[e,t,i,r,s,o]}set(e,t,i,r,s,o){let l=this.planes;return l[0].copy(e),l[1].copy(t),l[2].copy(i),l[3].copy(r),l[4].copy(s),l[5].copy(o),this}copy(e){let t=this.planes;for(let i=0;i<6;i++)t[i].copy(e.planes[i]);return this}setFromProjectionMatrix(e,t=qn,i=!1){let r=this.planes,s=e.elements,o=s[0],l=s[1],a=s[2],c=s[3],u=s[4],d=s[5],h=s[6],f=s[7],m=s[8],E=s[9],g=s[10],p=s[11],x=s[12],M=s[13],y=s[14],w=s[15];if(r[0].setComponents(c-o,f-u,p-m,w-x).normalize(),r[1].setComponents(c+o,f+u,p+m,w+x).normalize(),r[2].setComponents(c+l,f+d,p+E,w+M).normalize(),r[3].setComponents(c-l,f-d,p-E,w-M).normalize(),i)r[4].setComponents(a,h,g,y).normalize(),r[5].setComponents(c-a,f-h,p-g,w-y).normalize();else if(r[4].setComponents(c-a,f-h,p-g,w-y).normalize(),t===qn)r[5].setComponents(c+a,f+h,p+g,w+y).normalize();else if(t===Ao)r[5].setComponents(a,h,g,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+t);return this}intersectsObject(e){if(e.boundingSphere!==void 0)e.boundingSphere===null&&e.computeBoundingSphere(),Hr.copy(e.boundingSphere).applyMatrix4(e.matrixWorld);else{let t=e.geometry;t.boundingSphere===null&&t.computeBoundingSphere(),Hr.copy(t.boundingSphere).applyMatrix4(e.matrixWorld)}return this.intersectsSphere(Hr)}intersectsSprite(e){Hr.center.set(0,0,0);let t=zh.distanceTo(e.center);return Hr.radius=.7071067811865476+t,Hr.applyMatrix4(e.matrixWorld),this.intersectsSphere(Hr)}intersectsSphere(e){let t=this.planes,i=e.center,r=-e.radius;for(let s=0;s<6;s++)if(t[s].distanceToPoint(i)<r)return!1;return!0}intersectsBox(e){let t=this.planes;for(let i=0;i<6;i++){let r=t[i];if(n1.x=r.normal.x>0?e.max.x:e.min.x,n1.y=r.normal.y>0?e.max.y:e.min.y,n1.z=r.normal.z>0?e.max.z:e.min.z,r.distanceToPoint(n1)<0)return!1}return!0}containsPoint(e){let t=this.planes;for(let i=0;i<6;i++)if(t[i].distanceToPoint(e)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},jc=new Mt,_1=class n{constructor(){this.coordinateSystem=qn,this._frustums=[],this._count=0}setFromArrayCamera(e){let t=e.cameras,i=this._frustums;for(let r=0;r<t.length;r++){let s=t[r];jc.multiplyMatrices(s.projectionMatrix,s.matrixWorldInverse),i[r]===void 0&&(i[r]=new Br),i[r].setFromProjectionMatrix(jc,s.coordinateSystem,s.reversedDepth)}return this._count=t.length,this}getFrustum(e){return this._frustums[e]}intersectsObject(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsObject(e))return!0;return!1}intersectsSprite(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSprite(e))return!0;return!1}intersectsSphere(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsSphere(e))return!0;return!1}intersectsBox(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].intersectsBox(e))return!0;return!1}containsPoint(e){let t=this._frustums;for(let i=0;i<this._count;i++)if(t[i].containsPoint(e))return!0;return!1}copy(e){this.coordinateSystem=e.coordinateSystem;let t=this._frustums,i=e._frustums;for(let r=0;r<e._count;r++)t[r]===void 0&&(t[r]=new Br),t[r].copy(i[r]);return this._count=e._count,this}clone(){return new n().copy(this)}};var Vi=class extends zi{constructor(e){super(),this.isLineBasicMaterial=!0,this.type="LineBasicMaterial",this.color=new Ve(16777215),this.map=null,this.linewidth=1,this.linecap="round",this.linejoin="round",this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.linewidth=e.linewidth,this.linecap=e.linecap,this.linejoin=e.linejoin,this.fog=e.fog,this}},S1=new R,T1=new R,e3=new Mt,xo=new Ts,i1=new Zn,Nl=new R,t3=new R,As=class extends Qn{constructor(e=new ct,t=new Vi){super(),this.isLine=!0,this.type="Line",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[0];for(let r=1,s=t.count;r<s;r++)S1.fromBufferAttribute(t,r-1),T1.fromBufferAttribute(t,r),i[r]=i[r-1],i[r]+=S1.distanceTo(T1);e.setAttribute("lineDistance",new st(i,1))}else wt("Line.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,r=this.matrixWorld,s=e.params.Line.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),i1.copy(i.boundingSphere),i1.applyMatrix4(r),i1.radius+=s,e.ray.intersectsSphere(i1)===!1)return;e3.copy(r).invert(),xo.copy(e.ray).applyMatrix4(e3);let l=s/((this.scale.x+this.scale.y+this.scale.z)/3),a=l*l,c=this.isLineSegments?2:1,u=i.index,h=i.attributes.position;if(u!==null){let f=Math.max(0,o.start),m=Math.min(u.count,o.start+o.count);for(let E=f,g=m-1;E<g;E+=c){let p=u.getX(E),x=u.getX(E+1),M=r1(this,e,xo,a,p,x,E);M&&t.push(M)}if(this.isLineLoop){let E=u.getX(m-1),g=u.getX(f),p=r1(this,e,xo,a,E,g,m-1);p&&t.push(p)}}else{let f=Math.max(0,o.start),m=Math.min(h.count,o.start+o.count);for(let E=f,g=m-1;E<g;E+=c){let p=r1(this,e,xo,a,E,E+1,E);p&&t.push(p)}if(this.isLineLoop){let E=r1(this,e,xo,a,m-1,f,m-1);E&&t.push(E)}}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let r=t[i[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,o=r.length;s<o;s++){let l=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=s}}}}};function r1(n,e,t,i,r,s,o){let l=n.geometry.attributes.position;if(S1.fromBufferAttribute(l,r),T1.fromBufferAttribute(l,s),t.distanceSqToSegment(S1,T1,Nl,t3)>i)return;Nl.applyMatrix4(n.matrixWorld);let c=e.ray.origin.distanceTo(Nl);if(!(c<e.near||c>e.far))return{distance:c,point:t3.clone().applyMatrix4(n.matrixWorld),index:o,face:null,faceIndex:null,barycoord:null,object:n}}var n3=new R,i3=new R,Yn=class extends As{constructor(e,t){super(e,t),this.isLineSegments=!0,this.type="LineSegments"}computeLineDistances(){let e=this.geometry;if(e.index===null){let t=e.attributes.position,i=[];for(let r=0,s=t.count;r<s;r+=2)n3.fromBufferAttribute(t,r),i3.fromBufferAttribute(t,r+1),i[r]=r===0?0:i[r-1],i[r+1]=i[r]+n3.distanceTo(i3);e.setAttribute("lineDistance",new st(i,1))}else wt("LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.");return this}};var Rs=class extends zi{constructor(e){super(),this.isPointsMaterial=!0,this.type="PointsMaterial",this.color=new Ve(16777215),this.map=null,this.alphaMap=null,this.size=1,this.sizeAttenuation=!0,this.fog=!0,this.setValues(e)}copy(e){return super.copy(e),this.color.copy(e.color),this.map=e.map,this.alphaMap=e.alphaMap,this.size=e.size,this.sizeAttenuation=e.sizeAttenuation,this.fog=e.fog,this}},r3=new Mt,Gl=new Ts,s1=new Zn,o1=new R,d0=class extends Qn{constructor(e=new ct,t=new Rs){super(),this.isPoints=!0,this.type="Points",this.geometry=e,this.material=t,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.updateMorphTargets()}copy(e,t){return super.copy(e,t),e.morphTargetInfluences!==void 0?this.morphTargetInfluences=e.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,e.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},e.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(e.material)?e.material.slice():e.material,this.geometry=e.geometry,this}intersectsFrustum(e){return e.intersectsObject(this)}raycast(e,t){let i=this.geometry,r=this.matrixWorld,s=e.params.Points.threshold,o=i.drawRange;if(i.boundingSphere===null&&i.computeBoundingSphere(),s1.copy(i.boundingSphere),s1.applyMatrix4(r),s1.radius+=s,e.ray.intersectsSphere(s1)===!1)return;r3.copy(r).invert(),Gl.copy(e.ray).applyMatrix4(r3);let l=s/((this.scale.x+this.scale.y+this.scale.z)/3),a=l*l,c=i.index,d=i.attributes.position;if(c!==null){let h=Math.max(0,o.start),f=Math.min(c.count,o.start+o.count);for(let m=h,E=f;m<E;m++){let g=c.getX(m);o1.fromBufferAttribute(d,g),s3(o1,g,a,r,e,t,this)}}else{let h=Math.max(0,o.start),f=Math.min(d.count,o.start+o.count);for(let m=h,E=f;m<E;m++)o1.fromBufferAttribute(d,m),s3(o1,m,a,r,e,t,this)}}updateMorphTargets(){let t=this.geometry.morphAttributes,i=Object.keys(t);if(i.length>0){let r=t[i[0]];if(r!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let s=0,o=r.length;s<o;s++){let l=r[s].name||String(s);this.morphTargetInfluences.push(0),this.morphTargetDictionary[l]=s}}}}};function s3(n,e,t,i,r,s,o){let l=Gl.distanceSqToPoint(n);if(l<t){let a=new R;Gl.closestPointToPoint(n,a),a.applyMatrix4(i);let c=r.ray.origin.distanceTo(a);if(c<r.near||c>r.far)return;s.push({distance:c,distanceToRay:Math.sqrt(l),point:a,index:e,face:null,faceIndex:null,barycoord:null,object:o})}}var Fo=class extends vn{constructor(e=[],t=qr,i,r,s,o,l,a,c,u){super(e,t,i,r,s,o,l,a,c,u),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(e){this.image=e}},Q0=class extends vn{constructor(e,t,i,r,s,o,l,a,c){super(e,t,i,r,s,o,l,a,c),this.isCanvasTexture=!0,this.needsUpdate=!0}};var si=class extends vn{constructor(e,t,i=li,r,s,o,l=G0,a=G0,c,u=Oi,d=1){if(u!==Oi&&u!==Xi)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let h={width:e,height:t,depth:d};super(h,r,s,o,l,a,u,i,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(e){return super.copy(e),this.source=new _s(Object.assign({},e.image)),this.compareFunction=e.compareFunction,this}toJSON(e){let t=super.toJSON(e);return t.compareFunction=this.compareFunction,t}},Do=class extends si{constructor(e,t=li,i=qr,r,s,o=G0,l=G0,a,c=Oi){let u={width:e,height:e,depth:1},d=[u,u,u,u,u,u];super(e,e,t,i,r,s,o,l,a,c),this.image=d,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(e){this.image=e}},No=class extends vn{constructor(e=null){super(),this.sourceTexture=e,this.isExternalTexture=!0}copy(e){return super.copy(e),this.sourceTexture=e.sourceTexture,this}},Zt=class n extends ct{constructor(e=1,t=1,i=1,r=1,s=1,o=1){super(),this.type="BoxGeometry",this.parameters={width:e,height:t,depth:i,widthSegments:r,heightSegments:s,depthSegments:o};let l=this;r=Math.floor(r),s=Math.floor(s),o=Math.floor(o);let a=[],c=[],u=[],d=[],h=0,f=0;m("z","y","x",-1,-1,i,t,e,o,s,0),m("z","y","x",1,-1,i,t,-e,o,s,1),m("x","z","y",1,1,e,i,t,r,o,2),m("x","z","y",1,-1,e,i,-t,r,o,3),m("x","y","z",1,-1,e,t,i,r,s,4),m("x","y","z",-1,-1,e,t,-i,r,s,5),this.setIndex(a),this.setAttribute("position",new st(c,3)),this.setAttribute("normal",new st(u,3)),this.setAttribute("uv",new st(d,2));function m(E,g,p,x,M,y,w,b,v,Q,_){let T=y/v,A=w/Q,C=y/2,se=w/2,I=b/2,H=v+1,ie=Q+1,k=0,X=0,ne=new R;for(let pe=0;pe<ie;pe++){let xe=pe*A-se;for(let Fe=0;Fe<H;Fe++){let ze=Fe*T-C;ne[E]=ze*x,ne[g]=xe*M,ne[p]=I,c.push(ne.x,ne.y,ne.z),ne[E]=0,ne[g]=0,ne[p]=b>0?1:-1,u.push(ne.x,ne.y,ne.z),d.push(Fe/v),d.push(1-pe/Q),k+=1}}for(let pe=0;pe<Q;pe++)for(let xe=0;xe<v;xe++){let Fe=h+xe+H*pe,ze=h+xe+H*(pe+1),Pe=h+(xe+1)+H*(pe+1),ue=h+(xe+1)+H*pe;a.push(Fe,ze,ue),a.push(ze,Pe,ue),X+=6}l.addGroup(f,X,_),f+=X,h+=k}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.depth,e.widthSegments,e.heightSegments,e.depthSegments)}};var yi=class n extends ct{constructor(e=1,t=32,i=0,r=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:e,segments:t,thetaStart:i,thetaLength:r},t=Math.max(3,t);let s=[],o=[],l=[],a=[],c=new R,u=new De;o.push(0,0,0),l.push(0,0,1),a.push(.5,.5);for(let d=0,h=3;d<=t;d++,h+=3){let f=i+d/t*r;c.x=e*Math.cos(f),c.y=e*Math.sin(f),o.push(c.x,c.y,c.z),l.push(0,0,1),u.x=(o[h]/e+1)/2,u.y=(o[h+1]/e+1)/2,a.push(u.x,u.y)}for(let d=1;d<=t;d++)s.push(d,d+1,0);this.setIndex(s),this.setAttribute("position",new st(o,3)),this.setAttribute("normal",new st(l,3)),this.setAttribute("uv",new st(a,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.segments,e.thetaStart,e.thetaLength)}},i0=class n extends ct{constructor(e=1,t=1,i=1,r=32,s=1,o=!1,l=0,a=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:e,radiusBottom:t,height:i,radialSegments:r,heightSegments:s,openEnded:o,thetaStart:l,thetaLength:a};let c=this;r=Math.floor(r),s=Math.floor(s);let u=[],d=[],h=[],f=[],m=0,E=[],g=i/2,p=0;x(),o===!1&&(e>0&&M(!0),t>0&&M(!1)),this.setIndex(u),this.setAttribute("position",new st(d,3)),this.setAttribute("normal",new st(h,3)),this.setAttribute("uv",new st(f,2));function x(){let y=new R,w=new R,b=0,v=(t-e)/i;for(let Q=0;Q<=s;Q++){let _=[],T=Q/s,A=T*(t-e)+e;for(let C=0;C<=r;C++){let se=C/r,I=se*a+l,H=Math.sin(I),ie=Math.cos(I);w.x=A*H,w.y=-T*i+g,w.z=A*ie,d.push(w.x,w.y,w.z),y.set(H,v,ie).normalize(),h.push(y.x,y.y,y.z),f.push(se,1-T),_.push(m++)}E.push(_)}for(let Q=0;Q<r;Q++)for(let _=0;_<s;_++){let T=E[_][Q],A=E[_+1][Q],C=E[_+1][Q+1],se=E[_][Q+1];(e>0||_!==0)&&(u.push(T,A,se),b+=3),(t>0||_!==s-1)&&(u.push(A,C,se),b+=3)}c.addGroup(p,b,0),p+=b}function M(y){let w=m,b=new De,v=new R,Q=0,_=y===!0?e:t,T=y===!0?1:-1;for(let C=1;C<=r;C++)d.push(0,g*T,0),h.push(0,T,0),f.push(.5,.5),m++;let A=m;for(let C=0;C<=r;C++){let I=C/r*a+l,H=Math.cos(I),ie=Math.sin(I);v.x=_*ie,v.y=g*T,v.z=_*H,d.push(v.x,v.y,v.z),h.push(0,T,0),b.x=H*.5+.5,b.y=ie*.5*T+.5,f.push(b.x,b.y),m++}for(let C=0;C<r;C++){let se=w+C,I=A+C;y===!0?u.push(I,I+1,se):u.push(I+1,I,se),Q+=3}c.addGroup(p,Q,y===!0?1:2),p+=Q}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radiusTop,e.radiusBottom,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},kr=class n extends i0{constructor(e=1,t=1,i=32,r=1,s=!1,o=0,l=Math.PI*2){super(0,e,t,i,r,s,o,l),this.type="ConeGeometry",this.parameters={radius:e,height:t,radialSegments:i,heightSegments:r,openEnded:s,thetaStart:o,thetaLength:l}}static fromJSON(e){return new n(e.radius,e.height,e.radialSegments,e.heightSegments,e.openEnded,e.thetaStart,e.thetaLength)}},Ho=class n extends ct{constructor(e=[],t=[],i=1,r=0){super(),this.type="PolyhedronGeometry",this.parameters={vertices:e,indices:t,radius:i,detail:r};let s=[],o=[];l(r),c(i),u(),this.setAttribute("position",new st(s,3)),this.setAttribute("normal",new st(s.slice(),3)),this.setAttribute("uv",new st(o,2)),r===0?this.computeVertexNormals():this.normalizeNormals();function l(x){let M=new R,y=new R,w=new R;for(let b=0;b<t.length;b+=3)f(t[b+0],M),f(t[b+1],y),f(t[b+2],w),a(M,y,w,x)}function a(x,M,y,w){let b=w+1,v=[];for(let Q=0;Q<=b;Q++){v[Q]=[];let _=x.clone().lerp(y,Q/b),T=M.clone().lerp(y,Q/b),A=b-Q;for(let C=0;C<=A;C++)C===0&&Q===b?v[Q][C]=_:v[Q][C]=_.clone().lerp(T,C/A)}for(let Q=0;Q<b;Q++)for(let _=0;_<2*(b-Q)-1;_++){let T=Math.floor(_/2);_%2===0?(h(v[Q][T+1]),h(v[Q+1][T]),h(v[Q][T])):(h(v[Q][T+1]),h(v[Q+1][T+1]),h(v[Q+1][T]))}}function c(x){let M=new R;for(let y=0;y<s.length;y+=3)M.x=s[y+0],M.y=s[y+1],M.z=s[y+2],M.normalize().multiplyScalar(x),s[y+0]=M.x,s[y+1]=M.y,s[y+2]=M.z}function u(){let x=new R;for(let M=0;M<s.length;M+=3){x.x=s[M+0],x.y=s[M+1],x.z=s[M+2];let y=g(x)/2/Math.PI+.5,w=p(x)/Math.PI+.5;o.push(y,1-w)}m(),d()}function d(){for(let x=0;x<o.length;x+=6){let M=o[x+0],y=o[x+2],w=o[x+4],b=Math.max(M,y,w),v=Math.min(M,y,w);b>.9&&v<.1&&(M<.2&&(o[x+0]+=1),y<.2&&(o[x+2]+=1),w<.2&&(o[x+4]+=1))}}function h(x){s.push(x.x,x.y,x.z)}function f(x,M){let y=x*3;M.x=e[y+0],M.y=e[y+1],M.z=e[y+2]}function m(){let x=new R,M=new R,y=new R,w=new R,b=new De,v=new De,Q=new De;for(let _=0,T=0;_<s.length;_+=9,T+=6){x.set(s[_+0],s[_+1],s[_+2]),M.set(s[_+3],s[_+4],s[_+5]),y.set(s[_+6],s[_+7],s[_+8]),b.set(o[T+0],o[T+1]),v.set(o[T+2],o[T+3]),Q.set(o[T+4],o[T+5]),w.copy(x).add(M).add(y).divideScalar(3);let A=g(w);E(b,T+0,x,A),E(v,T+2,M,A),E(Q,T+4,y,A)}}function E(x,M,y,w){w<0&&x.x===1&&(o[M]=x.x-1),y.x===0&&y.z===0&&(o[M]=w/2/Math.PI+.5)}function g(x){return Math.atan2(x.z,-x.x)}function p(x){return Math.atan2(-x.y,Math.sqrt(x.x*x.x+x.z*x.z))}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.vertices,e.indices,e.radius,e.detail)}};var Fn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){wt("Curve: .getPoint() not implemented.")}getPointAt(e,t){let i=this.getUtoTmapping(e);return this.getPoint(i,t)}getPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return t}getSpacedPoints(e=5){let t=[];for(let i=0;i<=e;i++)t.push(this.getPointAt(i/e));return t}getLength(){let e=this.getLengths();return e[e.length-1]}getLengths(e=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===e+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let t=[],i,r=this.getPoint(0),s=0;t.push(0);for(let o=1;o<=e;o++)i=this.getPoint(o/e),s+=i.distanceTo(r),t.push(s),r=i;return this.cacheArcLengths=t,t}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(e,t=null){let i=this.getLengths(),r=0,s=i.length,o;t?o=t:o=e*i[s-1];let l=0,a=s-1,c;for(;l<=a;)if(r=Math.floor(l+(a-l)/2),c=i[r]-o,c<0)l=r+1;else if(c>0)a=r-1;else{a=r;break}if(r=a,i[r]===o)return r/(s-1);let u=i[r],h=i[r+1]-u,f=(o-u)/h;return(r+f)/(s-1)}getTangent(e,t){let r=e-1e-4,s=e+1e-4;r<0&&(r=0),s>1&&(s=1);let o=this.getPoint(r),l=this.getPoint(s),a=t||(o.isVector2?new De:new R);return a.copy(l).sub(o).normalize(),a}getTangentAt(e,t){let i=this.getUtoTmapping(e);return this.getTangent(i,t)}computeFrenetFrames(e,t=!1){let i=new R,r=[],s=[],o=[],l=new R,a=new Mt;for(let f=0;f<=e;f++){let m=f/e;r[f]=this.getTangentAt(m,new R)}s[0]=new R,o[0]=new R;let c=Number.MAX_VALUE,u=Math.abs(r[0].x),d=Math.abs(r[0].y),h=Math.abs(r[0].z);u<=c&&(c=u,i.set(1,0,0)),d<=c&&(c=d,i.set(0,1,0)),h<=c&&i.set(0,0,1),l.crossVectors(r[0],i).normalize(),s[0].crossVectors(r[0],l),o[0].crossVectors(r[0],s[0]);for(let f=1;f<=e;f++){if(s[f]=s[f-1].clone(),o[f]=o[f-1].clone(),l.crossVectors(r[f-1],r[f]),l.length()>Number.EPSILON){l.normalize();let m=Math.acos(zt(r[f-1].dot(r[f]),-1,1));s[f].applyMatrix4(a.makeRotationAxis(l,m))}o[f].crossVectors(r[f],s[f])}if(t===!0){let f=Math.acos(zt(s[0].dot(s[e]),-1,1));f/=e,r[0].dot(l.crossVectors(s[0],s[e]))>0&&(f=-f);for(let m=1;m<=e;m++)s[m].applyMatrix4(a.makeRotationAxis(r[m],f*m)),o[m].crossVectors(r[m],s[m])}return{tangents:r,normals:s,binormals:o}}clone(){return new this.constructor().copy(this)}copy(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let e={metadata:{version:4.7,type:"Curve",generator:"Curve.toJSON"}};return e.arcLengthDivisions=this.arcLengthDivisions,e.type=this.type,e}fromJSON(e){return this.arcLengthDivisions=e.arcLengthDivisions,this.cacheArcLengths=null,this}},Cs=class extends Fn{constructor(e=0,t=0,i=1,r=1,s=0,o=Math.PI*2,l=!1,a=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=e,this.aY=t,this.xRadius=i,this.yRadius=r,this.aStartAngle=s,this.aEndAngle=o,this.aClockwise=l,this.aRotation=a}getPoint(e,t=new De){let i=t,r=Math.PI*2,s=this.aEndAngle-this.aStartAngle,o=Math.abs(s)<Number.EPSILON;for(;s<0;)s+=r;for(;s>r;)s-=r;s<Number.EPSILON&&(o?s=0:s=r),this.aClockwise===!0&&!o&&(s===r?s=-r:s=s-r);let l=this.aStartAngle+e*s,a=this.aX+this.xRadius*Math.cos(l),c=this.aY+this.yRadius*Math.sin(l);if(this.aRotation!==0){let u=Math.cos(this.aRotation),d=Math.sin(this.aRotation),h=a-this.aX,f=c-this.aY;a=h*u-f*d+this.aX,c=h*d+f*u+this.aY}return i.set(a,c)}copy(e){return super.copy(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}toJSON(){let e=super.toJSON();return e.aX=this.aX,e.aY=this.aY,e.xRadius=this.xRadius,e.yRadius=this.yRadius,e.aStartAngle=this.aStartAngle,e.aEndAngle=this.aEndAngle,e.aClockwise=this.aClockwise,e.aRotation=this.aRotation,e}fromJSON(e){return super.fromJSON(e),this.aX=e.aX,this.aY=e.aY,this.xRadius=e.xRadius,this.yRadius=e.yRadius,this.aStartAngle=e.aStartAngle,this.aEndAngle=e.aEndAngle,this.aClockwise=e.aClockwise,this.aRotation=e.aRotation,this}},A1=class extends Cs{constructor(e,t,i,r,s,o){super(e,t,i,i,r,s,o),this.isArcCurve=!0,this.type="ArcCurve"}};function y2(){let n=0,e=0,t=0,i=0;function r(s,o,l,a){n=s,e=l,t=-3*s+3*o-2*l-a,i=2*s-2*o+l+a}return{initCatmullRom:function(s,o,l,a,c){r(o,l,c*(l-s),c*(a-o))},initNonuniformCatmullRom:function(s,o,l,a,c,u,d){let h=(o-s)/c-(l-s)/(c+u)+(l-o)/u,f=(l-o)/u-(a-o)/(u+d)+(a-l)/d;h*=u,f*=u,r(o,l,h,f)},calc:function(s){let o=s*s,l=o*s;return n+e*s+t*o+i*l}}}var o3=new R,a3=new R,Hl=new y2,Ul=new y2,Bl=new y2,A0=class extends Fn{constructor(e=[],t=!1,i="centripetal",r=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=e,this.closed=t,this.curveType=i,this.tension=r}getPoint(e,t=new R){let i=t,r=this.points,s=r.length,o=(s-(this.closed?0:1))*e,l=Math.floor(o),a=o-l;this.closed?l+=l>0?0:(Math.floor(Math.abs(l)/s)+1)*s:a===0&&l===s-1&&(l=s-2,a=1);let c,u;this.closed||l>0?c=r[(l-1)%s]:(a3.subVectors(r[0],r[1]).add(r[0]),c=a3);let d=r[l%s],h=r[(l+1)%s];if(this.closed||l+2<s?u=r[(l+2)%s]:(o3.subVectors(r[s-1],r[s-2]).add(r[s-1]),u=o3),this.curveType==="centripetal"||this.curveType==="chordal"){let f=this.curveType==="chordal"?.5:.25,m=Math.pow(c.distanceToSquared(d),f),E=Math.pow(d.distanceToSquared(h),f),g=Math.pow(h.distanceToSquared(u),f);E<1e-4&&(E=1),m<1e-4&&(m=E),g<1e-4&&(g=E),Hl.initNonuniformCatmullRom(c.x,d.x,h.x,u.x,m,E,g),Ul.initNonuniformCatmullRom(c.y,d.y,h.y,u.y,m,E,g),Bl.initNonuniformCatmullRom(c.z,d.z,h.z,u.z,m,E,g)}else this.curveType==="catmullrom"&&(Hl.initCatmullRom(c.x,d.x,h.x,u.x,this.tension),Ul.initCatmullRom(c.y,d.y,h.y,u.y,this.tension),Bl.initCatmullRom(c.z,d.z,h.z,u.z,this.tension));return i.set(Hl.calc(a),Ul.calc(a),Bl.calc(a)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let r=e.points[t];this.points.push(r.clone())}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let r=this.points[t];e.points.push(r.toArray())}return e.closed=this.closed,e.curveType=this.curveType,e.tension=this.tension,e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let r=e.points[t];this.points.push(new R().fromArray(r))}return this.closed=e.closed,this.curveType=e.curveType,this.tension=e.tension,this}};function l3(n,e,t,i,r){let s=(i-e)*.5,o=(r-t)*.5,l=n*n,a=n*l;return(2*t-2*i+s+o)*a+(-3*t+3*i-2*s-o)*l+s*n+t}function Vh(n,e){let t=1-n;return t*t*e}function Gh(n,e){return 2*(1-n)*n*e}function Wh(n,e){return n*n*e}function bo(n,e,t,i){return Vh(n,e)+Gh(n,t)+Wh(n,i)}function Xh(n,e){let t=1-n;return t*t*t*e}function qh(n,e){let t=1-n;return 3*t*t*n*e}function Zh(n,e){return 3*(1-n)*n*n*e}function Yh(n,e){return n*n*n*e}function wo(n,e,t,i,r){return Xh(n,e)+qh(n,t)+Zh(n,i)+Yh(n,r)}var Uo=class extends Fn{constructor(e=new De,t=new De,i=new De,r=new De){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=e,this.v1=t,this.v2=i,this.v3=r}getPoint(e,t=new De){let i=t,r=this.v0,s=this.v1,o=this.v2,l=this.v3;return i.set(wo(e,r.x,s.x,o.x,l.x),wo(e,r.y,s.y,o.y,l.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},R1=class extends Fn{constructor(e=new R,t=new R,i=new R,r=new R){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=e,this.v1=t,this.v2=i,this.v3=r}getPoint(e,t=new R){let i=t,r=this.v0,s=this.v1,o=this.v2,l=this.v3;return i.set(wo(e,r.x,s.x,o.x,l.x),wo(e,r.y,s.y,o.y,l.y),wo(e,r.z,s.z,o.z,l.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this.v3.copy(e.v3),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e.v3=this.v3.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this.v3.fromArray(e.v3),this}},Bo=class extends Fn{constructor(e=new De,t=new De){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=e,this.v2=t}getPoint(e,t=new De){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new De){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},C1=class extends Fn{constructor(e=new R,t=new R){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=e,this.v2=t}getPoint(e,t=new R){let i=t;return e===1?i.copy(this.v2):(i.copy(this.v2).sub(this.v1),i.multiplyScalar(e).add(this.v1)),i}getPointAt(e,t){return this.getPoint(e,t)}getTangent(e,t=new R){return t.subVectors(this.v2,this.v1).normalize()}getTangentAt(e,t){return this.getTangent(e,t)}copy(e){return super.copy(e),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},ko=class extends Fn{constructor(e=new De,t=new De,i=new De){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new De){let i=t,r=this.v0,s=this.v1,o=this.v2;return i.set(bo(e,r.x,s.x,o.x),bo(e,r.y,s.y,o.y)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Gi=class extends Fn{constructor(e=new R,t=new R,i=new R){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=e,this.v1=t,this.v2=i}getPoint(e,t=new R){let i=t,r=this.v0,s=this.v1,o=this.v2;return i.set(bo(e,r.x,s.x,o.x),bo(e,r.y,s.y,o.y),bo(e,r.z,s.z,o.z)),i}copy(e){return super.copy(e),this.v0.copy(e.v0),this.v1.copy(e.v1),this.v2.copy(e.v2),this}toJSON(){let e=super.toJSON();return e.v0=this.v0.toArray(),e.v1=this.v1.toArray(),e.v2=this.v2.toArray(),e}fromJSON(e){return super.fromJSON(e),this.v0.fromArray(e.v0),this.v1.fromArray(e.v1),this.v2.fromArray(e.v2),this}},Oo=class extends Fn{constructor(e=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=e}getPoint(e,t=new De){let i=t,r=this.points,s=(r.length-1)*e,o=Math.floor(s),l=s-o,a=r[o===0?o:o-1],c=r[o],u=r[o>r.length-2?r.length-1:o+1],d=r[o>r.length-3?r.length-1:o+2];return i.set(l3(l,a.x,c.x,u.x,d.x),l3(l,a.y,c.y,u.y,d.y)),i}copy(e){super.copy(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let r=e.points[t];this.points.push(r.clone())}return this}toJSON(){let e=super.toJSON();e.points=[];for(let t=0,i=this.points.length;t<i;t++){let r=this.points[t];e.points.push(r.toArray())}return e}fromJSON(e){super.fromJSON(e),this.points=[];for(let t=0,i=e.points.length;t<i;t++){let r=e.points[t];this.points.push(new De().fromArray(r))}return this}},P1=Object.freeze({__proto__:null,ArcCurve:A1,CatmullRomCurve3:A0,CubicBezierCurve:Uo,CubicBezierCurve3:R1,EllipseCurve:Cs,LineCurve:Bo,LineCurve3:C1,QuadraticBezierCurve:ko,QuadraticBezierCurve3:Gi,SplineCurve:Oo}),L1=class extends Fn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1,this.cacheLengths=null}add(e){this.curves.push(e)}closePath(){let e=this.curves[0].getPoint(0),t=this.curves[this.curves.length-1].getPoint(1);if(!e.equals(t)){let i=e.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new P1[i](t,e))}return this}getPoint(e,t){let i=e*this.getLength(),r=this.getCurveLengths(),s=0;for(;s<r.length;){if(r[s]>=i){let o=r[s]-i,l=this.curves[s],a=l.getLength(),c=a===0?0:1-o/a;return l.getPointAt(c,t)}s++}return null}getLength(){let e=this.getCurveLengths();return e[e.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let e=[],t=0;for(let i=0,r=this.curves.length;i<r;i++)t+=this.curves[i].getLength(),e.push(t);return this.cacheLengths=e,e}getSpacedPoints(e=40){let t=[];for(let i=0;i<=e;i++)t.push(this.getPoint(i/e));return this.autoClose&&t.push(t[0]),t}getPoints(e=12){let t=[],i;for(let r=0,s=this.curves;r<s.length;r++){let o=s[r],l=o.isEllipseCurve?e*2:o.isLineCurve||o.isLineCurve3?1:o.isSplineCurve?e*o.points.length:e,a=o.getPoints(l);for(let c=0;c<a.length;c++){let u=a[c];i&&i.equals(u)||(t.push(u),i=u)}}return this.autoClose&&t.length>1&&!t[t.length-1].equals(t[0])&&t.push(t[0]),t}copy(e){super.copy(e),this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let r=e.curves[t];this.curves.push(r.clone())}return this.autoClose=e.autoClose,this.cacheLengths=null,this}toJSON(){let e=super.toJSON();e.autoClose=this.autoClose,e.curves=[];for(let t=0,i=this.curves.length;t<i;t++){let r=this.curves[t];e.curves.push(r.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.autoClose=e.autoClose,this.curves=[];for(let t=0,i=e.curves.length;t<i;t++){let r=e.curves[t];this.curves.push(new P1[r.type]().fromJSON(r))}return this.cacheLengths=null,this}},cn=class extends L1{constructor(e){super(),this.type="Path",this.currentPoint=new De,e&&this.setFromPoints(e)}setFromPoints(e){this.moveTo(e[0].x,e[0].y);for(let t=1,i=e.length;t<i;t++)this.lineTo(e[t].x,e[t].y);return this}moveTo(e,t){return this.currentPoint.set(e,t),this}lineTo(e,t){let i=new Bo(this.currentPoint.clone(),new De(e,t));return this.curves.push(i),this.currentPoint.set(e,t),this}quadraticCurveTo(e,t,i,r){let s=new ko(this.currentPoint.clone(),new De(e,t),new De(i,r));return this.curves.push(s),this.currentPoint.set(i,r),this}bezierCurveTo(e,t,i,r,s,o){let l=new Uo(this.currentPoint.clone(),new De(e,t),new De(i,r),new De(s,o));return this.curves.push(l),this.currentPoint.set(s,o),this}splineThru(e){let t=[this.currentPoint.clone()].concat(e),i=new Oo(t);return this.curves.push(i),this.currentPoint.copy(e[e.length-1]),this}arc(e,t,i,r,s,o){let l=this.currentPoint.x,a=this.currentPoint.y;return this.absarc(e+l,t+a,i,r,s,o),this}absarc(e,t,i,r,s,o){return this.absellipse(e,t,i,i,r,s,o),this}ellipse(e,t,i,r,s,o,l,a){let c=this.currentPoint.x,u=this.currentPoint.y;return this.absellipse(e+c,t+u,i,r,s,o,l,a),this}absellipse(e,t,i,r,s,o,l,a){let c=new Cs(e,t,i,r,s,o,l,a);if(this.curves.length>0){let d=c.getPoint(0);d.equals(this.currentPoint)||this.lineTo(d.x,d.y)}this.curves.push(c);let u=c.getPoint(1);return this.currentPoint.copy(u),this}copy(e){return super.copy(e),this.currentPoint.copy(e.currentPoint),this}toJSON(){let e=super.toJSON();return e.currentPoint=this.currentPoint.toArray(),e}fromJSON(e){return super.fromJSON(e),this.currentPoint.fromArray(e.currentPoint),this}},H0=class extends cn{constructor(e){super(e),this.uuid=Yr(),this.type="Shape",this.holes=[]}getPointsHoles(e){let t=[];for(let i=0,r=this.holes.length;i<r;i++)t[i]=this.holes[i].getPoints(e);return t}extractPoints(e){return{shape:this.getPoints(e),holes:this.getPointsHoles(e)}}copy(e){super.copy(e),this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let r=e.holes[t];this.holes.push(r.clone())}return this}toJSON(){let e=super.toJSON();e.uuid=this.uuid,e.holes=[];for(let t=0,i=this.holes.length;t<i;t++){let r=this.holes[t];e.holes.push(r.toJSON())}return e}fromJSON(e){super.fromJSON(e),this.uuid=e.uuid,this.holes=[];for(let t=0,i=e.holes.length;t<i;t++){let r=e.holes[t];this.holes.push(new cn().fromJSON(r))}return this}};function $h(n,e,t=2){let i=e&&e.length,r=i?e[0]*t:n.length,s=iu(n,0,r,t,!0),o=[];if(!s||s.next===s.prev)return o;let l,a,c;if(i&&(s=t4(n,e,s,t)),n.length>80*t){l=n[0],a=n[1];let u=l,d=a;for(let h=t;h<r;h+=t){let f=n[h],m=n[h+1];f<l&&(l=f),m<a&&(a=m),f>u&&(u=f),m>d&&(d=m)}c=Math.max(u-l,d-a),c=c!==0?32767/c:0}return zo(s,o,t,l,a,c,0),o}function iu(n,e,t,i,r){let s;if(r===d4(n,e,t,i)>0)for(let o=e;o<t;o+=i)s=c3(o/i|0,n[o],n[o+1],s);else for(let o=t-i;o>=e;o-=i)s=c3(o/i|0,n[o],n[o+1],s);return s&&Ps(s,s.next)&&(Go(s),s=s.next),s}function Or(n,e){if(!n)return n;e||(e=n);let t=n,i;do if(i=!1,!t.steiner&&(Ps(t,t.next)||_0(t.prev,t,t.next)===0)){if(Go(t),t=e=t.prev,t===t.next)break;i=!0}else t=t.next;while(i||t!==e);return e}function zo(n,e,t,i,r,s,o){if(!n)return;!o&&s&&o4(n,i,r,s);let l=n;for(;n.prev!==n.next;){let a=n.prev,c=n.next;if(s?Jh(n,i,r,s):Kh(n)){e.push(a.i,n.i,c.i),Go(n),n=c.next,l=c.next;continue}if(n=c,n===l){o?o===1?(n=jh(Or(n),e),zo(n,e,t,i,r,s,2)):o===2&&e4(n,e,t,i,r,s):zo(Or(n),e,t,i,r,s,1);break}}}function Kh(n){let e=n.prev,t=n,i=n.next;if(_0(e,t,i)>=0)return!1;let r=e.x,s=t.x,o=i.x,l=e.y,a=t.y,c=i.y,u=Math.min(r,s,o),d=Math.min(l,a,c),h=Math.max(r,s,o),f=Math.max(l,a,c),m=i.next;for(;m!==e;){if(m.x>=u&&m.x<=h&&m.y>=d&&m.y<=f&&yo(r,l,s,a,o,c,m.x,m.y)&&_0(m.prev,m,m.next)>=0)return!1;m=m.next}return!0}function Jh(n,e,t,i){let r=n.prev,s=n,o=n.next;if(_0(r,s,o)>=0)return!1;let l=r.x,a=s.x,c=o.x,u=r.y,d=s.y,h=o.y,f=Math.min(l,a,c),m=Math.min(u,d,h),E=Math.max(l,a,c),g=Math.max(u,d,h),p=Wl(f,m,e,t,i),x=Wl(E,g,e,t,i),M=n.prevZ,y=n.nextZ;for(;M&&M.z>=p&&y&&y.z<=x;){if(M.x>=f&&M.x<=E&&M.y>=m&&M.y<=g&&M!==r&&M!==o&&yo(l,u,a,d,c,h,M.x,M.y)&&_0(M.prev,M,M.next)>=0||(M=M.prevZ,y.x>=f&&y.x<=E&&y.y>=m&&y.y<=g&&y!==r&&y!==o&&yo(l,u,a,d,c,h,y.x,y.y)&&_0(y.prev,y,y.next)>=0))return!1;y=y.nextZ}for(;M&&M.z>=p;){if(M.x>=f&&M.x<=E&&M.y>=m&&M.y<=g&&M!==r&&M!==o&&yo(l,u,a,d,c,h,M.x,M.y)&&_0(M.prev,M,M.next)>=0)return!1;M=M.prevZ}for(;y&&y.z<=x;){if(y.x>=f&&y.x<=E&&y.y>=m&&y.y<=g&&y!==r&&y!==o&&yo(l,u,a,d,c,h,y.x,y.y)&&_0(y.prev,y,y.next)>=0)return!1;y=y.nextZ}return!0}function jh(n,e){let t=n;do{let i=t.prev,r=t.next.next;!Ps(i,r)&&su(i,t,t.next,r)&&Vo(i,r)&&Vo(r,i)&&(e.push(i.i,t.i,r.i),Go(t),Go(t.next),t=n=r),t=t.next}while(t!==n);return Or(t)}function e4(n,e,t,i,r,s){let o=n;do{let l=o.next.next;for(;l!==o.prev;){if(o.i!==l.i&&c4(o,l)){let a=ou(o,l);o=Or(o,o.next),a=Or(a,a.next),zo(o,e,t,i,r,s,0),zo(a,e,t,i,r,s,0);return}l=l.next}o=o.next}while(o!==n)}function t4(n,e,t,i){let r=[];for(let s=0,o=e.length;s<o;s++){let l=e[s]*i,a=s<o-1?e[s+1]*i:n.length,c=iu(n,l,a,i,!1);c===c.next&&(c.steiner=!0),r.push(l4(c))}r.sort(n4);for(let s=0;s<r.length;s++)t=i4(r[s],t);return t}function n4(n,e){let t=n.x-e.x;if(t===0&&(t=n.y-e.y,t===0)){let i=(n.next.y-n.y)/(n.next.x-n.x),r=(e.next.y-e.y)/(e.next.x-e.x);t=i-r}return t}function i4(n,e){let t=r4(n,e);if(!t)return e;let i=ou(t,n);return Or(i,i.next),Or(t,t.next)}function r4(n,e){let t=e,i=n.x,r=n.y,s=-1/0,o;if(Ps(n,t))return t;do{if(Ps(n,t.next))return t.next;if(r<=t.y&&r>=t.next.y&&t.next.y!==t.y){let d=t.x+(r-t.y)*(t.next.x-t.x)/(t.next.y-t.y);if(d<=i&&d>s&&(s=d,o=t.x<t.next.x?t:t.next,d===i))return o}t=t.next}while(t!==e);if(!o)return null;let l=o,a=o.x,c=o.y,u=1/0;t=o;do{if(i>=t.x&&t.x>=a&&i!==t.x&&ru(r<c?i:s,r,a,c,r<c?s:i,r,t.x,t.y)){let d=Math.abs(r-t.y)/(i-t.x);Vo(t,n)&&(d<u||d===u&&(t.x>o.x||t.x===o.x&&s4(o,t)))&&(o=t,u=d)}t=t.next}while(t!==l);return o}function s4(n,e){return _0(n.prev,n,e.prev)<0&&_0(e.next,n,n.next)<0}function o4(n,e,t,i){let r=n;do r.z===0&&(r.z=Wl(r.x,r.y,e,t,i)),r.prevZ=r.prev,r.nextZ=r.next,r=r.next;while(r!==n);r.prevZ.nextZ=null,r.prevZ=null,a4(r)}function a4(n){let e,t=1;do{let i=n,r;n=null;let s=null;for(e=0;i;){e++;let o=i,l=0;for(let c=0;c<t&&(l++,o=o.nextZ,!!o);c++);let a=t;for(;l>0||a>0&&o;)l!==0&&(a===0||!o||i.z<=o.z)?(r=i,i=i.nextZ,l--):(r=o,o=o.nextZ,a--),s?s.nextZ=r:n=r,r.prevZ=s,s=r;i=o}s.nextZ=null,t*=2}while(e>1);return n}function Wl(n,e,t,i,r){return n=(n-t)*r|0,e=(e-i)*r|0,n=(n|n<<8)&16711935,n=(n|n<<4)&252645135,n=(n|n<<2)&858993459,n=(n|n<<1)&1431655765,e=(e|e<<8)&16711935,e=(e|e<<4)&252645135,e=(e|e<<2)&858993459,e=(e|e<<1)&1431655765,n|e<<1}function l4(n){let e=n,t=n;do(e.x<t.x||e.x===t.x&&e.y<t.y)&&(t=e),e=e.next;while(e!==n);return t}function ru(n,e,t,i,r,s,o,l){return(r-o)*(e-l)>=(n-o)*(s-l)&&(n-o)*(i-l)>=(t-o)*(e-l)&&(t-o)*(s-l)>=(r-o)*(i-l)}function yo(n,e,t,i,r,s,o,l){return!(n===o&&e===l)&&ru(n,e,t,i,r,s,o,l)}function c4(n,e){return n.next.i!==e.i&&n.prev.i!==e.i&&!u4(n,e)&&(Vo(n,e)&&Vo(e,n)&&h4(n,e)&&(_0(n.prev,n,e.prev)||_0(n,e.prev,e))||Ps(n,e)&&_0(n.prev,n,n.next)>0&&_0(e.prev,e,e.next)>0)}function _0(n,e,t){return(e.y-n.y)*(t.x-e.x)-(e.x-n.x)*(t.y-e.y)}function Ps(n,e){return n.x===e.x&&n.y===e.y}function su(n,e,t,i){let r=l1(_0(n,e,t)),s=l1(_0(n,e,i)),o=l1(_0(t,i,n)),l=l1(_0(t,i,e));return!!(r!==s&&o!==l||r===0&&a1(n,t,e)||s===0&&a1(n,i,e)||o===0&&a1(t,n,i)||l===0&&a1(t,e,i))}function a1(n,e,t){return e.x<=Math.max(n.x,t.x)&&e.x>=Math.min(n.x,t.x)&&e.y<=Math.max(n.y,t.y)&&e.y>=Math.min(n.y,t.y)}function l1(n){return n>0?1:n<0?-1:0}function u4(n,e){let t=n;do{if(t.i!==n.i&&t.next.i!==n.i&&t.i!==e.i&&t.next.i!==e.i&&su(t,t.next,n,e))return!0;t=t.next}while(t!==n);return!1}function Vo(n,e){return _0(n.prev,n,n.next)<0?_0(n,e,n.next)>=0&&_0(n,n.prev,e)>=0:_0(n,e,n.prev)<0||_0(n,n.next,e)<0}function h4(n,e){let t=n,i=!1,r=(n.x+e.x)/2,s=(n.y+e.y)/2;do t.y>s!=t.next.y>s&&t.next.y!==t.y&&r<(t.next.x-t.x)*(s-t.y)/(t.next.y-t.y)+t.x&&(i=!i),t=t.next;while(t!==n);return i}function ou(n,e){let t=Xl(n.i,n.x,n.y),i=Xl(e.i,e.x,e.y),r=n.next,s=e.prev;return n.next=e,e.prev=n,t.next=r,r.prev=t,i.next=t,t.prev=i,s.next=i,i.prev=s,i}function c3(n,e,t,i){let r=Xl(n,e,t);return i?(r.next=i.next,r.prev=i,i.next.prev=r,i.next=r):(r.prev=r,r.next=r),r}function Go(n){n.next.prev=n.prev,n.prev.next=n.next,n.prevZ&&(n.prevZ.nextZ=n.nextZ),n.nextZ&&(n.nextZ.prevZ=n.prevZ)}function Xl(n,e,t){return{i:n,x:e,y:t,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function d4(n,e,t,i){let r=0;for(let s=e,o=t-i;s<t;s+=i)r+=(n[o]-n[s])*(n[s+1]+n[o+1]),o=s;return r}var ql=class{static triangulate(e,t,i=2){return $h(e,t,i)}},In=class n{static area(e){let t=e.length,i=0;for(let r=t-1,s=0;s<t;r=s++)i+=e[r].x*e[s].y-e[s].x*e[r].y;return i*.5}static isClockWise(e){return n.area(e)<0}static triangulateShape(e,t){let i=[],r=[],s=[];u3(e),h3(i,e);let o=e.length;t.forEach(u3);for(let a=0;a<t.length;a++)r.push(o),o+=t[a].length,h3(i,t[a]);let l=ql.triangulate(i,r);for(let a=0;a<l.length;a+=3)s.push(l.slice(a,a+3));return s}};function u3(n){let e=n.length;e>2&&n[e-1].equals(n[0])&&n.pop()}function h3(n,e){for(let t=0;t<e.length;t++)n.push(e[t].x),n.push(e[t].y)}var En=class n extends ct{constructor(e=new H0([new De(.5,.5),new De(-.5,.5),new De(-.5,-.5),new De(.5,-.5)]),t={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:e,options:t},e=Array.isArray(e)?e:[e];let i=this,r=[],s=[];for(let l=0,a=e.length;l<a;l++){let c=e[l];o(c)}this.setAttribute("position",new st(r,3)),this.setAttribute("uv",new st(s,2)),this.computeVertexNormals();function o(l){let a=[],c=t.curveSegments!==void 0?t.curveSegments:12,u=t.steps!==void 0?t.steps:1,d=t.depth!==void 0?t.depth:1,h=t.bevelEnabled!==void 0?t.bevelEnabled:!0,f=t.bevelThickness!==void 0?t.bevelThickness:.2,m=t.bevelSize!==void 0?t.bevelSize:f-.1,E=t.bevelOffset!==void 0?t.bevelOffset:0,g=t.bevelSegments!==void 0?t.bevelSegments:3,p=t.extrudePath,x=t.UVGenerator!==void 0?t.UVGenerator:f4,M,y=!1,w,b,v,Q;if(p){M=p.getSpacedPoints(u),y=!0,h=!1;let L=p.isCatmullRomCurve3?p.closed:!1;w=p.computeFrenetFrames(u,L),b=new R,v=new R,Q=new R}h||(g=0,f=0,m=0,E=0);let _=l.extractPoints(c),T=_.shape,A=_.holes;if(!In.isClockWise(T)){T=T.reverse();for(let L=0,ee=A.length;L<ee;L++){let re=A[L];In.isClockWise(re)&&(A[L]=re.reverse())}}function se(L){let re=10000000000000001e-36,N=L[0];for(let te=1;te<=L.length;te++){let he=te%L.length,V=L[he],G=V.x-N.x,j=V.y-N.y,le=G*G+j*j,Y=Math.max(Math.abs(V.x),Math.abs(V.y),Math.abs(N.x),Math.abs(N.y)),Ne=re*Y*Y;if(le<=Ne){L.splice(he,1),te--;continue}N=V}}se(T),A.forEach(se);let I=A.length,H=T;for(let L=0;L<I;L++){let ee=A[L];T=T.concat(ee)}function ie(L,ee,re){return ee||At("ExtrudeGeometry: vec does not exist"),L.clone().addScaledVector(ee,re)}let k=T.length;function X(L,ee,re){let N,te,he,V=L.x-ee.x,G=L.y-ee.y,j=re.x-L.x,le=re.y-L.y,Y=V*V+G*G,Ne=V*le-G*j;if(Math.abs(Ne)>Number.EPSILON){let Ue=Math.sqrt(Y),ye=Math.sqrt(j*j+le*le),U=ee.x-G/Ue,fe=ee.y+V/Ue,be=re.x-le/ye,de=re.y+j/ye,D=((be-U)*le-(de-fe)*j)/(V*le-G*j);N=U+V*D-L.x,te=fe+G*D-L.y;let S=N*N+te*te;if(S<=2)return new De(N,te);he=Math.sqrt(S/2)}else{let Ue=!1;V>Number.EPSILON?j>Number.EPSILON&&(Ue=!0):V<-Number.EPSILON?j<-Number.EPSILON&&(Ue=!0):Math.sign(G)===Math.sign(le)&&(Ue=!0),Ue?(N=-G,te=V,he=Math.sqrt(Y)):(N=V,te=G,he=Math.sqrt(Y/2))}return new De(N/he,te/he)}let ne=[];for(let L=0,ee=H.length,re=ee-1,N=L+1;L<ee;L++,re++,N++)re===ee&&(re=0),N===ee&&(N=0),ne[L]=X(H[L],H[re],H[N]);let pe=[],xe,Fe=ne.concat();for(let L=0,ee=I;L<ee;L++){let re=A[L];xe=[];for(let N=0,te=re.length,he=te-1,V=N+1;N<te;N++,he++,V++)he===te&&(he=0),V===te&&(V=0),xe[N]=X(re[N],re[he],re[V]);pe.push(xe),Fe=Fe.concat(xe)}let ze;if(g===0)ze=In.triangulateShape(H,A);else{let L=[],ee=[];for(let re=0;re<g;re++){let N=re/g,te=f*Math.cos(N*Math.PI/2),he=m*Math.sin(N*Math.PI/2)+E;for(let V=0,G=H.length;V<G;V++){let j=ie(H[V],ne[V],he);P(j.x,j.y,-te),N===0&&L.push(j)}for(let V=0,G=I;V<G;V++){let j=A[V];xe=pe[V];let le=[];for(let Y=0,Ne=j.length;Y<Ne;Y++){let Ue=ie(j[Y],xe[Y],he);P(Ue.x,Ue.y,-te),N===0&&le.push(Ue)}N===0&&ee.push(le)}}ze=In.triangulateShape(L,ee)}let Pe=ze.length,ue=m+E;for(let L=0;L<k;L++){let ee=h?ie(T[L],Fe[L],ue):T[L];y?(v.copy(w.normals[0]).multiplyScalar(ee.x),b.copy(w.binormals[0]).multiplyScalar(ee.y),Q.copy(M[0]).add(v).add(b),P(Q.x,Q.y,Q.z)):P(ee.x,ee.y,0)}for(let L=1;L<=u;L++)for(let ee=0;ee<k;ee++){let re=h?ie(T[ee],Fe[ee],ue):T[ee];y?(v.copy(w.normals[L]).multiplyScalar(re.x),b.copy(w.binormals[L]).multiplyScalar(re.y),Q.copy(M[L]).add(v).add(b),P(Q.x,Q.y,Q.z)):P(re.x,re.y,d/u*L)}for(let L=g-1;L>=0;L--){let ee=L/g,re=f*Math.cos(ee*Math.PI/2),N=m*Math.sin(ee*Math.PI/2)+E;for(let te=0,he=H.length;te<he;te++){let V=ie(H[te],ne[te],N);P(V.x,V.y,d+re)}for(let te=0,he=A.length;te<he;te++){let V=A[te];xe=pe[te];for(let G=0,j=V.length;G<j;G++){let le=ie(V[G],xe[G],N);y?P(le.x,le.y+M[u-1].y,M[u-1].x+re):P(le.x,le.y,d+re)}}}me(),W();function me(){let L=r.length/3;if(h){let ee=0,re=k*ee;for(let N=0;N<Pe;N++){let te=ze[N];B(te[2]+re,te[1]+re,te[0]+re)}ee=u+g*2,re=k*ee;for(let N=0;N<Pe;N++){let te=ze[N];B(te[0]+re,te[1]+re,te[2]+re)}}else{for(let ee=0;ee<Pe;ee++){let re=ze[ee];B(re[2],re[1],re[0])}for(let ee=0;ee<Pe;ee++){let re=ze[ee];B(re[0]+k*u,re[1]+k*u,re[2]+k*u)}}i.addGroup(L,r.length/3-L,0)}function W(){let L=r.length/3,ee=0;O(H,ee),ee+=H.length;for(let re=0,N=A.length;re<N;re++){let te=A[re];O(te,ee),ee+=te.length}i.addGroup(L,r.length/3-L,1)}function O(L,ee){let re=L.length;for(;--re>=0;){let N=re,te=re-1;te<0&&(te=L.length-1);for(let he=0,V=u+g*2;he<V;he++){let G=k*he,j=k*(he+1),le=ee+N+G,Y=ee+te+G,Ne=ee+te+j,Ue=ee+N+j;oe(le,Y,Ne,Ue)}}}function P(L,ee,re){a.push(L),a.push(ee),a.push(re)}function B(L,ee,re){J(L),J(ee),J(re);let N=r.length/3,te=x.generateTopUV(i,r,N-3,N-2,N-1);ce(te[0]),ce(te[1]),ce(te[2])}function oe(L,ee,re,N){J(L),J(ee),J(N),J(ee),J(re),J(N);let te=r.length/3,he=x.generateSideWallUV(i,r,te-6,te-3,te-2,te-1);ce(he[0]),ce(he[1]),ce(he[3]),ce(he[1]),ce(he[2]),ce(he[3])}function J(L){r.push(a[L*3+0]),r.push(a[L*3+1]),r.push(a[L*3+2])}function ce(L){s.push(L.x),s.push(L.y)}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes,i=this.parameters.options;return p4(t,i,e)}static fromJSON(e,t){let i=[];for(let s=0,o=e.shapes.length;s<o;s++){let l=t[e.shapes[s]];i.push(l)}let r=e.options.extrudePath;return r!==void 0&&(e.options.extrudePath=new P1[r.type]().fromJSON(r)),new n(i,e.options)}},f4={generateTopUV:function(n,e,t,i,r){let s=e[t*3],o=e[t*3+1],l=e[i*3],a=e[i*3+1],c=e[r*3],u=e[r*3+1];return[new De(s,o),new De(l,a),new De(c,u)]},generateSideWallUV:function(n,e,t,i,r,s){let o=e[t*3],l=e[t*3+1],a=e[t*3+2],c=e[i*3],u=e[i*3+1],d=e[i*3+2],h=e[r*3],f=e[r*3+1],m=e[r*3+2],E=e[s*3],g=e[s*3+1],p=e[s*3+2];return Math.abs(l-u)<Math.abs(o-c)?[new De(o,1-a),new De(c,1-d),new De(h,1-m),new De(E,1-p)]:[new De(l,1-a),new De(u,1-d),new De(f,1-m),new De(g,1-p)]}};function p4(n,e,t){if(t.shapes=[],Array.isArray(n))for(let i=0,r=n.length;i<r;i++){let s=n[i];t.shapes.push(s.uuid)}else t.shapes.push(n.uuid);return t.options=Object.assign({},e),e.extrudePath!==void 0&&(t.options.extrudePath=e.extrudePath.toJSON()),t}var zr=class n extends Ho{constructor(e=1,t=0){let i=(1+Math.sqrt(5))/2,r=[-1,i,0,1,i,0,-1,-i,0,1,-i,0,0,-1,i,0,1,i,0,-1,-i,0,1,-i,i,0,-1,i,0,1,-i,0,-1,-i,0,1],s=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1];super(r,s,e,t),this.type="IcosahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},gn=class n extends ct{constructor(e=[new De(0,-.5),new De(.5,0),new De(0,.5)],t=12,i=0,r=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:e,segments:t,phiStart:i,phiLength:r},t=Math.floor(t),r=zt(r,0,Math.PI*2);let s=[],o=[],l=[],a=[],c=[],u=1/t,d=new R,h=new De,f=new R,m=new R,E=new R,g=0,p=0;for(let x=0;x<=e.length-1;x++)switch(x){case 0:g=e[x+1].x-e[x].x,p=e[x+1].y-e[x].y,f.x=p*1,f.y=-g,f.z=p*0,E.copy(f),f.normalize(),a.push(f.x,f.y,f.z);break;case e.length-1:E.normalize(),a.push(E.x,E.y,E.z);break;default:g=e[x+1].x-e[x].x,p=e[x+1].y-e[x].y,f.x=p*1,f.y=-g,f.z=p*0,m.copy(f),f.x+=E.x,f.y+=E.y,f.z+=E.z,f.normalize(),a.push(f.x,f.y,f.z),E.copy(m)}for(let x=0;x<=t;x++){let M=i+x*u*r,y=Math.sin(M),w=Math.cos(M);for(let b=0;b<=e.length-1;b++){d.x=e[b].x*y,d.y=e[b].y,d.z=e[b].x*w,o.push(d.x,d.y,d.z),h.x=x/t,h.y=b/(e.length-1),l.push(h.x,h.y);let v=a[3*b+0]*y,Q=a[3*b+1],_=a[3*b+0]*w;c.push(v,Q,_)}}for(let x=0;x<t;x++)for(let M=0;M<e.length-1;M++){let y=M+x*e.length,w=y,b=y+e.length,v=y+e.length+1,Q=y+1;s.push(w,b,Q),s.push(v,Q,b)}this.setIndex(s),this.setAttribute("position",new st(o,3)),this.setAttribute("uv",new st(l,2)),this.setAttribute("normal",new st(c,3))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.points,e.segments,e.phiStart,e.phiLength)}},Wo=class n extends Ho{constructor(e=1,t=0){let i=[1,0,0,-1,0,0,0,1,0,0,-1,0,0,0,1,0,0,-1],r=[0,2,4,0,4,3,0,3,5,0,5,2,1,2,5,1,5,3,1,3,4,1,4,2];super(i,r,e,t),this.type="OctahedronGeometry",this.parameters={radius:e,detail:t}}static fromJSON(e){return new n(e.radius,e.detail)}},rt=class n extends ct{constructor(e=1,t=1,i=1,r=1){super(),this.type="PlaneGeometry",this.parameters={width:e,height:t,widthSegments:i,heightSegments:r};let s=e/2,o=t/2,l=Math.floor(i),a=Math.floor(r),c=l+1,u=a+1,d=e/l,h=t/a,f=[],m=[],E=[],g=[];for(let p=0;p<u;p++){let x=p*h-o;for(let M=0;M<c;M++){let y=M*d-s;m.push(y,-x,0),E.push(0,0,1),g.push(M/l),g.push(1-p/a)}}for(let p=0;p<a;p++)for(let x=0;x<l;x++){let M=x+c*p,y=x+c*(p+1),w=x+1+c*(p+1),b=x+1+c*p;f.push(M,y,b),f.push(y,w,b)}this.setIndex(f),this.setAttribute("position",new st(m,3)),this.setAttribute("normal",new st(E,3)),this.setAttribute("uv",new st(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.width,e.height,e.widthSegments,e.heightSegments)}},Vr=class n extends ct{constructor(e=.5,t=1,i=32,r=1,s=0,o=Math.PI*2){super(),this.type="RingGeometry",this.parameters={innerRadius:e,outerRadius:t,thetaSegments:i,phiSegments:r,thetaStart:s,thetaLength:o},i=Math.max(3,i),r=Math.max(1,r);let l=[],a=[],c=[],u=[],d=e,h=(t-e)/r,f=new R,m=new De;for(let E=0;E<=r;E++){for(let g=0;g<=i;g++){let p=s+g/i*o;f.x=d*Math.cos(p),f.y=d*Math.sin(p),a.push(f.x,f.y,f.z),c.push(0,0,1),m.x=(f.x/t+1)/2,m.y=(f.y/t+1)/2,u.push(m.x,m.y)}d+=h}for(let E=0;E<r;E++){let g=E*(i+1);for(let p=0;p<i;p++){let x=p+g,M=x,y=x+i+1,w=x+i+2,b=x+1;l.push(M,y,b),l.push(y,w,b)}}this.setIndex(l),this.setAttribute("position",new st(a,3)),this.setAttribute("normal",new st(c,3)),this.setAttribute("uv",new st(u,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.innerRadius,e.outerRadius,e.thetaSegments,e.phiSegments,e.thetaStart,e.thetaLength)}},Qi=class n extends ct{constructor(e=new H0([new De(0,.5),new De(-.5,-.5),new De(.5,-.5)]),t=12){super(),this.type="ShapeGeometry",this.parameters={shapes:e,curveSegments:t};let i=[],r=[],s=[],o=[],l=0,a=0;if(Array.isArray(e)===!1)c(e);else for(let u=0;u<e.length;u++)c(e[u]),this.addGroup(l,a,u),l+=a,a=0;this.setIndex(i),this.setAttribute("position",new st(r,3)),this.setAttribute("normal",new st(s,3)),this.setAttribute("uv",new st(o,2));function c(u){let d=r.length/3,h=u.extractPoints(t),f=h.shape,m=h.holes;In.isClockWise(f)===!1&&(f=f.reverse());for(let g=0,p=m.length;g<p;g++){let x=m[g];In.isClockWise(x)===!0&&(m[g]=x.reverse())}let E=In.triangulateShape(f,m);for(let g=0,p=m.length;g<p;g++){let x=m[g];f=f.concat(x)}for(let g=0,p=f.length;g<p;g++){let x=f[g];r.push(x.x,x.y,0),s.push(0,0,1),o.push(x.x,x.y)}for(let g=0,p=E.length;g<p;g++){let x=E[g],M=x[0]+d,y=x[1]+d,w=x[2]+d;i.push(M,y,w),a+=3}}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON(),t=this.parameters.shapes;return m4(t,e)}static fromJSON(e,t){let i=[];for(let r=0,s=e.shapes.length;r<s;r++){let o=t[e.shapes[r]];i.push(o)}return new n(i,e.curveSegments)}};function m4(n,e){if(e.shapes=[],Array.isArray(n))for(let t=0,i=n.length;t<i;t++){let r=n[t];e.shapes.push(r.uuid)}else e.shapes.push(n.uuid);return e}var Kt=class n extends ct{constructor(e=1,t=32,i=16,r=0,s=Math.PI*2,o=0,l=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:e,widthSegments:t,heightSegments:i,phiStart:r,phiLength:s,thetaStart:o,thetaLength:l},t=Math.max(3,Math.floor(t)),i=Math.max(2,Math.floor(i));let a=Math.min(o+l,Math.PI),c=0,u=[],d=new R,h=new R,f=[],m=[],E=[],g=[];for(let p=0;p<=i;p++){let x=[],M=p/i,y=o+M*l,w=e*Math.cos(y),b=Math.sqrt(e*e-w*w),v=0;p===0&&o===0?v=.5/t:p===i&&a===Math.PI&&(v=-.5/t);for(let Q=0;Q<=t;Q++){let _=Q/t,T=r+_*s;d.x=-b*Math.cos(T),d.y=w,d.z=b*Math.sin(T),m.push(d.x,d.y,d.z),h.copy(d).normalize(),E.push(h.x,h.y,h.z),g.push(_+v,1-M),x.push(c++)}u.push(x)}for(let p=0;p<i;p++)for(let x=0;x<t;x++){let M=u[p][x+1],y=u[p][x],w=u[p+1][x],b=u[p+1][x+1];(p!==0||o>0)&&f.push(M,y,b),(p!==i-1||a<Math.PI)&&f.push(y,w,b)}this.setIndex(f),this.setAttribute("position",new st(m,3)),this.setAttribute("normal",new st(E,3)),this.setAttribute("uv",new st(g,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.widthSegments,e.heightSegments,e.phiStart,e.phiLength,e.thetaStart,e.thetaLength)}};var J0=class n extends ct{constructor(e=1,t=.4,i=12,r=48,s=Math.PI*2,o=0,l=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:e,tube:t,radialSegments:i,tubularSegments:r,arc:s,thetaStart:o,thetaLength:l},i=Math.floor(i),r=Math.floor(r);let a=[],c=[],u=[],d=[],h=new R,f=new R,m=new R;for(let E=0;E<=i;E++){let g=o+E/i*l;for(let p=0;p<=r;p++){let x=p/r*s;f.x=(e+t*Math.cos(g))*Math.cos(x),f.y=(e+t*Math.cos(g))*Math.sin(x),f.z=t*Math.sin(g),c.push(f.x,f.y,f.z),h.x=e*Math.cos(x),h.y=e*Math.sin(x),m.subVectors(f,h).normalize(),u.push(m.x,m.y,m.z),d.push(p/r),d.push(E/i)}}for(let E=1;E<=i;E++)for(let g=1;g<=r;g++){let p=(r+1)*E+g-1,x=(r+1)*(E-1)+g-1,M=(r+1)*(E-1)+g,y=(r+1)*E+g;a.push(p,x,y),a.push(x,M,y)}this.setIndex(a),this.setAttribute("position",new st(c,3)),this.setAttribute("normal",new st(u,3)),this.setAttribute("uv",new st(d,2))}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}static fromJSON(e){return new n(e.radius,e.tube,e.radialSegments,e.tubularSegments,e.arc,e.thetaStart,e.thetaLength)}};var f0=class n extends ct{constructor(e=new Gi(new R(-1,-1,0),new R(-1,1,0),new R(1,1,0)),t=64,i=1,r=8,s=!1){super(),this.type="TubeGeometry",this.parameters={path:e,tubularSegments:t,radius:i,radialSegments:r,closed:s};let o=e.computeFrenetFrames(t,s);this.tangents=o.tangents,this.normals=o.normals,this.binormals=o.binormals;let l=new R,a=new R,c=new De,u=new R,d=[],h=[],f=[],m=[];E(),this.setIndex(m),this.setAttribute("position",new st(d,3)),this.setAttribute("normal",new st(h,3)),this.setAttribute("uv",new st(f,2));function E(){for(let M=0;M<t;M++)g(M);g(s===!1?t:0),x(),p()}function g(M){u=e.getPointAt(M/t,u);let y=o.normals[M],w=o.binormals[M];for(let b=0;b<=r;b++){let v=b/r*Math.PI*2,Q=Math.sin(v),_=-Math.cos(v);a.x=_*y.x+Q*w.x,a.y=_*y.y+Q*w.y,a.z=_*y.z+Q*w.z,a.normalize(),h.push(a.x,a.y,a.z),l.x=u.x+i*a.x,l.y=u.y+i*a.y,l.z=u.z+i*a.z,d.push(l.x,l.y,l.z)}}function p(){for(let M=1;M<=t;M++)for(let y=1;y<=r;y++){let w=(r+1)*(M-1)+(y-1),b=(r+1)*M+(y-1),v=(r+1)*M+y,Q=(r+1)*(M-1)+y;m.push(w,b,Q),m.push(b,v,Q)}}function x(){for(let M=0;M<=t;M++)for(let y=0;y<=r;y++)c.x=M/t,c.y=y/r,f.push(c.x,c.y)}}copy(e){return super.copy(e),this.parameters=Object.assign({},e.parameters),this}toJSON(){let e=super.toJSON();return e.path=this.parameters.path.toJSON(),e}static fromJSON(e){return new n(new P1[e.path.type]().fromJSON(e.path),e.tubularSegments,e.radius,e.radialSegments,e.closed)}};function $r(n){let e={};for(let t in n){e[t]={};for(let i in n[t]){let r=n[t][i];if(d3(r))r.isRenderTargetTexture?(wt("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),e[t][i]=null):e[t][i]=r.clone();else if(Array.isArray(r))if(d3(r[0])){let s=[];for(let o=0,l=r.length;o<l;o++)s[o]=r[o].clone();e[t][i]=s}else e[t][i]=r.slice();else e[t][i]=r}}return e}function un(n){let e={};for(let t=0;t<n.length;t++){let i=$r(n[t]);for(let r in i)e[r]=i[r]}return e}function d3(n){return n&&(n.isColor||n.isMatrix3||n.isMatrix4||n.isVector2||n.isVector3||n.isVector4||n.isTexture||n.isQuaternion)}function v4(n){let e=[];for(let t=0;t<n.length;t++)e.push(n[t].clone());return e}function Q2(n){let e=n.getRenderTarget();return e===null?n.outputColorSpace:e.isXRRenderTarget===!0?e.texture.colorSpace:Wt.workingColorSpace}var ci={clone:$r,merge:un},g4=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,x4=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,Ye=class extends zi{constructor(e){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=g4,this.fragmentShader=x4,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,e!==void 0&&this.setValues(e)}copy(e){return super.copy(e),this.fragmentShader=e.fragmentShader,this.vertexShader=e.vertexShader,this.uniforms=$r(e.uniforms),this.uniformsGroups=v4(e.uniformsGroups),this.defines=Object.assign({},e.defines),this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this.fog=e.fog,this.lights=e.lights,this.clipping=e.clipping,this.extensions=Object.assign({},e.extensions),this.glslVersion=e.glslVersion,this.defaultAttributeValues=Object.assign({},e.defaultAttributeValues),this.index0AttributeName=e.index0AttributeName,this.uniformsNeedUpdate=e.uniformsNeedUpdate,this}toJSON(e){let t=super.toJSON(e);t.glslVersion=this.glslVersion,t.uniforms={};for(let r in this.uniforms){let o=this.uniforms[r].value;o&&o.isTexture?t.uniforms[r]={type:"t",value:o.toJSON(e).uuid}:o&&o.isColor?t.uniforms[r]={type:"c",value:o.getHex()}:o&&o.isVector2?t.uniforms[r]={type:"v2",value:o.toArray()}:o&&o.isVector3?t.uniforms[r]={type:"v3",value:o.toArray()}:o&&o.isVector4?t.uniforms[r]={type:"v4",value:o.toArray()}:o&&o.isMatrix3?t.uniforms[r]={type:"m3",value:o.toArray()}:o&&o.isMatrix4?t.uniforms[r]={type:"m4",value:o.toArray()}:t.uniforms[r]={value:o}}Object.keys(this.defines).length>0&&(t.defines=this.defines),t.vertexShader=this.vertexShader,t.fragmentShader=this.fragmentShader,t.lights=this.lights,t.clipping=this.clipping;let i={};for(let r in this.extensions)this.extensions[r]===!0&&(i[r]=!0);return Object.keys(i).length>0&&(t.extensions=i),t}fromJSON(e,t){if(super.fromJSON(e,t),e.uniforms!==void 0)for(let i in e.uniforms){let r=e.uniforms[i];switch(this.uniforms[i]={},r.type){case"t":this.uniforms[i].value=t[r.value]||null;break;case"c":this.uniforms[i].value=new Ve().setHex(r.value);break;case"v2":this.uniforms[i].value=new De().fromArray(r.value);break;case"v3":this.uniforms[i].value=new R().fromArray(r.value);break;case"v4":this.uniforms[i].value=new Ut().fromArray(r.value);break;case"m3":this.uniforms[i].value=new yt().fromArray(r.value);break;case"m4":this.uniforms[i].value=new Mt().fromArray(r.value);break;default:this.uniforms[i].value=r.value}}if(e.defines!==void 0&&(this.defines=e.defines),e.vertexShader!==void 0&&(this.vertexShader=e.vertexShader),e.fragmentShader!==void 0&&(this.fragmentShader=e.fragmentShader),e.glslVersion!==void 0&&(this.glslVersion=e.glslVersion),e.extensions!==void 0)for(let i in e.extensions)this.extensions[i]=e.extensions[i];return e.lights!==void 0&&(this.lights=e.lights),e.clipping!==void 0&&(this.clipping=e.clipping),this}},Ls=class extends Ye{constructor(e){super(e),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}};var I1=class extends zi{constructor(e){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=O3,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(e)}copy(e){return super.copy(e),this.depthPacking=e.depthPacking,this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this.wireframe=e.wireframe,this.wireframeLinewidth=e.wireframeLinewidth,this}},F1=class extends zi{constructor(e){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(e)}copy(e){return super.copy(e),this.map=e.map,this.alphaMap=e.alphaMap,this.displacementMap=e.displacementMap,this.displacementScale=e.displacementScale,this.displacementBias=e.displacementBias,this}};function gs(n,e){return!n||n.constructor===e?n:typeof e.BYTES_PER_ELEMENT=="number"?new e(n):Array.prototype.slice.call(n)}function c1(n){return n!==void 0&&n.inTangents!==void 0&&n.outTangents!==void 0}var ar=class{constructor(e,t,i,r){this.parameterPositions=e,this._cachedIndex=0,this.resultBuffer=r!==void 0?r:new t.constructor(i),this.sampleValues=t,this.valueSize=i,this.settings=null,this.DefaultSettings_={}}evaluate(e){let t=this.parameterPositions,i=this._cachedIndex,r=t[i],s=t[i-1];n:{e:{let o;t:{i:if(!(e<r)){for(let l=i+2;;){if(r===void 0){if(e<s)break i;return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}if(i===l)break;if(s=r,r=t[++i],e<r)break e}o=t.length;break t}if(!(e>=s)){let l=t[1];e<l&&(i=2,s=l);for(let a=i-2;;){if(s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(i===a)break;if(r=s,s=t[--i-1],e>=s)break e}o=i,i=0;break t}break n}for(;i<o;){let l=i+o>>>1;e<t[l]?o=l:i=l+1}if(r=t[i],s=t[i-1],s===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(r===void 0)return i=t.length,this._cachedIndex=i,this.copySampleValue_(i-1)}this._cachedIndex=i,this.intervalChanged_(i,s,r)}return this.interpolate_(i,s,e,r)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(e){let t=this.resultBuffer,i=this.sampleValues,r=this.valueSize,s=e*r;for(let o=0;o!==r;++o)t[o]=i[s+o];return t}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},D1=class extends ar{constructor(e,t,i,r){super(e,t,i,r),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:Ol,endingEnd:Ol}}intervalChanged_(e,t,i){let r=this.parameterPositions,s=e-2,o=e+1,l=r[s],a=r[o];if(l===void 0)switch(this.getSettings_().endingStart){case zl:s=e,l=2*t-i;break;case Vl:s=r.length-2,l=t+r[s]-r[s+1];break;default:s=e,l=i}if(a===void 0)switch(this.getSettings_().endingEnd){case zl:o=e,a=2*i-t;break;case Vl:o=1,a=i+r[1]-r[0];break;default:o=e-1,a=t}let c=(i-t)*.5,u=this.valueSize;this._weightPrev=c/(t-l),this._weightNext=c/(a-i),this._offsetPrev=s*u,this._offsetNext=o*u}interpolate_(e,t,i,r){let s=this.resultBuffer,o=this.sampleValues,l=this.valueSize,a=e*l,c=a-l,u=this._offsetPrev,d=this._offsetNext,h=this._weightPrev,f=this._weightNext,m=(i-t)/(r-t),E=m*m,g=E*m,p=-h*g+2*h*E-h*m,x=(1+h)*g+(-1.5-2*h)*E+(-.5+h)*m+1,M=(-1-f)*g+(1.5+f)*E+.5*m,y=f*g-f*E;for(let w=0;w!==l;++w)s[w]=p*o[u+w]+x*o[c+w]+M*o[a+w]+y*o[d+w];return s}},N1=class extends ar{constructor(e,t,i,r){super(e,t,i,r)}interpolate_(e,t,i,r){let s=this.resultBuffer,o=this.sampleValues,l=this.valueSize,a=e*l,c=a-l,u=(i-t)/(r-t),d=1-u;for(let h=0;h!==l;++h)s[h]=o[c+h]*d+o[a+h]*u;return s}},H1=class extends ar{constructor(e,t,i,r){super(e,t,i,r)}interpolate_(e){return this.copySampleValue_(e-1)}},U1=class extends ar{interpolate_(e,t,i,r){let s=this.resultBuffer,o=this.sampleValues,l=this.valueSize,a=e*l,c=a-l,u=this.inTangents,d=this.outTangents;if(!u||!d){let m=(i-t)/(r-t),E=1-m;for(let g=0;g!==l;++g)s[g]=o[c+g]*E+o[a+g]*m;return s}let h=l*2,f=e-1;for(let m=0;m!==l;++m){let E=o[c+m],g=o[a+m],p=f*h+m*2,x=d[p],M=d[p+1],y=e*h+m*2,w=u[y],b=u[y+1],v=Q4(i,t,x,w,r);s[m]=au(v,E,M,b,g)}return s}};function au(n,e,t,i,r){let s=1-n;return s*s*s*e+3*s*s*n*t+3*s*n*n*i+n*n*n*r}function y4(n,e,t,i,r){let s=1-n;return 3*s*s*(t-e)+6*s*n*(i-t)+3*n*n*(r-i)}function Q4(n,e,t,i,r){let s=(n-e)/(r-e);for(let o=0;o<8;o++){let l=au(s,e,t,i,r)-n;if(Math.abs(l)<1e-10)break;let a=y4(s,e,t,i,r);if(Math.abs(a)<1e-10)break;s=Math.max(0,Math.min(1,s-l/a))}return s}var Dn=class{constructor(e,t,i,r){if(e===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(t===void 0||t.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+e);this.name=e,this.times=gs(t,this.TimeBufferType),this.values=gs(i,this.ValueBufferType),this.setInterpolation(r||this.DefaultInterpolation)}static toJSON(e){let t=e.constructor,i;if(t.toJSON!==this.toJSON)i=t.toJSON(e);else{i={name:e.name,times:gs(e.times,Array),values:gs(e.values,Array)};let r=e.getInterpolation();r!==e.DefaultInterpolation&&(i.interpolation=r),c1(e.settings)&&(i.settings={inTangents:gs(e.settings.inTangents,Array),outTangents:gs(e.settings.outTangents,Array)})}return i.type=e.ValueTypeName,i}InterpolantFactoryMethodDiscrete(e){return new H1(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodLinear(e){return new N1(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodSmooth(e){return new D1(this.times,this.values,this.getValueSize(),e)}InterpolantFactoryMethodBezier(e){let t=new U1(this.times,this.values,this.getValueSize(),e);return this.settings&&(t.inTangents=this.settings.inTangents,t.outTangents=this.settings.outTangents),t}setInterpolation(e){let t;switch(e){case _o:t=this.InterpolantFactoryMethodDiscrete;break;case E1:t=this.InterpolantFactoryMethodLinear;break;case d1:t=this.InterpolantFactoryMethodSmooth;break;case kl:t=this.InterpolantFactoryMethodBezier;break}if(t===void 0){let i="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(e!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(i);return wt("KeyframeTrack:",i),this}return this.createInterpolant=t,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return _o;case this.InterpolantFactoryMethodLinear:return E1;case this.InterpolantFactoryMethodSmooth:return d1;case this.InterpolantFactoryMethodBezier:return kl}}getValueSize(){return this.values.length/this.times.length}shift(e){if(e!==0){let t=this.times;for(let i=0,r=t.length;i!==r;++i)t[i]+=e;c1(this.settings)&&(f3(this.settings.inTangents,e),f3(this.settings.outTangents,e))}return this}scale(e){if(e!==1){let t=this.times;for(let i=0,r=t.length;i!==r;++i)t[i]*=e;c1(this.settings)&&(p3(this.settings.inTangents,e),p3(this.settings.outTangents,e))}return this}trim(e,t){let i=this.times,r=i.length,s=0,o=r-1;for(;s!==r&&i[s]<e;)++s;for(;o!==-1&&i[o]>t;)--o;if(++o,s!==0||o!==r){s>=o&&(o=Math.max(o,1),s=o-1);let l=this.getValueSize();this.times=i.slice(s,o),this.values=this.values.slice(s*l,o*l)}return this}validate(){let e=!0,t=this.getValueSize();t-Math.floor(t)!==0&&(At("KeyframeTrack: Invalid value size in track.",this),e=!1);let i=this.times,r=this.values,s=i.length;s===0&&(At("KeyframeTrack: Track is empty.",this),e=!1);let o=null;for(let l=0;l!==s;l++){let a=i[l];if(typeof a=="number"&&isNaN(a)){At("KeyframeTrack: Time is not a valid number.",this,l,a),e=!1;break}if(o!==null&&o>a){At("KeyframeTrack: Out of order keys.",this,l,a,o),e=!1;break}o=a}if(r!==void 0&&lh(r))for(let l=0,a=r.length;l!==a;++l){let c=r[l];if(isNaN(c)){At("KeyframeTrack: Value is not a valid number.",this,l,c),e=!1;break}}return e}optimize(){let e=this.times.slice(),t=this.values.slice(),i=this.getValueSize(),r=this.getInterpolation()===d1,s=e.length-1,o=1;for(let l=1;l<s;++l){let a=!1,c=e[l],u=e[l+1];if(c!==u&&(l!==1||c!==e[0]))if(r)a=!0;else{let d=l*i,h=d-i,f=d+i;for(let m=0;m!==i;++m){let E=t[d+m];if(E!==t[h+m]||E!==t[f+m]){a=!0;break}}}if(a){if(l!==o){e[o]=e[l];let d=l*i,h=o*i;for(let f=0;f!==i;++f)t[h+f]=t[d+f]}++o}}if(s>0){e[o]=e[s];for(let l=s*i,a=o*i,c=0;c!==i;++c)t[a+c]=t[l+c];++o}return o!==e.length?(this.times=e.slice(0,o),this.values=t.slice(0,o*i)):(this.times=e,this.values=t),this}clone(){let e=this.times.slice(),t=this.values.slice(),i=this.constructor,r=new i(this.name,e,t);return r.createInterpolant=this.createInterpolant,c1(this.settings)&&(r.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),r}};function f3(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]+=e}function p3(n,e){for(let t=0,i=n.length;t!==i;t+=2)n[t]*=e}Dn.prototype.ValueTypeName="";Dn.prototype.TimeBufferType=Float32Array;Dn.prototype.ValueBufferType=Float32Array;Dn.prototype.DefaultInterpolation=E1;var lr=class extends Dn{constructor(e,t,i){super(e,t,i)}};lr.prototype.ValueTypeName="bool";lr.prototype.ValueBufferType=Array;lr.prototype.DefaultInterpolation=_o;lr.prototype.InterpolantFactoryMethodLinear=void 0;lr.prototype.InterpolantFactoryMethodSmooth=void 0;var B1=class extends Dn{constructor(e,t,i,r){super(e,t,i,r)}};B1.prototype.ValueTypeName="color";var k1=class extends Dn{constructor(e,t,i,r){super(e,t,i,r)}};k1.prototype.ValueTypeName="number";var O1=class extends ar{constructor(e,t,i,r){super(e,t,i,r)}interpolate_(e,t,i,r){let s=this.resultBuffer,o=this.sampleValues,l=this.valueSize,a=(i-t)/(r-t),c=e*l;for(let u=c+l;c!==u;c+=4)n0.slerpFlat(s,0,o,c-l,o,c,a);return s}},Xo=class extends Dn{constructor(e,t,i,r){super(e,t,i,r)}InterpolantFactoryMethodLinear(e){return new O1(this.times,this.values,this.getValueSize(),e)}};Xo.prototype.ValueTypeName="quaternion";Xo.prototype.InterpolantFactoryMethodSmooth=void 0;var cr=class extends Dn{constructor(e,t,i){super(e,t,i)}};cr.prototype.ValueTypeName="string";cr.prototype.ValueBufferType=Array;cr.prototype.DefaultInterpolation=_o;cr.prototype.InterpolantFactoryMethodLinear=void 0;cr.prototype.InterpolantFactoryMethodSmooth=void 0;var z1=class extends Dn{constructor(e,t,i,r){super(e,t,i,r)}};z1.prototype.ValueTypeName="vector";var Zl={enabled:!1,files:{},add:function(n,e){this.enabled!==!1&&(m3(n)||(this.files[n]=e))},get:function(n){if(this.enabled!==!1&&!m3(n))return this.files[n]},remove:function(n){delete this.files[n]},clear:function(){this.files={}}};function m3(n){try{let e=n.slice(n.indexOf(":")+1);return new URL(e).protocol==="blob:"}catch{return!1}}var V1=class{constructor(e,t,i){let r=this,s=!1,o=0,l=0,a,c=[];this.onStart=void 0,this.onLoad=e,this.onProgress=t,this.onError=i,this._abortController=null,this.itemStart=function(u){l++,s===!1&&r.onStart!==void 0&&r.onStart(u,o,l),s=!0},this.itemEnd=function(u){o++,r.onProgress!==void 0&&r.onProgress(u,o,l),o===l&&(s=!1,r.onLoad!==void 0&&r.onLoad())},this.itemError=function(u){r.onError!==void 0&&r.onError(u)},this.resolveURL=function(u){return u=u.normalize("NFC"),a?a(u):u},this.setURLModifier=function(u){return a=u,this},this.addHandler=function(u,d){return c.push(u,d),this},this.removeHandler=function(u){let d=c.indexOf(u);return d!==-1&&c.splice(d,2),this},this.getHandler=function(u){for(let d=0,h=c.length;d<h;d+=2){let f=c[d],m=c[d+1];if(f.global&&(f.lastIndex=0),f.test(u))return m}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},lu=new V1,Gr=class{constructor(e){this.manager=e!==void 0?e:lu,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(e,t){let i=this;return new Promise(function(r,s){i.load(e,r,t,s)})}parse(){}setCrossOrigin(e){return this.crossOrigin=e,this}setWithCredentials(e){return this.withCredentials=e,this}setPath(e){return this.path=e,this}setResourcePath(e){return this.resourcePath=e,this}setRequestHeader(e){return this.requestHeader=e,this}setPriority(e){return this.priority=e,this}setCache(e){return this.cache=e,this}abort(){return this}};Gr.DEFAULT_MATERIAL_NAME="__DEFAULT";var Bi={},Yl=class extends Error{constructor(e,t){super(e),this.response=t}},qo=class extends Gr{constructor(e){super(e),this.mimeType="",this.responseType="",this._abortController=new AbortController}load(e,t,i,r){e===void 0&&(e=""),this.path!==void 0&&(e=this.path+e),e=this.manager.resolveURL(e);let s=Zl.get(`file:${e}`);if(s!==void 0){this.manager.itemStart(e),setTimeout(()=>{t&&t(s),this.manager.itemEnd(e)},0);return}if(Bi[e]!==void 0){Bi[e].push({onLoad:t,onProgress:i,onError:r});return}Bi[e]=[],Bi[e].push({onLoad:t,onProgress:i,onError:r});let o=new Request(e,{headers:new Headers(this.requestHeader),credentials:this.withCredentials?"include":"same-origin",priority:this.priority,cache:this.cache,signal:typeof AbortSignal.any=="function"?AbortSignal.any([this._abortController.signal,this.manager.abortController.signal]):this._abortController.signal}),l=this.mimeType,a=this.responseType;fetch(o).then(c=>{if(c.status===200||c.status===0){if(c.status===0&&wt("FileLoader: HTTP Status 0 received."),typeof ReadableStream>"u"||c.body===void 0||c.body.getReader===void 0)return c;let u=Bi[e],d=c.body.getReader(),h=c.headers.get("X-File-Size")||c.headers.get("Content-Length"),f=h?parseInt(h):0,m=f!==0,E=0,g=new ReadableStream({start(p){x();function x(){d.read().then(({done:M,value:y})=>{if(M)p.close();else{E+=y.byteLength;let w=new ProgressEvent("progress",{lengthComputable:m,loaded:E,total:f});for(let b=0,v=u.length;b<v;b++){let Q=u[b];Q.onProgress&&Q.onProgress(w)}p.enqueue(y),x()}},M=>{p.error(M)})}}});return new Response(g)}else throw new Yl(`fetch for "${c.url}" responded with ${c.status}: ${c.statusText}`,c)}).then(c=>{switch(a){case"arraybuffer":return c.arrayBuffer();case"blob":return c.blob();case"document":return c.text().then(u=>new DOMParser().parseFromString(u,l));case"json":return c.json();default:if(l==="")return c.text();{let d=/charset="?([^;"\s]*)"?/i.exec(l),h=d&&d[1]?d[1].toLowerCase():void 0,f=new TextDecoder(h);return c.arrayBuffer().then(m=>f.decode(m))}}}).then(c=>{Zl.add(`file:${e}`,c);let u=Bi[e];delete Bi[e];for(let d=0,h=u.length;d<h;d++){let f=u[d];f.onLoad&&f.onLoad(c)}}).catch(c=>{let u=Bi[e];if(u===void 0)throw this.manager.itemError(e),c;delete Bi[e];for(let d=0,h=u.length;d<h;d++){let f=u[d];f.onError&&f.onError(c)}this.manager.itemError(e)}).finally(()=>{this.manager.itemEnd(e)}),this.manager.itemStart(e)}setResponseType(e){return this.responseType=e,this}setMimeType(e){return this.mimeType=e,this}abort(){return this._abortController.abort(),this._abortController=new AbortController,this}};var u1=new R,h1=new n0,vi=new R,Zo=class extends Qn{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new Mt,this.projectionMatrix=new Mt,this.projectionMatrixInverse=new Mt,this.coordinateSystem=qn,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(e,t){return super.copy(e,t),this.matrixWorldInverse.copy(e.matrixWorldInverse),this.projectionMatrix.copy(e.projectionMatrix),this.projectionMatrixInverse.copy(e.projectionMatrixInverse),this.coordinateSystem=e.coordinateSystem,this}getWorldDirection(e){return super.getWorldDirection(e).negate()}updateMatrixWorld(e){super.updateMatrixWorld(e),this.matrixWorld.decompose(u1,h1,vi),vi.x===1&&vi.y===1&&vi.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(u1,h1,vi.set(1,1,1)).invert()}updateWorldMatrix(e,t,i=!1){super.updateWorldMatrix(e,t,i),this.matrixWorld.decompose(u1,h1,vi),vi.x===1&&vi.y===1&&vi.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(u1,h1,vi.set(1,1,1)).invert()}clone(){return new this.constructor().copy(this)}},sr=new R,v3=new De,g3=new De,D0=class extends Zo{constructor(e=50,t=1,i=.1,r=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=e,this.zoom=1,this.near=i,this.far=r,this.focus=10,this.aspect=t,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.fov=e.fov,this.zoom=e.zoom,this.near=e.near,this.far=e.far,this.focus=e.focus,this.aspect=e.aspect,this.view=e.view===null?null:Object.assign({},e.view),this.filmGauge=e.filmGauge,this.filmOffset=e.filmOffset,this}setFocalLength(e){let t=.5*this.getFilmHeight()/e;this.fov=ws*2*Math.atan(t),this.updateProjectionMatrix()}getFocalLength(){let e=Math.tan(Eo*.5*this.fov);return .5*this.getFilmHeight()/e}getEffectiveFOV(){return ws*2*Math.atan(Math.tan(Eo*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(e,t,i){sr.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),t.set(sr.x,sr.y).multiplyScalar(-e/sr.z),sr.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),i.set(sr.x,sr.y).multiplyScalar(-e/sr.z)}getViewSize(e,t){return this.getViewBounds(e,v3,g3),t.subVectors(g3,v3)}setViewOffset(e,t,i,r,s,o){this.aspect=e/t,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=r,this.view.width=s,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=this.near,t=e*Math.tan(Eo*.5*this.fov)/this.zoom,i=2*t,r=this.aspect*i,s=-.5*r,o=this.view;if(this.view!==null&&this.view.enabled){let a=o.fullWidth,c=o.fullHeight;s+=o.offsetX*r/a,t-=o.offsetY*i/c,r*=o.width/a,i*=o.height/c}let l=this.filmOffset;l!==0&&(s+=e*l/this.getFilmWidth()),this.projectionMatrix.makePerspective(s,s+r,t,t-i,e,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.fov=this.fov,t.object.zoom=this.zoom,t.object.near=this.near,t.object.far=this.far,t.object.focus=this.focus,t.object.aspect=this.aspect,this.view!==null&&(t.object.view=Object.assign({},this.view)),t.object.filmGauge=this.filmGauge,t.object.filmOffset=this.filmOffset,t}};var Nn=class extends Zo{constructor(e=-1,t=1,i=1,r=-1,s=.1,o=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=e,this.right=t,this.top=i,this.bottom=r,this.near=s,this.far=o,this.updateProjectionMatrix()}copy(e,t){return super.copy(e,t),this.left=e.left,this.right=e.right,this.top=e.top,this.bottom=e.bottom,this.near=e.near,this.far=e.far,this.zoom=e.zoom,this.view=e.view===null?null:Object.assign({},e.view),this}setViewOffset(e,t,i,r,s,o){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=e,this.view.fullHeight=t,this.view.offsetX=i,this.view.offsetY=r,this.view.width=s,this.view.height=o,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let e=(this.right-this.left)/(2*this.zoom),t=(this.top-this.bottom)/(2*this.zoom),i=(this.right+this.left)/2,r=(this.top+this.bottom)/2,s=i-e,o=i+e,l=r+t,a=r-t;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,u=(this.top-this.bottom)/this.view.fullHeight/this.zoom;s+=c*this.view.offsetX,o=s+c*this.view.width,l-=u*this.view.offsetY,a=l-u*this.view.height}this.projectionMatrix.makeOrthographic(s,o,l,a,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(e){let t=super.toJSON(e);return t.object.zoom=this.zoom,t.object.left=this.left,t.object.right=this.right,t.object.top=this.top,t.object.bottom=this.bottom,t.object.near=this.near,t.object.far=this.far,this.view!==null&&(t.object.view=Object.assign({},this.view)),t}};var Yo=class extends ct{constructor(){super(),this.isInstancedBufferGeometry=!0,this.type="InstancedBufferGeometry",this.instanceCount=1/0}copy(e){return super.copy(e),this.instanceCount=e.instanceCount,this}toJSON(){let e=super.toJSON();return e.instanceCount=this.instanceCount,e.isInstancedBufferGeometry=!0,e}};var xs=-90,ys=1,Is=class extends Qn{constructor(e,t,i){super(),this.type="CubeCamera",this.renderTarget=i,this.coordinateSystem=null,this.activeMipmapLevel=0;let r=new D0(xs,ys,e,t);r.layers=this.layers,this.add(r);let s=new D0(xs,ys,e,t);s.layers=this.layers,this.add(s);let o=new D0(xs,ys,e,t);o.layers=this.layers,this.add(o);let l=new D0(xs,ys,e,t);l.layers=this.layers,this.add(l);let a=new D0(xs,ys,e,t);a.layers=this.layers,this.add(a);let c=new D0(xs,ys,e,t);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let e=this.coordinateSystem,t=this.children.concat(),[i,r,s,o,l,a]=t;for(let c of t)this.remove(c);if(e===qn)i.up.set(0,1,0),i.lookAt(1,0,0),r.up.set(0,1,0),r.lookAt(-1,0,0),s.up.set(0,0,-1),s.lookAt(0,1,0),o.up.set(0,0,1),o.lookAt(0,-1,0),l.up.set(0,1,0),l.lookAt(0,0,1),a.up.set(0,1,0),a.lookAt(0,0,-1);else if(e===Ao)i.up.set(0,-1,0),i.lookAt(-1,0,0),r.up.set(0,-1,0),r.lookAt(1,0,0),s.up.set(0,0,1),s.lookAt(0,1,0),o.up.set(0,0,-1),o.lookAt(0,-1,0),l.up.set(0,-1,0),l.lookAt(0,0,1),a.up.set(0,-1,0),a.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+e);for(let c of t)this.add(c),c.updateMatrixWorld()}update(e,t){this.parent===null&&this.updateMatrixWorld();let{renderTarget:i,activeMipmapLevel:r}=this;this.coordinateSystem!==e.coordinateSystem&&(this.coordinateSystem=e.coordinateSystem,this.updateCoordinateSystem());let[s,o,l,a,c,u]=this.children,d=e.getRenderTarget(),h=e.getActiveCubeFace(),f=e.getActiveMipmapLevel(),m=e.xr.enabled;e.xr.enabled=!1;let E=i.texture.mipmapsAutoUpdate;i.texture.mipmapsAutoUpdate=!1;let g=!1;e.isWebGLRenderer===!0?g=e.state.buffers.depth.getReversed():g=e.reversedDepthBuffer,e.setRenderTarget(i,0,r),g&&e.autoClear===!1&&e.clearDepth(),e.render(t,s),e.setRenderTarget(i,1,r),g&&e.autoClear===!1&&e.clearDepth(),e.render(t,o),e.setRenderTarget(i,2,r),g&&e.autoClear===!1&&e.clearDepth(),e.render(t,l),e.setRenderTarget(i,3,r),g&&e.autoClear===!1&&e.clearDepth(),e.render(t,a),e.setRenderTarget(i,4,r),g&&e.autoClear===!1&&e.clearDepth(),e.render(t,c),i.texture.mipmapsAutoUpdate=E,e.setRenderTarget(i,5,r),g&&e.autoClear===!1&&e.clearDepth(),e.render(t,u),e.setRenderTarget(d,h,f),e.xr.enabled=m,i.texture.needsPMREMUpdate=!0}},G1=class extends D0{constructor(e=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=e,this.perCameraFrustumCulled=!1}},$o=class{constructor(){this._previousTime=0,this._currentTime=0,this._startTime=performance.now(),this._delta=0,this._elapsed=0,this._timescale=1,this._document=null,this._pageVisibilityHandler=null}connect(e){this._document=e,e.hidden!==void 0&&(this._pageVisibilityHandler=E4.bind(this),e.addEventListener("visibilitychange",this._pageVisibilityHandler,!1))}disconnect(){this._pageVisibilityHandler!==null&&(this._document.removeEventListener("visibilitychange",this._pageVisibilityHandler),this._pageVisibilityHandler=null),this._document=null}getDelta(){return this._delta/1e3}getElapsed(){return this._elapsed/1e3}getTimescale(){return this._timescale}setTimescale(e){return this._timescale=e,this}reset(){return this._currentTime=performance.now()-this._startTime,this}dispose(){this.disconnect()}update(e){return this._pageVisibilityHandler!==null&&this._document.hidden===!0?this._delta=0:(this._previousTime=this._currentTime,this._currentTime=(e!==void 0?e:performance.now())-this._startTime,this._delta=(this._currentTime-this._previousTime)*this._timescale,this._elapsed+=this._delta),this}};function E4(){this._document.hidden===!1&&this.reset()}var E2="\\[\\]\\.:\\/",M4=new RegExp("["+E2+"]","g"),M2="[^"+E2+"]",b4="[^"+E2.replace("\\.","")+"]",w4=/((?:WC+[\/:])*)/.source.replace("WC",M2),_4=/(WCOD+)?/.source.replace("WCOD",b4),S4=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",M2),T4=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",M2),A4=new RegExp("^"+w4+_4+S4+T4+"$"),R4=["material","materials","bones","map"],$l=class{constructor(e,t,i){let r=i||E0.parseTrackName(t);this._targetGroup=e,this._bindings=e.subscribe_(t,r)}getValue(e,t){this.bind();let i=this._targetGroup.nCachedObjects_,r=this._bindings[i];r!==void 0&&r.getValue(e,t)}setValue(e,t){let i=this._bindings;for(let r=this._targetGroup.nCachedObjects_,s=i.length;r!==s;++r)i[r].setValue(e,t)}bind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].bind()}unbind(){let e=this._bindings;for(let t=this._targetGroup.nCachedObjects_,i=e.length;t!==i;++t)e[t].unbind()}},E0=class n{constructor(e,t,i){this.path=t,this.parsedPath=i||n.parseTrackName(t),this.node=n.findNode(e,this.parsedPath.nodeName),this.rootNode=e,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(e,t,i){return e&&e.isAnimationObjectGroup?new n.Composite(e,t,i):new n(e,t,i)}static sanitizeNodeName(e){return e.replace(/\s/g,"_").replace(M4,"")}static parseTrackName(e){let t=A4.exec(e);if(t===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+e);let i={nodeName:t[2],objectName:t[3],objectIndex:t[4],propertyName:t[5],propertyIndex:t[6]},r=i.nodeName&&i.nodeName.lastIndexOf(".");if(r!==void 0&&r!==-1){let s=i.nodeName.substring(r+1);R4.indexOf(s)!==-1&&(i.nodeName=i.nodeName.substring(0,r),i.objectName=s)}if(i.propertyName===null||i.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+e);return i}static findNode(e,t){if(t===void 0||t===""||t==="."||t===-1||t===e.name||t===e.uuid)return e;if(e.skeleton){let i=e.skeleton.getBoneByName(t);if(i!==void 0)return i}if(e.children){let i=function(s){for(let o=0;o<s.length;o++){let l=s[o];if(l.name===t||l.uuid===t)return l;let a=i(l.children);if(a)return a}return null},r=i(e.children);if(r)return r}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(e,t){e[t]=this.targetObject[this.propertyName]}_getValue_array(e,t){let i=this.resolvedProperty;for(let r=0,s=i.length;r!==s;++r)e[t++]=i[r]}_getValue_arrayElement(e,t){e[t]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(e,t){this.resolvedProperty.toArray(e,t)}_setValue_direct(e,t){this.targetObject[this.propertyName]=e[t]}_setValue_direct_setNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(e,t){this.targetObject[this.propertyName]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(e,t){let i=this.resolvedProperty;for(let r=0,s=i.length;r!==s;++r)i[r]=e[t++]}_setValue_array_setNeedsUpdate(e,t){let i=this.resolvedProperty;for(let r=0,s=i.length;r!==s;++r)i[r]=e[t++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(e,t){let i=this.resolvedProperty;for(let r=0,s=i.length;r!==s;++r)i[r]=e[t++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(e,t){this.resolvedProperty[this.propertyIndex]=e[t]}_setValue_arrayElement_setNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty[this.propertyIndex]=e[t],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(e,t){this.resolvedProperty.fromArray(e,t)}_setValue_fromArray_setNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(e,t){this.resolvedProperty.fromArray(e,t),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(e,t){this.bind(),this.getValue(e,t)}_setValue_unbound(e,t){this.bind(),this.setValue(e,t)}bind(){let e=this.node,t=this.parsedPath,i=t.objectName,r=t.propertyName,s=t.propertyIndex;if(e||(e=n.findNode(this.rootNode,t.nodeName),this.node=e),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!e){wt("PropertyBinding: No target node found for track: "+this.path+".");return}if(i){let c=t.objectIndex;switch(i){case"materials":if(!e.material){At("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.materials){At("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}e=e.material.materials;break;case"bones":if(!e.skeleton){At("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}e=e.skeleton.bones;for(let u=0;u<e.length;u++)if(e[u].name===c){c=u;break}break;case"map":if("map"in e){e=e.map;break}if(!e.material){At("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!e.material.map){At("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}e=e.material.map;break;default:if(e[i]===void 0){At("PropertyBinding: Can not bind to objectName of node undefined.",this);return}e=e[i]}if(c!==void 0){if(e[c]===void 0){At("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,e);return}e=e[c]}}let o=e[r];if(o===void 0){let c=t.nodeName;At("PropertyBinding: Trying to update property for track: "+c+"."+r+" but it wasn't found.",e);return}let l=this.Versioning.None;this.targetObject=e,e.isMaterial===!0?l=this.Versioning.NeedsUpdate:e.isObject3D===!0&&(l=this.Versioning.MatrixWorldNeedsUpdate);let a=this.BindingType.Direct;if(s!==void 0){if(r==="morphTargetInfluences"){if(!e.geometry){At("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!e.geometry.morphAttributes){At("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}e.morphTargetDictionary[s]!==void 0&&(s=e.morphTargetDictionary[s])}a=this.BindingType.ArrayElement,this.resolvedProperty=o,this.propertyIndex=s}else o.fromArray!==void 0&&o.toArray!==void 0?(a=this.BindingType.HasFromToArray,this.resolvedProperty=o):Array.isArray(o)?(a=this.BindingType.EntireArray,this.resolvedProperty=o):this.propertyName=r;this.getValue=this.GetterByBindingType[a],this.setValue=this.SetterByBindingTypeAndVersioning[a][l]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};E0.Composite=$l;E0.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};E0.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};E0.prototype.GetterByBindingType=[E0.prototype._getValue_direct,E0.prototype._getValue_array,E0.prototype._getValue_arrayElement,E0.prototype._getValue_toArray];E0.prototype.SetterByBindingTypeAndVersioning=[[E0.prototype._setValue_direct,E0.prototype._setValue_direct_setNeedsUpdate,E0.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[E0.prototype._setValue_array,E0.prototype._setValue_array_setNeedsUpdate,E0.prototype._setValue_array_setMatrixWorldNeedsUpdate],[E0.prototype._setValue_arrayElement,E0.prototype._setValue_arrayElement_setNeedsUpdate,E0.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[E0.prototype._setValue_fromArray,E0.prototype._setValue_fromArray_setNeedsUpdate,E0.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var bx=new Float32Array(1);var A2=class A2{constructor(e,t,i,r){this.elements=[1,0,0,1],e!==void 0&&this.set(e,t,i,r)}identity(){return this.set(1,0,0,1),this}fromArray(e,t=0){for(let i=0;i<4;i++)this.elements[i]=e[i+t];return this}set(e,t,i,r){let s=this.elements;return s[0]=e,s[2]=t,s[1]=i,s[3]=r,this}};A2.prototype.isMatrix2=!0;var Kl=A2,x3=new De,Fs=class{constructor(e=new De(1/0,1/0),t=new De(-1/0,-1/0)){this.isBox2=!0,this.min=e,this.max=t}set(e,t){return this.min.copy(e),this.max.copy(t),this}setFromPoints(e){this.makeEmpty();for(let t=0,i=e.length;t<i;t++)this.expandByPoint(e[t]);return this}setFromCenterAndSize(e,t){let i=x3.copy(t).multiplyScalar(.5);return this.min.copy(e).sub(i),this.max.copy(e).add(i),this}clone(){return new this.constructor().copy(this)}copy(e){return this.min.copy(e.min),this.max.copy(e.max),this}makeEmpty(){return this.min.x=this.min.y=1/0,this.max.x=this.max.y=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y}getCenter(e){return this.isEmpty()?e.set(0,0):e.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(e){return this.isEmpty()?e.set(0,0):e.subVectors(this.max,this.min)}expandByPoint(e){return this.min.min(e),this.max.max(e),this}expandByVector(e){return this.min.sub(e),this.max.add(e),this}expandByScalar(e){return this.min.addScalar(-e),this.max.addScalar(e),this}containsPoint(e){return e.x>=this.min.x&&e.x<=this.max.x&&e.y>=this.min.y&&e.y<=this.max.y}containsBox(e){return this.min.x<=e.min.x&&e.max.x<=this.max.x&&this.min.y<=e.min.y&&e.max.y<=this.max.y}getParameter(e,t){return t.set((e.x-this.min.x)/(this.max.x-this.min.x),(e.y-this.min.y)/(this.max.y-this.min.y))}intersectsBox(e){return e.max.x>=this.min.x&&e.min.x<=this.max.x&&e.max.y>=this.min.y&&e.min.y<=this.max.y}clampPoint(e,t){return t.copy(e).clamp(this.min,this.max)}distanceToPoint(e){return this.clampPoint(e,x3).distanceTo(e)}intersect(e){return this.min.max(e.min),this.max.min(e.max),this.isEmpty()&&this.makeEmpty(),this}union(e){return this.min.min(e.min),this.max.max(e.max),this}translate(e){return this.min.add(e),this.max.add(e),this}equals(e){return e.min.equals(this.min)&&e.max.equals(this.max)}};var oi=class{constructor(){this.type="ShapePath",this.color=new Ve,this.subPaths=[],this.currentPath=null,this.userData={}}moveTo(e,t){return this.currentPath=new cn,this.subPaths.push(this.currentPath),this.currentPath.moveTo(e,t),this}lineTo(e,t){return this.currentPath.lineTo(e,t),this}quadraticCurveTo(e,t,i,r){return this.currentPath.quadraticCurveTo(e,t,i,r),this}bezierCurveTo(e,t,i,r,s,o){return this.currentPath.bezierCurveTo(e,t,i,r,s,o),this}splineThru(e){return this.currentPath.splineThru(e),this}toShapes(){function e(a,c){let u=!1,d=c.length;for(let h=0,f=d-1;h<d;f=h++){let m=c[h],E=c[f];m.y>a.y!=E.y>a.y&&a.x<(E.x-m.x)*(a.y-m.y)/(E.y-m.y)+m.x&&(u=!u)}return u}function t(a,c){let u=c.getCenter(new De);if(e(u,a))return u;let d=u.y,h=[],f=a.length;for(let m=0;m<f;m++){let E=a[m],g=a[(m+1)%f];if(E.y>d!=g.y>d){let p=E.x+(d-E.y)*(g.x-E.x)/(g.y-E.y);h.push(p)}}return h.length>1&&(h.sort((m,E)=>m-E),u.x=(h[0]+h[1])/2),u}let i=this.userData.style&&this.userData.style.fillRule||"nonzero";i!=="nonzero"&&i!=="evenodd"&&(wt('Fill-rule "'+i+'" is not supported, falling back to "nonzero".'),i="nonzero");let r=i==="nonzero"?(a=>a!==0):(a=>(a&1)!==0),s=[];for(let a of this.subPaths){let c=a.getPoints();if(c.length<3)continue;let u=In.area(c);if(u===0)continue;let d=new Fs;for(let h=0;h<c.length;h++)d.expandByPoint(c[h]);s.push({subPath:a,points:c,boundingBox:d,interiorPoint:t(c,d),absArea:Math.abs(u),winding:u<0?-1:1,container:null,exclude:!1,role:null})}s.sort((a,c)=>c.absArea-a.absArea);for(let a=0;a<s.length;a++){let c=s[a],u=0;for(let d=a-1;d>=0;d--){let h=s[d];if(h.boundingBox.containsBox(c.boundingBox)&&e(c.interiorPoint,h.points)){c.container=h.exclude?h.container:h,u=h.winding,c.winding+=u;break}}r(c.winding)===r(u)&&(c.exclude=!0)}for(let a of s)a.exclude||(a.role=a.container===null||a.container.role==="hole"?"outer":"hole");let o=[],l=new Map;for(let a of s){if(a.exclude||a.role!=="outer")continue;let c=new H0;c.curves=a.subPath.curves,o.push(c),l.set(a,c)}for(let a of s){if(a.exclude||a.role!=="hole")continue;let c=l.get(a.container);if(!c)continue;let u=new cn;u.curves=a.subPath.curves,c.holes.push(u)}return o}};function b2(n,e,t,i){let r=C4(i);switch(t){case l2:return n*e;case J1:return n*e/r.components*r.byteLength;case j1:return n*e/r.components*r.byteLength;case ur:return n*e*2/r.components*r.byteLength;case e5:return n*e*2/r.components*r.byteLength;case c2:return n*e*3/r.components*r.byteLength;case Bn:return n*e*4/r.components*r.byteLength;case t5:return n*e*4/r.components*r.byteLength;case ra:case sa:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case oa:case aa:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case i5:case s5:return Math.max(n,16)*Math.max(e,8)/4;case n5:case r5:return Math.max(n,8)*Math.max(e,8)/2;case o5:case a5:case c5:case u5:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*8;case l5:case la:case h5:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case d5:return Math.floor((n+3)/4)*Math.floor((e+3)/4)*16;case f5:return Math.floor((n+4)/5)*Math.floor((e+3)/4)*16;case p5:return Math.floor((n+4)/5)*Math.floor((e+4)/5)*16;case m5:return Math.floor((n+5)/6)*Math.floor((e+4)/5)*16;case v5:return Math.floor((n+5)/6)*Math.floor((e+5)/6)*16;case g5:return Math.floor((n+7)/8)*Math.floor((e+4)/5)*16;case x5:return Math.floor((n+7)/8)*Math.floor((e+5)/6)*16;case y5:return Math.floor((n+7)/8)*Math.floor((e+7)/8)*16;case Q5:return Math.floor((n+9)/10)*Math.floor((e+4)/5)*16;case E5:return Math.floor((n+9)/10)*Math.floor((e+5)/6)*16;case M5:return Math.floor((n+9)/10)*Math.floor((e+7)/8)*16;case b5:return Math.floor((n+9)/10)*Math.floor((e+9)/10)*16;case w5:return Math.floor((n+11)/12)*Math.floor((e+9)/10)*16;case _5:return Math.floor((n+11)/12)*Math.floor((e+11)/12)*16;case S5:case T5:case A5:return Math.ceil(n/4)*Math.ceil(e/4)*16;case R5:case C5:return Math.ceil(n/4)*Math.ceil(e/4)*8;case ca:case P5:return Math.ceil(n/4)*Math.ceil(e/4)*16}throw new Error(`Unable to determine texture byte length for ${t} format.`)}function C4(n){switch(n){case Un:case r2:return{byteLength:1,components:1};case Us:case s2:case o0:return{byteLength:2,components:1};case $1:case K1:return{byteLength:2,components:4};case li:case Y1:case $n:return{byteLength:4,components:1};case o2:case a2:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${n}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"187"}}));typeof window<"u"&&(window.__THREE__?wt("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="187");function Cu(){let n=null,e=!1,t=null,i=null;function r(s,o){i=n.requestAnimationFrame(r),t(s,o)}return{start:function(){e!==!0&&t!==null&&n!==null&&(i=n.requestAnimationFrame(r),e=!0)},stop:function(){n!==null&&n.cancelAnimationFrame(i),e=!1},setAnimationLoop:function(s){t=s},setContext:function(s){n=s}}}function H4(n){let e=new WeakMap;function t(l,a){let c=l.array,u=l.usage,d=c.byteLength,h=n.createBuffer();n.bindBuffer(a,h),n.bufferData(a,c,u),l.onUploadCallback();let f;if(c instanceof Float32Array)f=n.FLOAT;else if(typeof Float16Array<"u"&&c instanceof Float16Array)f=n.HALF_FLOAT;else if(c instanceof Uint16Array)l.isFloat16BufferAttribute?f=n.HALF_FLOAT:f=n.UNSIGNED_SHORT;else if(c instanceof Int16Array)f=n.SHORT;else if(c instanceof Uint32Array)f=n.UNSIGNED_INT;else if(c instanceof Int32Array)f=n.INT;else if(c instanceof Int8Array)f=n.BYTE;else if(c instanceof Uint8Array)f=n.UNSIGNED_BYTE;else if(c instanceof Uint8ClampedArray)f=n.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+c);return{buffer:h,type:f,bytesPerElement:c.BYTES_PER_ELEMENT,version:l.version,size:d}}function i(l,a,c){let u=a.array,d=a.updateRanges;if(n.bindBuffer(c,l),d.length===0)n.bufferSubData(c,0,u);else{d.sort((f,m)=>f.start-m.start);let h=0;for(let f=1;f<d.length;f++){let m=d[h],E=d[f];E.start<=m.start+m.count+1?m.count=Math.max(m.count,E.start+E.count-m.start):(++h,d[h]=E)}d.length=h+1;for(let f=0,m=d.length;f<m;f++){let E=d[f];n.bufferSubData(c,E.start*u.BYTES_PER_ELEMENT,u,E.start,E.count)}a.clearUpdateRanges()}a.onUploadCallback()}function r(l){return l.isInterleavedBufferAttribute&&(l=l.data),e.get(l)}function s(l){l.isInterleavedBufferAttribute&&(l=l.data);let a=e.get(l);a&&(n.deleteBuffer(a.buffer),e.delete(l))}function o(l,a){if(l.isInterleavedBufferAttribute&&(l=l.data),l.isGLBufferAttribute){let u=e.get(l);(!u||u.version<l.version)&&e.set(l,{buffer:l.buffer,type:l.type,bytesPerElement:l.elementSize,version:l.version});return}let c=e.get(l);if(c===void 0)e.set(l,t(l,a));else if(c.version<l.version){if(c.size!==l.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");i(c.buffer,l,a),c.version=l.version}}return{get:r,remove:s,update:o}}var U4=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,B4=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,k4=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,O4=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,z4=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,V4=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,G4=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT )
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN )
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,W4=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,X4=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,q4=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,Z4=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,Y4=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,$4=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,K4=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,J4=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,j4=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,ed=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,td=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,nd=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,id=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,rd=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,sd=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,od=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,ad=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,ld=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,cd=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,ud=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,hd=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,dd=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,fd="gl_FragColor = linearToOutputTexel( gl_FragColor );",pd=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,md=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,vd=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,gd=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,xd=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS

		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,yd=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,Qd=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Ed=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Md=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,bd=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,wd=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,_d=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Sd=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Td=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,Ad=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif
#include <lightprobes_pars_fragment>`,Rd=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					vec3 bentNormal = cross( bitangent, viewDir );
					bentNormal = normalize( cross( bentNormal, bitangent ) );
					bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
					return getIBLRetroRadiance( viewDir, bentNormal, roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,Cd=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Pd=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Ld=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Id=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,Fd=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,Dd=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = texture2D( ltc_1, uvClearcoat );
			vec4 t2Clearcoat = texture2D( ltc_2, uvClearcoat );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN

		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );

		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );

		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );

		irradiance *= sheenEnergyComp;

	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuse = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness ) * ( 1.0 - totalScatteringDielectric );
	#else
		vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	#endif
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,Nd=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,Hd=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Ud=`#if defined( RE_IndirectDiffuse )
	#if defined( LAMBERT ) || defined( PHONG )
		irradiance += iblIrradiance;
	#endif
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Bd=`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5;
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = texture( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ) );
	vec4 s1 = texture( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ) );
	vec4 s2 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s3 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s4 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s5 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ) );
	vec4 s6 = texture( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ) );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,kd=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,Od=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,zd=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,Vd=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,Gd=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,Wd=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,Xd=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,qd=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,Zd=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,Yd=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,$d=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,Kd=`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,Jd=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,jd=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,ef=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,tf=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,nf=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,rf=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,sf=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,of=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,af=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,lf=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,cf=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,uf=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,hf=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,df=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,ff=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER

		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {

	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,pf=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,mf=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,vf=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,gf=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,xf=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,yf=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,Qf=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif

				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,Ef=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,Mf=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,bf=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,wf=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,_f=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,Sf=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,Tf=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,Af=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Rf=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,Cf=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Pf=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,Lf=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,If=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,Ff=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Df=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Nf=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,Hf=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,Uf=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,Bf=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,kf=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Of=`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec4 texColor = textureCube( envMap, backgroundRotation * vWorldDirection );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,zf=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Vf=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,Gf=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,Wf=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,Xf=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,qf=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,Zf=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,Yf=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,$f=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Kf=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Jf=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,jf=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,e7=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,t7=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,n7=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,i7=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,r7=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,s7=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,o7=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,a7=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,l7=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,c7=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN

		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;

	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,u7=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,h7=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,d7=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,f7=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,p7=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,m7=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,v7=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,g7=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Bt={alphahash_fragment:U4,alphahash_pars_fragment:B4,alphamap_fragment:k4,alphamap_pars_fragment:O4,alphatest_fragment:z4,alphatest_pars_fragment:V4,aomap_fragment:G4,aomap_pars_fragment:W4,batching_pars_vertex:X4,batching_vertex:q4,begin_vertex:Z4,beginnormal_vertex:Y4,bsdfs:$4,iridescence_fragment:K4,bumpmap_pars_fragment:J4,clipping_planes_fragment:j4,clipping_planes_pars_fragment:ed,clipping_planes_pars_vertex:td,clipping_planes_vertex:nd,color_fragment:id,color_pars_fragment:rd,color_pars_vertex:sd,color_vertex:od,common:ad,defaultnormal_vertex:ld,displacementmap_pars_vertex:cd,displacementmap_vertex:ud,emissivemap_fragment:hd,emissivemap_pars_fragment:dd,colorspace_fragment:fd,colorspace_pars_fragment:pd,envmap_fragment:md,envmap_common_pars_fragment:vd,envmap_pars_fragment:gd,envmap_pars_vertex:xd,envmap_physical_pars_fragment:Rd,envmap_vertex:yd,fog_vertex:Qd,fog_pars_vertex:Ed,fog_fragment:Md,fog_pars_fragment:bd,gradientmap_pars_fragment:wd,lightmap_pars_fragment:_d,lights_lambert_fragment:Sd,lights_lambert_pars_fragment:Td,lights_pars_begin:Ad,lights_toon_fragment:Cd,lights_toon_pars_fragment:Pd,lights_phong_fragment:Ld,lights_phong_pars_fragment:Id,lights_physical_fragment:Fd,lights_physical_pars_fragment:Dd,lights_fragment_begin:Nd,lights_fragment_maps:Hd,lights_fragment_end:Ud,lightprobes_pars_fragment:Bd,logdepthbuf_fragment:kd,logdepthbuf_pars_fragment:Od,logdepthbuf_pars_vertex:zd,logdepthbuf_vertex:Vd,map_fragment:Gd,map_pars_fragment:Wd,map_particle_fragment:Xd,map_particle_pars_fragment:qd,metalnessmap_fragment:Zd,metalnessmap_pars_fragment:Yd,morphinstance_vertex:$d,morphcolor_vertex:Kd,morphnormal_vertex:Jd,morphtarget_pars_vertex:jd,morphtarget_vertex:ef,normal_fragment_begin:tf,normal_fragment_maps:nf,normal_pars_fragment:rf,normal_pars_vertex:sf,normal_vertex:of,normalmap_pars_fragment:af,clearcoat_normal_fragment_begin:lf,clearcoat_normal_fragment_maps:cf,clearcoat_pars_fragment:uf,iridescence_pars_fragment:hf,opaque_fragment:df,packing:ff,premultiplied_alpha_fragment:pf,project_vertex:mf,dithering_fragment:vf,dithering_pars_fragment:gf,roughnessmap_fragment:xf,roughnessmap_pars_fragment:yf,shadowmap_pars_fragment:Qf,shadowmap_pars_vertex:Ef,shadowmap_vertex:Mf,shadowmask_pars_fragment:bf,skinbase_vertex:wf,skinning_pars_vertex:_f,skinning_vertex:Sf,skinnormal_vertex:Tf,specularmap_fragment:Af,specularmap_pars_fragment:Rf,tonemapping_fragment:Cf,tonemapping_pars_fragment:Pf,transmission_fragment:Lf,transmission_pars_fragment:If,uv_pars_fragment:Ff,uv_pars_vertex:Df,uv_vertex:Nf,worldpos_vertex:Hf,background_vert:Uf,background_frag:Bf,backgroundCube_vert:kf,backgroundCube_frag:Of,cube_vert:zf,cube_frag:Vf,depth_vert:Gf,depth_frag:Wf,distance_vert:Xf,distance_frag:qf,equirect_vert:Zf,equirect_frag:Yf,linedashed_vert:$f,linedashed_frag:Kf,meshbasic_vert:Jf,meshbasic_frag:jf,meshlambert_vert:e7,meshlambert_frag:t7,meshmatcap_vert:n7,meshmatcap_frag:i7,meshnormal_vert:r7,meshnormal_frag:s7,meshphong_vert:o7,meshphong_frag:a7,meshphysical_vert:l7,meshphysical_frag:c7,meshtoon_vert:u7,meshtoon_frag:h7,points_vert:d7,points_frag:f7,shadow_vert:p7,shadow_frag:m7,sprite_vert:v7,sprite_frag:g7},at={common:{diffuse:{value:new Ve(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new yt},alphaMap:{value:null},alphaMapTransform:{value:new yt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new yt}},envmap:{envMap:{value:null},envMapRotation:{value:new yt},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new yt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new yt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new yt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new yt},normalScale:{value:new De(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new yt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new yt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new yt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new yt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new Ve(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]}},points:{diffuse:{value:new Ve(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new yt},alphaTest:{value:0},uvTransform:{value:new yt}},sprite:{diffuse:{value:new Ve(16777215)},opacity:{value:1},center:{value:new De(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new yt},alphaMap:{value:null},alphaMapTransform:{value:new yt},alphaTest:{value:0}}},bi={basic:{uniforms:un([at.common,at.specularmap,at.envmap,at.aomap,at.lightmap,at.fog]),vertexShader:Bt.meshbasic_vert,fragmentShader:Bt.meshbasic_frag},lambert:{uniforms:un([at.common,at.specularmap,at.envmap,at.aomap,at.lightmap,at.emissivemap,at.bumpmap,at.normalmap,at.displacementmap,at.fog,at.lights,{emissive:{value:new Ve(0)},envMapIntensity:{value:1}}]),vertexShader:Bt.meshlambert_vert,fragmentShader:Bt.meshlambert_frag},phong:{uniforms:un([at.common,at.specularmap,at.envmap,at.aomap,at.lightmap,at.emissivemap,at.bumpmap,at.normalmap,at.displacementmap,at.fog,at.lights,{emissive:{value:new Ve(0)},specular:{value:new Ve(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:Bt.meshphong_vert,fragmentShader:Bt.meshphong_frag},standard:{uniforms:un([at.common,at.envmap,at.aomap,at.lightmap,at.emissivemap,at.bumpmap,at.normalmap,at.displacementmap,at.roughnessmap,at.metalnessmap,at.fog,at.lights,{emissive:{value:new Ve(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:Bt.meshphysical_vert,fragmentShader:Bt.meshphysical_frag},toon:{uniforms:un([at.common,at.aomap,at.lightmap,at.emissivemap,at.bumpmap,at.normalmap,at.displacementmap,at.gradientmap,at.fog,at.lights,{emissive:{value:new Ve(0)}}]),vertexShader:Bt.meshtoon_vert,fragmentShader:Bt.meshtoon_frag},matcap:{uniforms:un([at.common,at.bumpmap,at.normalmap,at.displacementmap,at.fog,{matcap:{value:null}}]),vertexShader:Bt.meshmatcap_vert,fragmentShader:Bt.meshmatcap_frag},points:{uniforms:un([at.points,at.fog]),vertexShader:Bt.points_vert,fragmentShader:Bt.points_frag},dashed:{uniforms:un([at.common,at.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:Bt.linedashed_vert,fragmentShader:Bt.linedashed_frag},depth:{uniforms:un([at.common,at.displacementmap]),vertexShader:Bt.depth_vert,fragmentShader:Bt.depth_frag},normal:{uniforms:un([at.common,at.bumpmap,at.normalmap,at.displacementmap,{opacity:{value:1}}]),vertexShader:Bt.meshnormal_vert,fragmentShader:Bt.meshnormal_frag},sprite:{uniforms:un([at.sprite,at.fog]),vertexShader:Bt.sprite_vert,fragmentShader:Bt.sprite_frag},background:{uniforms:{uvTransform:{value:new yt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:Bt.background_vert,fragmentShader:Bt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new yt}},vertexShader:Bt.backgroundCube_vert,fragmentShader:Bt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:Bt.cube_vert,fragmentShader:Bt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:Bt.equirect_vert,fragmentShader:Bt.equirect_frag},distance:{uniforms:un([at.common,at.displacementmap,{referencePosition:{value:new R},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:Bt.distance_vert,fragmentShader:Bt.distance_frag},shadow:{uniforms:un([at.lights,at.fog,{color:{value:new Ve(0)},opacity:{value:1}}]),vertexShader:Bt.shadow_vert,fragmentShader:Bt.shadow_frag}};bi.physical={uniforms:un([bi.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new yt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new yt},clearcoatNormalScale:{value:new De(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new yt},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new yt},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new yt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new yt},sheen:{value:0},sheenColor:{value:new Ve(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new yt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new yt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new yt},transmissionSamplerSize:{value:new De},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new yt},attenuationDistance:{value:0},attenuationColor:{value:new Ve(0)},specularColor:{value:new Ve(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new yt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new yt},anisotropyVector:{value:new De},anisotropyMap:{value:null},anisotropyMapTransform:{value:new yt}}]),vertexShader:Bt.meshphysical_vert,fragmentShader:Bt.meshphysical_frag};var L5={r:0,b:0,g:0},x7=new Mt,Pu=new yt;Pu.set(-1,0,0,0,1,0,0,0,1);function y7(n,e,t,i,r,s){let o=new Ve(0),l=r===!0?0:1,a,c,u=null,d=0,h=null;function f(x){let M=x.isScene===!0?x.background:null;if(M&&M.isTexture){let y=x.backgroundBlurriness>0;M=e.get(M,y)}return M}function m(x){let M=!1,y=f(x);y===null?g(o,l):y&&y.isColor&&(g(y,1),M=!0);let w=n.xr.getEnvironmentBlendMode();w==="additive"?t.buffers.color.setClear(0,0,0,1,s):w==="alpha-blend"&&t.buffers.color.setClear(0,0,0,0,s),(n.autoClear||M)&&(t.buffers.depth.setTest(!0),t.buffers.depth.setMask(!0),t.buffers.color.setMask(!0),n.clear(n.autoClearColor,n.autoClearDepth,n.autoClearStencil))}function E(x,M){let y=f(M);y&&y.isCubeTexture?(c===void 0&&(c=new Ae(new Zt(1,1,1),new Ye({name:"BackgroundCubeMaterial",uniforms:$r(bi.backgroundCube.uniforms),vertexShader:bi.backgroundCube.vertexShader,fragmentShader:bi.backgroundCube.fragmentShader,side:l0,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(w,b,v){this.matrixWorld.copyPosition(v.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),i.update(c)),c.material.uniforms.envMap.value=y,c.material.uniforms.backgroundBlurriness.value=M.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(x7.makeRotationFromEuler(M.backgroundRotation)).transpose(),y.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(Pu),c.material.toneMapped=Wt.getTransfer(y.colorSpace)!==t0,(u!==y||d!==y.version||h!==n.toneMapping)&&(c.material.needsUpdate=!0,u=y,d=y.version,h=n.toneMapping),c.layers.enableAll(),x.unshift(c,c.geometry,c.material,0,0,null)):y&&y.isTexture&&(a===void 0&&(a=new Ae(new rt(2,2),new Ye({name:"BackgroundMaterial",uniforms:$r(bi.background.uniforms),vertexShader:bi.background.vertexShader,fragmentShader:bi.background.fragmentShader,side:Mn,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),a.geometry.deleteAttribute("normal"),Object.defineProperty(a.material,"map",{get:function(){return this.uniforms.t2D.value}}),i.update(a)),a.material.uniforms.t2D.value=y,a.material.uniforms.backgroundIntensity.value=M.backgroundIntensity,a.material.toneMapped=Wt.getTransfer(y.colorSpace)!==t0,y.matrixAutoUpdate===!0&&y.updateMatrix(),a.material.uniforms.uvTransform.value.copy(y.matrix),(u!==y||d!==y.version||h!==n.toneMapping)&&(a.material.needsUpdate=!0,u=y,d=y.version,h=n.toneMapping),a.layers.enableAll(),x.unshift(a,a.geometry,a.material,0,0,null))}function g(x,M){x.getRGB(L5,Q2(n)),t.buffers.color.setClear(L5.r,L5.g,L5.b,M,s)}function p(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),a!==void 0&&(a.geometry.dispose(),a.material.dispose(),a=void 0)}return{getClearColor:function(){return o},setClearColor:function(x,M=1){o.set(x),l=M,g(o,l)},getClearAlpha:function(){return l},setClearAlpha:function(x){l=x,g(o,l)},render:m,addToRenderList:E,dispose:p}}function Q7(n,e){let t=n.getParameter(n.MAX_VERTEX_ATTRIBS),i={},r=h(null),s=r,o=!1;function l(A,C,se,I,H){let ie=!1,k=d(A,I,se,C);s!==k&&(s=k,c(s.object)),ie=f(A,I,se,H),ie&&m(A,I,se,H),H!==null&&e.update(H,n.ELEMENT_ARRAY_BUFFER),(ie||o)&&(o=!1,y(A,C,se,I),H!==null&&n.bindBuffer(n.ELEMENT_ARRAY_BUFFER,e.get(H).buffer))}function a(){return n.createVertexArray()}function c(A){return n.bindVertexArray(A)}function u(A){return n.deleteVertexArray(A)}function d(A,C,se,I){let H=I.wireframe===!0,ie=i[C.id];ie===void 0&&(ie={},i[C.id]=ie);let k=A.isInstancedMesh===!0?A.id:0,X=ie[k];X===void 0&&(X={},ie[k]=X);let ne=X[se.id];ne===void 0&&(ne={},X[se.id]=ne);let pe=ne[H];return pe===void 0&&(pe=h(a()),ne[H]=pe),pe}function h(A){let C=[],se=[],I=[];for(let H=0;H<t;H++)C[H]=0,se[H]=0,I[H]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:C,enabledAttributes:se,attributeDivisors:I,object:A,attributes:{},index:null}}function f(A,C,se,I){let H=s.attributes,ie=C.attributes,k=0,X=se.getAttributes();for(let ne in X)if(X[ne].location>=0){let xe=H[ne],Fe=ie[ne];if(Fe===void 0&&(ne==="instanceMatrix"&&A.instanceMatrix&&(Fe=A.instanceMatrix),ne==="instanceColor"&&A.instanceColor&&(Fe=A.instanceColor)),xe===void 0||xe.attribute!==Fe||Fe&&xe.data!==Fe.data)return!0;k++}return s.attributesNum!==k||s.index!==I}function m(A,C,se,I){let H={},ie=C.attributes,k=0,X=se.getAttributes();for(let ne in X)if(X[ne].location>=0){let xe=ie[ne];xe===void 0&&(ne==="instanceMatrix"&&A.instanceMatrix&&(xe=A.instanceMatrix),ne==="instanceColor"&&A.instanceColor&&(xe=A.instanceColor));let Fe={};Fe.attribute=xe,xe&&xe.data&&(Fe.data=xe.data),H[ne]=Fe,k++}s.attributes=H,s.attributesNum=k,s.index=I}function E(){let A=s.newAttributes;for(let C=0,se=A.length;C<se;C++)A[C]=0}function g(A){p(A,0)}function p(A,C){let se=s.newAttributes,I=s.enabledAttributes,H=s.attributeDivisors;se[A]=1,I[A]===0&&(n.enableVertexAttribArray(A),I[A]=1),H[A]!==C&&(n.vertexAttribDivisor(A,C),H[A]=C)}function x(){let A=s.newAttributes,C=s.enabledAttributes;for(let se=0,I=C.length;se<I;se++)C[se]!==A[se]&&(n.disableVertexAttribArray(se),C[se]=0)}function M(A,C,se,I,H,ie,k){k===!0?n.vertexAttribIPointer(A,C,se,H,ie):n.vertexAttribPointer(A,C,se,I,H,ie)}function y(A,C,se,I){E();let H=I.attributes,ie=se.getAttributes(),k=C.defaultAttributeValues;for(let X in ie){let ne=ie[X];if(ne.location>=0){let pe=H[X];if(pe===void 0&&(X==="instanceMatrix"&&A.instanceMatrix&&(pe=A.instanceMatrix),X==="instanceColor"&&A.instanceColor&&(pe=A.instanceColor)),pe!==void 0){let xe=pe.normalized,Fe=pe.itemSize,ze=e.get(pe);if(ze===void 0)continue;let Pe=ze.buffer,ue=ze.type,me=ze.bytesPerElement,W=ue===n.INT||ue===n.UNSIGNED_INT||pe.gpuType===Y1;if(pe.isInterleavedBufferAttribute){let O=pe.data,P=O.isInterleavedBuffer===!0?O.stride:O.itemSize,B=pe.offset;if(O.isInstancedInterleavedBuffer||O.isInstancedBufferAttribute){for(let oe=0;oe<ne.locationSize;oe++)p(ne.location+oe,O.meshPerAttribute);A.isInstancedMesh!==!0&&I._maxInstanceCount===void 0&&(I._maxInstanceCount=O.meshPerAttribute*O.count)}else for(let oe=0;oe<ne.locationSize;oe++)g(ne.location+oe);n.bindBuffer(n.ARRAY_BUFFER,Pe);for(let oe=0;oe<ne.locationSize;oe++)M(ne.location+oe,Fe/ne.locationSize,ue,xe,P*me,(B+Fe/ne.locationSize*oe)*me,W)}else{if(pe.isInstancedBufferAttribute){for(let O=0;O<ne.locationSize;O++)p(ne.location+O,pe.meshPerAttribute);A.isInstancedMesh!==!0&&I._maxInstanceCount===void 0&&(I._maxInstanceCount=pe.meshPerAttribute*pe.count)}else for(let O=0;O<ne.locationSize;O++)g(ne.location+O);n.bindBuffer(n.ARRAY_BUFFER,Pe);for(let O=0;O<ne.locationSize;O++)M(ne.location+O,Fe/ne.locationSize,ue,xe,Fe*me,Fe/ne.locationSize*O*me,W)}}else if(k!==void 0){let xe=k[X];if(xe!==void 0)switch(xe.length){case 2:n.vertexAttrib2fv(ne.location,xe);break;case 3:n.vertexAttrib3fv(ne.location,xe);break;case 4:n.vertexAttrib4fv(ne.location,xe);break;default:n.vertexAttrib1fv(ne.location,xe)}}}}x()}function w(){_();for(let A in i){let C=i[A];for(let se in C){let I=C[se];for(let H in I){let ie=I[H];for(let k in ie)u(ie[k].object),delete ie[k];delete I[H]}}delete i[A]}}function b(A){if(i[A.id]===void 0)return;let C=i[A.id];for(let se in C){let I=C[se];for(let H in I){let ie=I[H];for(let k in ie)u(ie[k].object),delete ie[k];delete I[H]}}delete i[A.id]}function v(A){for(let C in i){let se=i[C];for(let I in se){let H=se[I];if(H[A.id]===void 0)continue;let ie=H[A.id];for(let k in ie)u(ie[k].object),delete ie[k];delete H[A.id]}}}function Q(A){for(let C in i){let se=i[C],I=A.isInstancedMesh===!0?A.id:0,H=se[I];if(H!==void 0){for(let ie in H){let k=H[ie];for(let X in k)u(k[X].object),delete k[X];delete H[ie]}delete se[I],Object.keys(se).length===0&&delete i[C]}}}function _(){T(),o=!0,s!==r&&(s=r,c(s.object))}function T(){r.geometry=null,r.program=null,r.wireframe=!1}return{setup:l,reset:_,resetDefaultState:T,dispose:w,releaseStatesOfGeometry:b,releaseStatesOfObject:Q,releaseStatesOfProgram:v,initAttributes:E,enableAttribute:g,disableUnusedAttributes:x}}function E7(n,e,t){let i;function r(a){i=a}function s(a,c){n.drawArrays(i,a,c),t.update(c,i,1)}function o(a,c,u){u!==0&&(n.drawArraysInstanced(i,a,c,u),t.update(c,i,u))}function l(a,c,u){if(u===0)return;e.get("WEBGL_multi_draw").multiDrawArraysWEBGL(i,a,0,c,0,u);let h=0;for(let f=0;f<u;f++)h+=c[f];t.update(h,i,1)}this.setMode=r,this.render=s,this.renderInstances=o,this.renderMultiDraw=l}function M7(n,e,t,i){let r;function s(){if(r!==void 0)return r;if(e.has("EXT_texture_filter_anisotropic")===!0){let v=e.get("EXT_texture_filter_anisotropic");r=n.getParameter(v.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else r=0;return r}function o(v){return!(v!==Bn&&i.convert(v)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_FORMAT))}function l(v){let Q=v===o0&&(e.has("EXT_color_buffer_half_float")||e.has("EXT_color_buffer_float"));return!(v!==Un&&v!==$n&&!Q&&i.convert(v)!==n.getParameter(n.IMPLEMENTATION_COLOR_READ_TYPE))}function a(v){if(v==="highp"){if(n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.HIGH_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.HIGH_FLOAT).precision>0)return"highp";v="mediump"}return v==="mediump"&&n.getShaderPrecisionFormat(n.VERTEX_SHADER,n.MEDIUM_FLOAT).precision>0&&n.getShaderPrecisionFormat(n.FRAGMENT_SHADER,n.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=t.precision!==void 0?t.precision:"highp",u=a(c);u!==c&&(wt("WebGLRenderer:",c,"not supported, using",u,"instead."),c=u);let d=t.reversedDepthBuffer===!0&&e.has("EXT_clip_control"),h=t.logarithmicDepthBuffer===!0&&d===!1;t.reversedDepthBuffer===!0&&d===!1&&wt("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),t.logarithmicDepthBuffer===!0&&d===!0&&wt("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let f=n.getParameter(n.MAX_TEXTURE_IMAGE_UNITS),m=n.getParameter(n.MAX_VERTEX_TEXTURE_IMAGE_UNITS),E=n.getParameter(n.MAX_TEXTURE_SIZE),g=n.getParameter(n.MAX_CUBE_MAP_TEXTURE_SIZE),p=n.getParameter(n.MAX_VERTEX_ATTRIBS),x=n.getParameter(n.MAX_VERTEX_UNIFORM_VECTORS),M=n.getParameter(n.MAX_VARYING_VECTORS),y=n.getParameter(n.MAX_FRAGMENT_UNIFORM_VECTORS),w=n.getParameter(n.MAX_SAMPLES),b=n.getParameter(n.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:s,getMaxPrecision:a,textureFormatReadable:o,textureTypeReadable:l,precision:c,logarithmicDepthBuffer:h,reversedDepthBuffer:d,maxTextures:f,maxVertexTextures:m,maxTextureSize:E,maxCubemapSize:g,maxAttributes:p,maxVertexUniforms:x,maxVaryings:M,maxFragmentUniforms:y,maxSamples:w,samples:b}}function b7(n){let e=this,t=null,i=0,r=!1,s=!1,o=new Ln,l=new yt,a={value:null,needsUpdate:!1};this.uniform=a,this.numPlanes=0,this.numIntersection=0,this.init=function(d,h){let f=d.length!==0||h||i!==0||r;return r=h,i=d.length,f},this.beginShadows=function(){s=!0,u(null)},this.endShadows=function(){s=!1},this.setGlobalState=function(d,h){t=u(d,h,0)},this.setState=function(d,h,f){let m=d.clippingPlanes,E=d.clipIntersection,g=d.clipShadows,p=n.get(d);if(!r||m===null||m.length===0||s&&!g)s?u(null):c();else{let x=s?0:i,M=x*4,y=p.clippingState||null;a.value=y,y=u(m,h,M,f);for(let w=0;w!==M;++w)y[w]=t[w];p.clippingState=y,this.numIntersection=E?this.numPlanes:0,this.numPlanes+=x}};function c(){a.value!==t&&(a.value=t,a.needsUpdate=i>0),e.numPlanes=i,e.numIntersection=0}function u(d,h,f,m){let E=d!==null?d.length:0,g=null;if(E!==0){if(g=a.value,m!==!0||g===null){let p=f+E*4,x=h.matrixWorldInverse;l.getNormalMatrix(x),(g===null||g.length<p)&&(g=new Float32Array(p));for(let M=0,y=f;M!==E;++M,y+=4)o.copy(d[M]).applyMatrix4(x,l),o.normal.toArray(g,y),g[y+3]=o.constant}a.value=g,a.needsUpdate=!0}return e.numPlanes=E,e.numIntersection=0,g}}var da=class extends qt{constructor(e=1,t={}){super(e,e,t),this.isWebGLCubeRenderTarget=!0;let i={width:e,height:e,depth:1},r=[i,i,i,i,i,i];this.texture=new Fo(r),this._setTextureOptions(t),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(e,t){this.texture.type=t.type,this.texture.colorSpace=t.colorSpace,this.texture.generateMipmaps=t.generateMipmaps,this.texture.minFilter=t.minFilter,this.texture.magFilter=t.magFilter;let i={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},r=new Zt(5,5,5),s=new Ye({name:"CubemapFromEquirect",uniforms:$r(i.uniforms),vertexShader:i.vertexShader,fragmentShader:i.fragmentShader,side:l0,blending:Wi});s.uniforms.tEquirect.value=t;let o=new Ae(r,s),l=t.minFilter;return t.minFilter===X0&&(t.minFilter=M0),new Is(1,10,this).update(e,o),t.minFilter=l,o.geometry.dispose(),o.material.dispose(),this}clear(e,t=!0,i=!0,r=!0){let s=e.getRenderTarget();for(let o=0;o<6;o++)e.setRenderTarget(this,o),e.clear(t,i,r);e.setRenderTarget(s)}},cu=256,w7=3,_7=20,Lu=256,Iu=16,S7=3,T7=new R,A7=new Ve,F5=class n{constructor(e){this._renderer=e,this._cubeSize=0,this._sourceTarget=null,this._cubeCamera=new Is(1,10,null),this._boxMesh=new Ae(new Zt(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(e,t=0,i=.1,r=100,s={}){let{size:o=256,position:l=T7}=s,a=this._renderer;this._setSize(o);let c=this._allocateTarget(),u=this._getSourceTarget(!0);t>0&&(u.texture.mipmapsAutoUpdate=!1);let d=a.autoClear,h=a.autoClearColor,f=a.autoClearDepth,m=a.autoClearStencil,E=e.background;a.autoClear=!0,a.autoClearColor=!0,a.autoClearDepth=!0,a.autoClearStencil=!0,E===null&&(e.background=a.getClearColor(A7));let g=new Is(i,r,u);return g.position.copy(l),g.update(a,e),a.autoClear=d,a.autoClearColor=h,a.autoClearDepth=f,a.autoClearStencil=m,e.background=E,t>0&&(u.texture.mipmapsAutoUpdate=!0,this._blur(c,t)),this._applyPMREM(c),c}fromEquirectangular(e,t=null){return this._fromTexture(e,t)}fromCubemap(e,t=null){return this._fromTexture(e,t)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=du(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=hu(),this._compileMaterial(this._equirectMaterial))}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._boxMesh.geometry.dispose()}static lodToRoughness(e,t){return t>0?1-Math.sqrt(1-e/t):0}_setSize(e){this._cubeSize=Math.max(cu,g2(e))}_fromTexture(e,t){e.mapping===qr||e.mapping===Hs?this._setSize(e.image.length===0?cu:e.image[0].width||e.image[0].image.width):this._setSize(e.image.width/4);let i=t||this._allocateTarget();return this._textureToCubemap(e),this._applyPMREM(i),i}_allocateTarget(){let e=this._cubeSize,t=uu(e,!1,!1),i=Math.log2(e)-w7;for(let r=0;r<=i;r++)t.texture.mipmaps.push({width:e>>r,height:e>>r});return t.texture.name="PMREM",t.texture.isPMREMTexture=!0,t}_getSourceTarget(e=!1){let t=this._cubeSize,i=this._sourceTarget;return(i===null||i.width!==t||e&&i.depthBuffer===!1)&&(i!==null&&i.dispose(),this._sourceTarget=uu(t,!0,e)),this._sourceTarget}_compileMaterial(e){this._boxMesh.material=e,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}_renderCube(e,t,i){let r=this._boxMesh,s=this._cubeCamera;r.material=i,s.renderTarget=e,s.activeMipmapLevel=t;let o=e.width>>t;e.viewport.set(0,0,o,o),s.update(this._renderer,r),e.viewport.set(0,0,e.width,e.height)}_textureToCubemap(e){let t;e.mapping===qr||e.mapping===Hs?(this._cubemapMaterial===null&&(this._cubemapMaterial=du()),t=this._cubemapMaterial,t.uniforms.flipEnvMap.value=e.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=hu()),t=this._equirectMaterial),t.uniforms.envMap.value=e,this._renderCube(this._getSourceTarget(),0,t)}_applyPMREM(e){this._ggxMaterial===null&&(this._ggxMaterial=R7(),this._integrationMaterial=C7());let t=this._cubeSize,i=e.texture.mipmaps.length-1,r=this._ggxMaterial.uniforms;r.envMap.value=this._sourceTarget.texture;let s=this._integrationMaterial.uniforms;s.envMap.value=this._sourceTarget.texture,s.sourceLod.value=Math.log2(t/Iu);for(let o=0;o<=i;o++){let l=n.lodToRoughness(o,i);if(o>i-S7)s.roughness.value=l,this._renderCube(e,o,this._integrationMaterial);else{let a=l>0?Math.log2(t)+.5*Math.log2(6/(Lu*Math.pow(l,4)))+.5:0;r.roughness.value=l,r.lodBias.value=a,this._renderCube(e,o,this._ggxMaterial)}}}_blur(e,t){this._blurMaterial===null&&(this._blurMaterial=P7());let i=this._blurMaterial,r=i.uniforms,s=this._sourceTarget;r.sigma.value=Math.min(t,Math.PI)/Math.SQRT2,r.envMap.value=s.texture,this._renderCube(e,0,i),r.envMap.value=e.texture,this._renderCube(s,0,i)}};function uu(n,e,t){return new da(n,{minFilter:X0,generateMipmaps:e,type:o0,colorSpace:So,depthBuffer:t})}function fa(n,e,t){return new Ye({name:n,uniforms:e,vertexShader:Bt.cube_vert,fragmentShader:t,side:l0,blending:Wi,depthTest:!1,depthWrite:!1})}function R7(){return fa("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${Lu}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function C7(){return fa("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:Iu}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function P7(){return fa("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${_7}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function hu(){return fa("PMREMEquirectangularToCubemap",{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function du(){return fa("PMREMCubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureCube( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) ).rgb, 1.0 );

		}
	`)}function L7(n){let e=new WeakMap,t=new WeakMap,i=null;function r(h,f=!1){return h==null?null:f?o(h):s(h)}function s(h){if(h&&h.isTexture){let f=h.mapping;if(f===X1||f===q1)if(e.has(h)){let m=e.get(h).texture;return l(m,h.mapping)}else{let m=h.image;if(m&&m.height>0){let E=new da(m.height);return E.fromEquirectangularTexture(n,h),e.set(h,E),h.addEventListener("dispose",c),l(E.texture,h.mapping)}else return null}}return h}function o(h){if(h&&h.isTexture&&h.isPMREMTexture!==!0){let f=h.mapping,m=f===X1||f===q1,E=f===qr||f===Hs;if(m||E){let g=t.get(h),p=g!==void 0?g.texture.pmremVersion:0;if(h.isRenderTargetTexture&&h.pmremVersion!==p)return i===null&&(i=new F5(n)),g=m?i.fromEquirectangular(h,g):i.fromCubemap(h,g),g.texture.pmremVersion=h.pmremVersion,t.set(h,g),g.texture;if(g!==void 0)return g.texture;{let x=h.image;return m&&x&&x.height>0||E&&x&&a(x)?(i===null&&(i=new F5(n)),g=m?i.fromEquirectangular(h):i.fromCubemap(h),g.texture.pmremVersion=h.pmremVersion,t.set(h,g),h.addEventListener("dispose",u),g.texture):null}}}return h}function l(h,f){return f===X1?h.mapping=qr:f===q1&&(h.mapping=Hs),h}function a(h){let f=0,m=6;for(let E=0;E<m;E++)h[E]!==void 0&&f++;return f===m}function c(h){let f=h.target;f.removeEventListener("dispose",c);let m=e.get(f);m!==void 0&&(e.delete(f),m.dispose())}function u(h){let f=h.target;f.removeEventListener("dispose",u);let m=t.get(f);m!==void 0&&(t.delete(f),m.dispose())}function d(){e=new WeakMap,t=new WeakMap,i!==null&&(i.dispose(),i=null)}return{get:r,dispose:d}}function I7(n){let e={};function t(i){if(e[i]!==void 0)return e[i];let r=n.getExtension(i);return e[i]=r,r}return{has:function(i){return t(i)!==null},init:function(){t("EXT_color_buffer_float"),t("WEBGL_clip_cull_distance"),t("OES_texture_float_linear"),t("EXT_color_buffer_half_float"),t("WEBGL_multisampled_render_to_texture"),t("WEBGL_render_shared_exponent")},get:function(i){let r=t(i);return r===null&&Qo("WebGLRenderer: "+i+" extension not supported."),r}}}function F7(n,e,t,i){let r={},s=new WeakMap,o=new FinalizationRegistry(m=>delete r[m]);function l(m){a(m.target)}function a(m){m.index!==null&&e.remove(m.index);for(let g in m.attributes)e.remove(m.attributes[g]);m.removeEventListener("dispose",l),delete r[m.id],o.unregister(m);let E=s.get(m);E&&(e.remove(E),s.delete(m)),i.releaseStatesOfGeometry(m),m.isInstancedBufferGeometry===!0&&delete m._maxInstanceCount,t.memory.geometries--}function c(m,E){return r[E.id]!==void 0||(E.addEventListener("dispose",l),r[E.id]=new WeakRef(E),o.register(E,E.id,E),t.memory.geometries++),E}function u(m){let E=m.attributes;for(let g in E)e.update(E[g],n.ARRAY_BUFFER)}function d(m){let E=m.index,g=m.attributes.position,p=0;if(g===void 0)return;let x=E!==null?E.array.length:g.array.length/3-1,M=g.count>=65535?Io:Lo,y=new M(Math.ceil(x/3)*6,1),w=y.array;if(E!==null){let v=E.array;p=E.version;for(let Q=0,_=0;Q<x;Q+=3){let T=v[Q+0],A=v[Q+1],C=v[Q+2];w[_++]=T,w[_++]=A,w[_++]=A,w[_++]=C,w[_++]=C,w[_++]=T}}else{p=g.version;for(let v=0,Q=0;v<x;v+=3){let _=v+0,T=v+1,A=v+2;w[Q++]=_,w[Q++]=T,w[Q++]=T,w[Q++]=A,w[Q++]=A,w[Q++]=_}}y.version=p;let b=s.get(m);b&&e.remove(b),s.set(m,y)}function h(m){let E=s.get(m);if(E){let g=m.index;g!==null&&E.version<g.version&&d(m)}else d(m);return s.get(m)}function f(){for(let m in r){let E=r[m].deref();E!==void 0&&a(E)}}return{get:c,update:u,getWireframeAttribute:h,dispose:f}}function D7(n,e,t){let i;function r(d){i=d}let s,o;function l(d){s=d.type,o=d.bytesPerElement}function a(d,h){n.drawElements(i,h,s,d*o),t.update(h,i,1)}function c(d,h,f){f!==0&&(n.drawElementsInstanced(i,h,s,d*o,f),t.update(h,i,f))}function u(d,h,f){if(f===0)return;e.get("WEBGL_multi_draw").multiDrawElementsWEBGL(i,h,0,s,d,0,f);let E=0;for(let g=0;g<f;g++)E+=h[g];t.update(E,i,1)}this.setMode=r,this.setIndex=l,this.render=a,this.renderInstances=c,this.renderMultiDraw=u}function N7(n){let e={geometries:0,textures:0},t={frame:0,calls:0,triangles:0,points:0,lines:0};function i(s,o,l){switch(t.calls++,o){case n.TRIANGLES:t.triangles+=l*(s/3);break;case n.LINES:t.lines+=l*(s/2);break;case n.LINE_STRIP:t.lines+=l*(s-1);break;case n.LINE_LOOP:t.lines+=l*s;break;case n.POINTS:t.points+=l*s;break;default:At("WebGLInfo: Unknown draw mode:",o);break}}function r(){t.calls=0,t.triangles=0,t.points=0,t.lines=0}return{memory:e,render:t,programs:null,autoReset:!0,reset:r,update:i}}function H7(n,e,t){let i=new WeakMap,r=new Ut;function s(o,l,a){let c=o.morphTargetInfluences,u=l.morphAttributes.position||l.morphAttributes.normal||l.morphAttributes.color,d=u!==void 0?u.length:0,h=i.get(l);if(h===void 0||h.count!==d){let _=function(){v.dispose(),i.delete(l),l.removeEventListener("dispose",_)};h!==void 0&&h.texture.dispose();let f=l.morphAttributes.position!==void 0,m=l.morphAttributes.normal!==void 0,E=l.morphAttributes.color!==void 0,g=l.morphAttributes.position||[],p=l.morphAttributes.normal||[],x=l.morphAttributes.color||[],M=0;f===!0&&(M=1),m===!0&&(M=2),E===!0&&(M=3);let y=l.attributes.position.count*M,w=1;y>e.maxTextureSize&&(w=Math.ceil(y/e.maxTextureSize),y=e.maxTextureSize);let b=new Float32Array(y*w*4*d),v=new Co(b,y,w,d);v.type=$n,v.needsUpdate=!0;let Q=M*4;for(let T=0;T<d;T++){let A=g[T],C=p[T],se=x[T],I=y*w*4*T;for(let H=0;H<A.count;H++){let ie=H*Q;f===!0&&(r.fromBufferAttribute(A,H),b[I+ie+0]=r.x,b[I+ie+1]=r.y,b[I+ie+2]=r.z,b[I+ie+3]=0),m===!0&&(r.fromBufferAttribute(C,H),b[I+ie+4]=r.x,b[I+ie+5]=r.y,b[I+ie+6]=r.z,b[I+ie+7]=0),E===!0&&(r.fromBufferAttribute(se,H),b[I+ie+8]=r.x,b[I+ie+9]=r.y,b[I+ie+10]=r.z,b[I+ie+11]=se.itemSize===4?r.w:1)}}h={count:d,texture:v,size:new De(y,w)},i.set(l,h),l.addEventListener("dispose",_)}if(o.isInstancedMesh===!0&&o.morphTexture!==null)a.getUniforms().setValue(n,"morphTexture",o.morphTexture,t);else{let f=0;for(let E=0;E<c.length;E++)f+=c[E];let m=l.morphTargetsRelative?1:1-f;a.getUniforms().setValue(n,"morphTargetBaseInfluence",m),a.getUniforms().setValue(n,"morphTargetInfluences",c)}a.getUniforms().setValue(n,"morphTargetsTexture",h.texture,t),a.getUniforms().setValue(n,"morphTargetsTextureSize",h.size)}return{update:s}}function U7(n,e,t,i,r){let s=new WeakMap;function o(c){let u=r.render.frame,d=c.geometry,h=e.get(c,d);if(s.get(h)!==u&&(e.update(h),s.set(h,u)),c.isInstancedMesh&&(c.hasEventListener("dispose",a)===!1&&c.addEventListener("dispose",a),s.get(c)!==u&&(t.update(c.instanceMatrix,n.ARRAY_BUFFER),c.instanceColor!==null&&t.update(c.instanceColor,n.ARRAY_BUFFER),s.set(c,u))),c.isSkinnedMesh){let f=c.skeleton;s.get(f)!==u&&(f.update(),s.set(f,u))}return h}function l(){s=new WeakMap}function a(c){let u=c.target;u.removeEventListener("dispose",a),i.releaseStatesOfObject(u),t.remove(u.instanceMatrix),u.instanceColor!==null&&t.remove(u.instanceColor)}return{update:o,dispose:l}}var B7={[Jo]:"LINEAR_TONE_MAPPING",[jo]:"REINHARD_TONE_MAPPING",[ea]:"CINEON_TONE_MAPPING",[ta]:"ACES_FILMIC_TONE_MAPPING",[Xr]:"AGX_TONE_MAPPING",[ai]:"NEUTRAL_TONE_MAPPING",[na]:"CUSTOM_TONE_MAPPING"};function k7(n,e,t,i,r,s){let o=new qt(e,t,{type:n,depthBuffer:r,stencilBuffer:s,samples:i?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),l=null,a=null,c=null,u=new ct;u.setAttribute("position",new st([-1,3,0,-1,-1,0,3,-1,0],3)),u.setAttribute("uv",new st([0,2,0,0,2,0],2));let d=new Ls({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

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

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),h=new Ae(u,d),f=new Nn(-1,1,1,-1,0,1),m=null,E=null,g=!1,p,x=null,M=[],y=!1;this.setSize=function(w,b){o.setSize(w,b),l!==null&&l.setSize(w,b),a!==null&&a.setSize(w,b);for(let v=0;v<M.length;v++){let Q=M[v];Q.setSize&&Q.setSize(w,b)}},this.setEffects=function(w){M=w,y=M.length>0&&M[0].isRenderPass===!0;let b=o.width,v=o.height;M.length>0&&l===null&&(l=new qt(b,v,{type:o0,depthBuffer:!1,stencilBuffer:!1}),a=new qt(b,v,{type:o0,depthBuffer:!1,stencilBuffer:!1}));let Q=r===!0&&M.some(_=>_.needsDepthTexture===!0);Q!==(o.depthTexture!==null)&&(Q===!0&&c===null&&(c=new si(b,v),s===!0&&(c.format=Xi,c.type=Zr)),o.dispose(),o.depthTexture=Q?c:null,o.resolveDepthBuffer=Q,o.storeMultisampledDepthBuffer=Q);for(let _=0;_<M.length;_++){let T=M[_];T.setSize&&T.setSize(b,v),Q&&T.needsDepthTexture===!0&&T.setDepthTexture&&T.setDepthTexture(c)}},this.begin=function(w,b){if(g||w.toneMapping===Hn&&M.length===0)return!1;if(x=b,b!==null){let v=b.width,Q=b.height;(o.width!==v||o.height!==Q)&&this.setSize(v,Q)}return y===!1&&w.setRenderTarget(o),p=w.toneMapping,w.toneMapping=Hn,!0},this.hasRenderPass=function(){return y},this.end=function(w,b){w.toneMapping=p,g=!0;let v=o,Q=l;for(let _=0;_<M.length;_++){let T=M[_];T.enabled!==!1&&(T.render(w,Q,v,b),T.needsSwap!==!1&&(v=Q,Q=Q===l?a:l))}if(m!==w.outputColorSpace||E!==w.toneMapping){m=w.outputColorSpace,E=w.toneMapping,d.defines={},Wt.getTransfer(m)===t0&&(d.defines.SRGB_TRANSFER="");let _=B7[E];_&&(d.defines[_]=""),d.needsUpdate=!0}d.uniforms.tDiffuse.value=v.texture,w.setRenderTarget(x),w.render(h,f),x=null,g=!1},this.isCompositing=function(){return g},this.dispose=function(){o.dispose(),l!==null&&l.dispose(),a!==null&&a.dispose(),u.dispose(),d.dispose()}}var Fu=new vn,Du=new si(1,1),Nu=new Do(1),Hu=new Co,Uu=new w1,Bu=new Fo,fu=[],pu=[],mu=new Float32Array(16),vu=new Float32Array(9),gu=new Float32Array(4);function ks(n,e,t){let i=n[0];if(i<=0||i>0)return n;let r=e*t,s=fu[r];if(s===void 0&&(s=new Float32Array(r),fu[r]=s),e!==0){i.toArray(s,0);for(let o=1,l=0;o!==e;++o)l+=t,n[o].toArray(s,l)}return s}function U0(n,e){if(n.length!==e.length)return!1;for(let t=0,i=n.length;t<i;t++)if(n[t]!==e[t])return!1;return!0}function B0(n,e){for(let t=0,i=e.length;t<i;t++)n[t]=e[t]}function D5(n,e){let t=pu[e];t===void 0&&(t=new Int32Array(e),pu[e]=t);for(let i=0;i!==e;++i)t[i]=n.allocateTextureUnit();return t}function O7(n,e){let t=this.cache;t[0]!==e&&(n.uniform1f(this.addr,e),t[0]=e)}function z7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2f(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(U0(t,e))return;n.uniform2fv(this.addr,e),B0(t,e)}}function V7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3f(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else if(e.r!==void 0)(t[0]!==e.r||t[1]!==e.g||t[2]!==e.b)&&(n.uniform3f(this.addr,e.r,e.g,e.b),t[0]=e.r,t[1]=e.g,t[2]=e.b);else{if(U0(t,e))return;n.uniform3fv(this.addr,e),B0(t,e)}}function G7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4f(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(U0(t,e))return;n.uniform4fv(this.addr,e),B0(t,e)}}function W7(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(U0(t,e))return;n.uniformMatrix2fv(this.addr,!1,e),B0(t,e)}else{if(U0(t,i))return;gu.set(i),n.uniformMatrix2fv(this.addr,!1,gu),B0(t,i)}}function X7(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(U0(t,e))return;n.uniformMatrix3fv(this.addr,!1,e),B0(t,e)}else{if(U0(t,i))return;vu.set(i),n.uniformMatrix3fv(this.addr,!1,vu),B0(t,i)}}function q7(n,e){let t=this.cache,i=e.elements;if(i===void 0){if(U0(t,e))return;n.uniformMatrix4fv(this.addr,!1,e),B0(t,e)}else{if(U0(t,i))return;mu.set(i),n.uniformMatrix4fv(this.addr,!1,mu),B0(t,i)}}function Z7(n,e){let t=this.cache;t[0]!==e&&(n.uniform1i(this.addr,e),t[0]=e)}function Y7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2i(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(U0(t,e))return;n.uniform2iv(this.addr,e),B0(t,e)}}function $7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3i(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(U0(t,e))return;n.uniform3iv(this.addr,e),B0(t,e)}}function K7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4i(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(U0(t,e))return;n.uniform4iv(this.addr,e),B0(t,e)}}function J7(n,e){let t=this.cache;t[0]!==e&&(n.uniform1ui(this.addr,e),t[0]=e)}function j7(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y)&&(n.uniform2ui(this.addr,e.x,e.y),t[0]=e.x,t[1]=e.y);else{if(U0(t,e))return;n.uniform2uiv(this.addr,e),B0(t,e)}}function ep(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z)&&(n.uniform3ui(this.addr,e.x,e.y,e.z),t[0]=e.x,t[1]=e.y,t[2]=e.z);else{if(U0(t,e))return;n.uniform3uiv(this.addr,e),B0(t,e)}}function tp(n,e){let t=this.cache;if(e.x!==void 0)(t[0]!==e.x||t[1]!==e.y||t[2]!==e.z||t[3]!==e.w)&&(n.uniform4ui(this.addr,e.x,e.y,e.z,e.w),t[0]=e.x,t[1]=e.y,t[2]=e.z,t[3]=e.w);else{if(U0(t,e))return;n.uniform4uiv(this.addr,e),B0(t,e)}}function N5(n){return n.version===0&&(n.compareFunction=f2,n.needsUpdate=!0),n}function np(n,e,t){let i=this.cache,r=t.allocateTextureUnit();i[0]!==r&&(n.uniform1i(this.addr,r),i[0]=r);let s;this.type===n.SAMPLER_2D_SHADOW?s=N5(Du):s=Fu,t.setTexture2D(e||s,r)}function ip(n,e,t){let i=this.cache,r=t.allocateTextureUnit();i[0]!==r&&(n.uniform1i(this.addr,r),i[0]=r),t.setTexture3D(e||Uu,r)}function rp(n,e,t){let i=this.cache,r=t.allocateTextureUnit();i[0]!==r&&(n.uniform1i(this.addr,r),i[0]=r);let s;this.type===n.SAMPLER_CUBE_SHADOW?s=N5(Nu):s=Bu,t.setTextureCube(e||s,r)}function sp(n,e,t){let i=this.cache,r=t.allocateTextureUnit();i[0]!==r&&(n.uniform1i(this.addr,r),i[0]=r),t.setTexture2DArray(e||Hu,r)}function op(n){switch(n){case 5126:return O7;case 35664:return z7;case 35665:return V7;case 35666:return G7;case 35674:return W7;case 35675:return X7;case 35676:return q7;case 5124:case 35670:return Z7;case 35667:case 35671:return Y7;case 35668:case 35672:return $7;case 35669:case 35673:return K7;case 5125:return J7;case 36294:return j7;case 36295:return ep;case 36296:return tp;case 35678:case 36198:case 36298:case 36306:case 35682:return np;case 35679:case 36299:case 36307:return ip;case 35680:case 36300:case 36308:case 36293:return rp;case 36289:case 36303:case 36311:case 36292:return sp}}function ap(n,e){n.uniform1fv(this.addr,e)}function lp(n,e){let t=ks(e,this.size,2);n.uniform2fv(this.addr,t)}function cp(n,e){let t=ks(e,this.size,3);n.uniform3fv(this.addr,t)}function up(n,e){let t=ks(e,this.size,4);n.uniform4fv(this.addr,t)}function hp(n,e){let t=ks(e,this.size,4);n.uniformMatrix2fv(this.addr,!1,t)}function dp(n,e){let t=ks(e,this.size,9);n.uniformMatrix3fv(this.addr,!1,t)}function fp(n,e){let t=ks(e,this.size,16);n.uniformMatrix4fv(this.addr,!1,t)}function pp(n,e){n.uniform1iv(this.addr,e)}function mp(n,e){n.uniform2iv(this.addr,e)}function vp(n,e){n.uniform3iv(this.addr,e)}function gp(n,e){n.uniform4iv(this.addr,e)}function xp(n,e){n.uniform1uiv(this.addr,e)}function yp(n,e){n.uniform2uiv(this.addr,e)}function Qp(n,e){n.uniform3uiv(this.addr,e)}function Ep(n,e){n.uniform4uiv(this.addr,e)}function Mp(n,e,t){let i=this.cache,r=e.length,s=D5(t,r);U0(i,s)||(n.uniform1iv(this.addr,s),B0(i,s));let o;this.type===n.SAMPLER_2D_SHADOW?o=N5(Du):o=Fu;for(let l=0;l!==r;++l)t.setTexture2D(e[l]||o,s[l])}function bp(n,e,t){let i=this.cache,r=e.length,s=D5(t,r);U0(i,s)||(n.uniform1iv(this.addr,s),B0(i,s));for(let o=0;o!==r;++o)t.setTexture3D(e[o]||Uu,s[o])}function wp(n,e,t){let i=this.cache,r=e.length,s=D5(t,r);U0(i,s)||(n.uniform1iv(this.addr,s),B0(i,s));let o;this.type===n.SAMPLER_CUBE_SHADOW?o=N5(Nu):o=Bu;for(let l=0;l!==r;++l)t.setTextureCube(e[l]||o,s[l])}function _p(n,e,t){let i=this.cache,r=e.length,s=D5(t,r);U0(i,s)||(n.uniform1iv(this.addr,s),B0(i,s));for(let o=0;o!==r;++o)t.setTexture2DArray(e[o]||Hu,s[o])}function Sp(n){switch(n){case 5126:return ap;case 35664:return lp;case 35665:return cp;case 35666:return up;case 35674:return hp;case 35675:return dp;case 35676:return fp;case 5124:case 35670:return pp;case 35667:case 35671:return mp;case 35668:case 35672:return vp;case 35669:case 35673:return gp;case 5125:return xp;case 36294:return yp;case 36295:return Qp;case 36296:return Ep;case 35678:case 36198:case 36298:case 36306:case 35682:return Mp;case 35679:case 36299:case 36307:return bp;case 35680:case 36300:case 36308:case 36293:return wp;case 36289:case 36303:case 36311:case 36292:return _p}}var P2=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.setValue=op(t.type)}},L2=class{constructor(e,t,i){this.id=e,this.addr=i,this.cache=[],this.type=t.type,this.size=t.size,this.setValue=Sp(t.type)}},I2=class{constructor(e){this.id=e,this.seq=[],this.map={}}setValue(e,t,i){let r=this.seq;for(let s=0,o=r.length;s!==o;++s){let l=r[s];l.setValue(e,t[l.id],i)}}},R2=/(\w+)(\])?(\[|\.)?/g;function xu(n,e){n.seq.push(e),n.map[e.id]=e}function Tp(n,e,t){let i=n.name,r=i.length;for(R2.lastIndex=0;;){let s=R2.exec(i),o=R2.lastIndex,l=s[1],a=s[2]==="]",c=s[3];if(a&&(l=l|0),c===void 0||c==="["&&o+2===r){xu(t,c===void 0?new P2(l,n,e):new L2(l,n,e));break}else{let d=t.map[l];d===void 0&&(d=new I2(l),xu(t,d)),t=d}}}var Bs=class{constructor(e,t){this.seq=[],this.map={};let i=e.getProgramParameter(t,e.ACTIVE_UNIFORMS);for(let o=0;o<i;++o){let l=e.getActiveUniform(t,o),a=e.getUniformLocation(t,l.name);Tp(l,a,this)}let r=[],s=[];for(let o of this.seq)o.type===e.SAMPLER_2D_SHADOW||o.type===e.SAMPLER_CUBE_SHADOW||o.type===e.SAMPLER_2D_ARRAY_SHADOW?r.push(o):s.push(o);r.length>0&&(this.seq=r.concat(s))}setValue(e,t,i,r){let s=this.map[t];s!==void 0&&s.setValue(e,i,r)}setOptional(e,t,i){let r=t[i];r!==void 0&&this.setValue(e,i,r)}static upload(e,t,i,r){for(let s=0,o=t.length;s!==o;++s){let l=t[s],a=i[l.id];a.needsUpdate!==!1&&l.setValue(e,a.value,r)}}static seqWithValue(e,t){let i=[];for(let r=0,s=e.length;r!==s;++r){let o=e[r];o.id in t&&i.push(o)}return i}};function yu(n,e,t){let i=n.createShader(e);return n.shaderSource(i,t),n.compileShader(i),i}var Ap=37297,Rp=0;function Cp(n,e){let t=n.split(`
`),i=[],r=Math.max(e-6,0),s=Math.min(e+6,t.length);for(let o=r;o<s;o++){let l=o+1;i.push(`${l===e?">":" "} ${l}: ${t[o]}`)}return i.join(`
`)}var Qu=new yt;function Pp(n){Wt._getMatrix(Qu,Wt.workingColorSpace,n);let e=`mat3( ${Qu.elements.map(t=>t.toFixed(4))} )`;switch(Wt.getTransfer(n)){case To:return[e,"LinearTransferOETF"];case t0:return[e,"sRGBTransferOETF"];default:return wt("WebGLProgram: Unsupported color space: ",n),[e,"LinearTransferOETF"]}}function Eu(n,e,t){let i=n.getShaderParameter(e,n.COMPILE_STATUS),s=(n.getShaderInfoLog(e)||"").trim();if(i&&s==="")return"";let o=/ERROR: 0:(\d+)/.exec(s);if(o){let l=parseInt(o[1]);return t.toUpperCase()+`

`+s+`

`+Cp(n.getShaderSource(e),l)}else return s}function Lp(n,e){let t=Pp(e);return[`vec4 ${n}( vec4 value ) {`,`	return ${t[1]}( vec4( ${t[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var Ip={[Jo]:"Linear",[jo]:"Reinhard",[ea]:"Cineon",[ta]:"ACESFilmic",[Xr]:"AgX",[ai]:"Neutral",[na]:"Custom"};function Fp(n,e){let t=Ip[e];return t===void 0?(wt("WebGLProgram: Unsupported toneMapping:",e),"vec3 "+n+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+n+"( vec3 color ) { return "+t+"ToneMapping( color ); }"}var I5=new R;function Dp(){Wt.getLuminanceCoefficients(I5);let n=I5.x.toFixed(4),e=I5.y.toFixed(4),t=I5.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${n}, ${e}, ${t} );`,"	return dot( weights, rgb );","}"].join(`
`)}function Np(n){return[n.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",n.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(ha).join(`
`)}function Hp(n){let e=[];for(let t in n){let i=n[t];i!==!1&&e.push("#define "+t+" "+i)}return e.join(`
`)}function Up(n,e){let t={},i=n.getProgramParameter(e,n.ACTIVE_ATTRIBUTES);for(let r=0;r<i;r++){let s=n.getActiveAttrib(e,r),o=s.name,l=1;s.type===n.FLOAT_MAT2&&(l=2),s.type===n.FLOAT_MAT3&&(l=3),s.type===n.FLOAT_MAT4&&(l=4),t[o]={type:s.type,location:n.getAttribLocation(e,o),locationSize:l}}return t}function ha(n){return n!==""}function Mu(n,e){let t=e.numSpotLightShadows+e.numSpotLightMaps-e.numSpotLightShadowsWithMaps;return n.replace(/NUM_SUN_LIGHTS/g,e.numSunLights).replace(/NUM_DIR_LIGHTS/g,e.numDirLights).replace(/NUM_SPOT_LIGHTS/g,e.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,e.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,t).replace(/NUM_RECT_AREA_LIGHTS/g,e.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,e.numPointLights).replace(/NUM_HEMI_LIGHTS/g,e.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,e.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,e.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,e.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,e.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,e.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,e.numLightProbeGrids)}function bu(n,e){return n.replace(/NUM_CLIPPING_PLANES/g,e.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,e.numClippingPlanes-e.numClipIntersection)}var Bp=/^[ \t]*#include +<([\w\d./]+)>/gm;function F2(n){return n.replace(Bp,kp)}function kp(n,e){let t=Bt[e];if(t===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+e+">");return F2(t)}var Op=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function wu(n){return n.replace(Op,zp)}function zp(n,e,t,i){let r="";for(let s=parseInt(e);s<parseInt(t);s++)r+=i.replace(/\[\s*i\s*\]/g,"[ "+s+" ]").replace(/UNROLLED_LOOP_INDEX/g,s);return r}function _u(n){let e=`precision ${n.precision} float;
	precision ${n.precision} int;
	precision ${n.precision} sampler2D;
	precision ${n.precision} samplerCube;
	precision ${n.precision} sampler3D;
	precision ${n.precision} sampler2DArray;
	precision ${n.precision} sampler2DShadow;
	precision ${n.precision} samplerCubeShadow;
	precision ${n.precision} sampler2DArrayShadow;
	precision ${n.precision} isampler2D;
	precision ${n.precision} isampler3D;
	precision ${n.precision} isamplerCube;
	precision ${n.precision} isampler2DArray;
	precision ${n.precision} usampler2D;
	precision ${n.precision} usampler3D;
	precision ${n.precision} usamplerCube;
	precision ${n.precision} usampler2DArray;
	`;return n.precision==="highp"?e+=`
#define HIGH_PRECISION`:n.precision==="mediump"?e+=`
#define MEDIUM_PRECISION`:n.precision==="lowp"&&(e+=`
#define LOW_PRECISION`),e}var Vp={[Ko]:"SHADOWMAP_TYPE_PCF",[Ds]:"SHADOWMAP_TYPE_VSM"};function Gp(n){return Vp[n.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var Wp={[Hs]:"ENVMAP_MODE_REFRACTION"};function Xp(n){return n.envMap===!1?"ENVMAP_MODE_REFLECTION":Wp[n.envMapMode]||"ENVMAP_MODE_REFLECTION"}var qp={[n2]:"ENVMAP_BLENDING_MULTIPLY",[U3]:"ENVMAP_BLENDING_MIX",[B3]:"ENVMAP_BLENDING_ADD"};function Zp(n){return n.envMap===!1?"ENVMAP_BLENDING_NONE":qp[n.combine]||"ENVMAP_BLENDING_NONE"}function Yp(n,e,t,i){let r=n.getContext(),s=t.defines,o=t.vertexShader,l=t.fragmentShader,a=Gp(t),c=t.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",u=Xp(t),d=Zp(t),h=Np(t),f=Hp(s),m=r.createProgram(),E,g,p=t.glslVersion?"#version "+t.glslVersion+`
`:"";t.isRawShaderMaterial?(E=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f].filter(ha).join(`
`),E.length>0&&(E+=`
`),g=["#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f].filter(ha).join(`
`),g.length>0&&(g+=`
`)):(E=[_u(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f,t.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",t.batching?"#define USE_BATCHING":"",t.batchingColor?"#define USE_BATCHING_COLOR":"",t.instancing?"#define USE_INSTANCING":"",t.instancingColor?"#define USE_INSTANCING_COLOR":"",t.instancingMorph?"#define USE_INSTANCING_MORPH":"",t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.map?"#define USE_MAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+u:"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.displacementMap?"#define USE_DISPLACEMENTMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.mapUv?"#define MAP_UV "+t.mapUv:"",t.alphaMapUv?"#define ALPHAMAP_UV "+t.alphaMapUv:"",t.lightMapUv?"#define LIGHTMAP_UV "+t.lightMapUv:"",t.aoMapUv?"#define AOMAP_UV "+t.aoMapUv:"",t.emissiveMapUv?"#define EMISSIVEMAP_UV "+t.emissiveMapUv:"",t.bumpMapUv?"#define BUMPMAP_UV "+t.bumpMapUv:"",t.normalMapUv?"#define NORMALMAP_UV "+t.normalMapUv:"",t.displacementMapUv?"#define DISPLACEMENTMAP_UV "+t.displacementMapUv:"",t.metalnessMapUv?"#define METALNESSMAP_UV "+t.metalnessMapUv:"",t.roughnessMapUv?"#define ROUGHNESSMAP_UV "+t.roughnessMapUv:"",t.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+t.anisotropyMapUv:"",t.clearcoatMapUv?"#define CLEARCOATMAP_UV "+t.clearcoatMapUv:"",t.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+t.clearcoatNormalMapUv:"",t.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+t.clearcoatRoughnessMapUv:"",t.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+t.diffuseRoughnessMapUv:"",t.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+t.iridescenceMapUv:"",t.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+t.iridescenceThicknessMapUv:"",t.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+t.sheenColorMapUv:"",t.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+t.sheenRoughnessMapUv:"",t.specularMapUv?"#define SPECULARMAP_UV "+t.specularMapUv:"",t.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+t.specularColorMapUv:"",t.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+t.specularIntensityMapUv:"",t.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+t.transmissionMapUv:"",t.thicknessMapUv?"#define THICKNESSMAP_UV "+t.thicknessMapUv:"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexNormals?"#define HAS_NORMAL":"",t.vertexColors?"#define USE_COLOR":"",t.vertexAlphas?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.flatShading?"#define FLAT_SHADED":"",t.skinning?"#define USE_SKINNING":"",t.morphTargets?"#define USE_MORPHTARGETS":"",t.morphNormals&&t.flatShading===!1?"#define USE_MORPHNORMALS":"",t.morphColors?"#define USE_MORPHCOLORS":"",t.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+t.morphTextureStride:"",t.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+t.morphTargetsCount:"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+a:"",t.sizeAttenuation?"#define USE_SIZEATTENUATION":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ha).join(`
`),g=[_u(t),"#define SHADER_TYPE "+t.shaderType,"#define SHADER_NAME "+t.shaderName,f,t.useFog&&t.fog?"#define USE_FOG":"",t.useFog&&t.fogExp2?"#define FOG_EXP2":"",t.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",t.map?"#define USE_MAP":"",t.matcap?"#define USE_MATCAP":"",t.envMap?"#define USE_ENVMAP":"",t.envMap?"#define "+c:"",t.envMap?"#define "+u:"",t.envMap?"#define "+d:"",t.envMapPMREM?"#define ENVMAP_MAX_LOD "+t.envMapMaxLod+".0":"",t.envMapPMREM?"#define ENVMAP_SIZE "+t.envMapSize+".0":"",t.lightMap?"#define USE_LIGHTMAP":"",t.aoMap?"#define USE_AOMAP":"",t.bumpMap?"#define USE_BUMPMAP":"",t.normalMap?"#define USE_NORMALMAP":"",t.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",t.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",t.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",t.emissiveMap?"#define USE_EMISSIVEMAP":"",t.anisotropy?"#define USE_ANISOTROPY":"",t.anisotropyMap?"#define USE_ANISOTROPYMAP":"",t.clearcoat?"#define USE_CLEARCOAT":"",t.clearcoatMap?"#define USE_CLEARCOATMAP":"",t.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",t.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",t.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",t.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",t.dispersion?"#define USE_DISPERSION":"",t.retroreflection?"#define USE_RETROREFLECTION":"",t.iridescence?"#define USE_IRIDESCENCE":"",t.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",t.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",t.specularMap?"#define USE_SPECULARMAP":"",t.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",t.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",t.roughnessMap?"#define USE_ROUGHNESSMAP":"",t.metalnessMap?"#define USE_METALNESSMAP":"",t.alphaMap?"#define USE_ALPHAMAP":"",t.alphaTest?"#define USE_ALPHATEST":"",t.alphaHash?"#define USE_ALPHAHASH":"",t.sheen?"#define USE_SHEEN":"",t.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",t.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",t.transmission?"#define USE_TRANSMISSION":"",t.transmissionMap?"#define USE_TRANSMISSIONMAP":"",t.thicknessMap?"#define USE_THICKNESSMAP":"",t.vertexTangents&&t.flatShading===!1?"#define USE_TANGENT":"",t.vertexColors||t.instancingColor?"#define USE_COLOR":"",t.vertexAlphas||t.batchingColor?"#define USE_COLOR_ALPHA":"",t.vertexUv1s?"#define USE_UV1":"",t.vertexUv2s?"#define USE_UV2":"",t.vertexUv3s?"#define USE_UV3":"",t.pointsUvs?"#define USE_POINTS_UV":"",t.gradientMap?"#define USE_GRADIENTMAP":"",t.flatShading?"#define FLAT_SHADED":"",t.doubleSided?"#define DOUBLE_SIDED":"",t.flipSided?"#define FLIP_SIDED":"",t.shadowMapEnabled?"#define USE_SHADOWMAP":"",t.shadowMapEnabled?"#define "+a:"",t.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",t.numLightProbes>0?"#define USE_LIGHT_PROBES":"",t.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",t.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",t.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",t.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",t.toneMapping!==Hn?"#define TONE_MAPPING":"",t.toneMapping!==Hn?Bt.tonemapping_pars_fragment:"",t.toneMapping!==Hn?Fp("toneMapping",t.toneMapping):"",t.dithering?"#define DITHERING":"",t.opaque?"#define OPAQUE":"",Bt.colorspace_pars_fragment,Lp("linearToOutputTexel",t.outputColorSpace),Dp(),t.useDepthPacking?"#define DEPTH_PACKING "+t.depthPacking:"",`
`].filter(ha).join(`
`)),o=F2(o),o=Mu(o,t),o=bu(o,t),l=F2(l),l=Mu(l,t),l=bu(l,t),o=wu(o),l=wu(l),t.isRawShaderMaterial!==!0&&(p=`#version 300 es
`,E=[h,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+E,g=["#define varying in",t.glslVersion===p2?"":"layout(location = 0) out highp vec4 pc_fragColor;",t.glslVersion===p2?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+g);let x=p+E+o,M=p+g+l,y=yu(r,r.VERTEX_SHADER,x),w=yu(r,r.FRAGMENT_SHADER,M);r.attachShader(m,y),r.attachShader(m,w),t.index0AttributeName!==void 0?r.bindAttribLocation(m,0,t.index0AttributeName):t.hasPositionAttribute===!0&&r.bindAttribLocation(m,0,"position"),r.linkProgram(m);function b(T){if(n.debug.checkShaderErrors){let A=r.getProgramInfoLog(m)||"",C=r.getShaderInfoLog(y)||"",se=r.getShaderInfoLog(w)||"",I=A.trim(),H=C.trim(),ie=se.trim(),k=!0,X=!0;if(r.getProgramParameter(m,r.LINK_STATUS)===!1)if(k=!1,typeof n.debug.onShaderError=="function")n.debug.onShaderError(r,m,y,w);else{let ne=Eu(r,y,"vertex"),pe=Eu(r,w,"fragment");At("WebGLProgram: Shader Error "+r.getError()+" - VALIDATE_STATUS "+r.getProgramParameter(m,r.VALIDATE_STATUS)+`

Material Name: `+T.name+`
Material Type: `+T.type+`

Program Info Log: `+I+`
`+ne+`
`+pe)}else I!==""?wt("WebGLProgram: Program Info Log:",I):(H===""||ie==="")&&(X=!1);X&&(T.diagnostics={runnable:k,programLog:I,vertexShader:{log:H,prefix:E},fragmentShader:{log:ie,prefix:g}})}r.deleteShader(y),r.deleteShader(w),v=new Bs(r,m),Q=Up(r,m)}let v;this.getUniforms=function(){return v===void 0&&b(this),v};let Q;this.getAttributes=function(){return Q===void 0&&b(this),Q};let _=t.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return _===!1&&(_=r.getProgramParameter(m,Ap)),_},this.destroy=function(){i.releaseStatesOfProgram(this),r.deleteProgram(m),this.program=void 0},this.type=t.shaderType,this.name=t.shaderName,this.id=Rp++,this.cacheKey=e,this.usedTimes=1,this.program=m,this.vertexShader=y,this.fragmentShader=w,this}var $p=0,D2=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(e,t,i){let r=this._getShaderCacheForMaterial(e);return r.has(t)===!1&&(r.add(t),t.usedTimes++),r.has(i)===!1&&(r.add(i),i.usedTimes++),this}remove(e){let t=this.materialCache.get(e);for(let i of t)i.usedTimes--,i.usedTimes===0&&this.shaderCache.delete(i.code);return this.materialCache.delete(e),this}getVertexShaderStage(e){return this._getShaderStage(e.vertexShader)}getFragmentShaderStage(e){return this._getShaderStage(e.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(e){let t=this.materialCache,i=t.get(e);return i===void 0&&(i=new Set,t.set(e,i)),i}_getShaderStage(e){let t=this.shaderCache,i=t.get(e);return i===void 0&&(i=new N2(e),t.set(e,i)),i}},N2=class{constructor(e){this.id=$p++,this.code=e,this.usedTimes=0}};function Kp(n){return n===ur||n===la||n===ca}function Jp(n,e,t,i,r,s){let o=new Po,l=new D2,a=new Set,c=[],u=new Map,d=i.logarithmicDepthBuffer,h={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function f(v){return a.add(v),v===0?"uv":`uv${v}`}function m(v,Q,_,T,A,C){let se=T.fog,I=A.geometry,H=v.isMeshStandardMaterial||v.isMeshLambertMaterial||v.isMeshPhongMaterial?T.environment:null,ie=v.isMeshStandardMaterial||v.isMeshLambertMaterial&&!v.envMap||v.isMeshPhongMaterial&&!v.envMap,k=e.get(v.envMap||H,ie),X=h[v.type],ne=i.precision;v.precision!==null&&(ne=i.getMaxPrecision(v.precision),ne!==v.precision&&wt("WebGLProgram.getParameters:",v.precision,"not supported, using",ne,"instead."));let pe=I.morphAttributes.position||I.morphAttributes.normal||I.morphAttributes.color,xe=pe!==void 0?pe.length:0,Fe=0;I.morphAttributes.position!==void 0&&(Fe=1),I.morphAttributes.normal!==void 0&&(Fe=2),I.morphAttributes.color!==void 0&&(Fe=3);let ze,Pe,ue,me;if(X){let qe=bi[X];ze=qe.vertexShader,Pe=qe.fragmentShader}else{ze=v.vertexShader,Pe=v.fragmentShader;let qe=l.getVertexShaderStage(v),bt=l.getFragmentShaderStage(v);l.update(v,qe,bt),ue=qe.id,me=bt.id}let W=n.getRenderTarget(),O=n.state.buffers.depth.getReversed(),P=A.isInstancedMesh===!0,B=A.isBatchedMesh===!0,oe=!!v.map,J=!!v.matcap,ce=!!k,L=ce&&k.isPMREMTexture===!0,ee=!!v.aoMap,re=!!v.lightMap,N=!!v.bumpMap&&v.wireframe===!1,te=!!v.normalMap,he=!!v.displacementMap,V=!!v.emissiveMap,G=!!v.metalnessMap,j=!!v.roughnessMap,le=v.anisotropy>0,Y=v.clearcoat>0,Ne=v.diffuseRoughness>0,Ue=v.dispersion>0,ye=v.retroreflectivity>0,U=v.iridescence>0,fe=v.sheen>0,be=v.transmission>0,de=le&&!!v.anisotropyMap,D=Y&&!!v.clearcoatMap,S=Y&&!!v.clearcoatNormalMap,$=Y&&!!v.clearcoatRoughnessMap,_e=Ne&&!!v.diffuseRoughnessMap,we=U&&!!v.iridescenceMap,ke=U&&!!v.iridescenceThicknessMap,Le=fe&&!!v.sheenColorMap,z=fe&&!!v.sheenRoughnessMap,q=!!v.specularMap,ve=!!v.specularColorMap,K=!!v.specularIntensityMap,Te=be&&!!v.transmissionMap,ge=be&&!!v.thicknessMap,Z=!!v.gradientMap,Qe=!!v.alphaMap,Se=v.alphaTest>0,Be=!!v.alphaHash,$e=!!v.extensions,Me=Hn;v.toneMapped&&(W===null||W.isXRRenderTarget===!0)&&(Me=n.toneMapping);let Ge=L?k.isCompressedCubeTexture?k.image[0].mipmaps:k.mipmaps:null,Xe={shaderID:X,shaderType:v.type,shaderName:v.name,vertexShader:ze,fragmentShader:Pe,defines:v.defines,customVertexShaderID:ue,customFragmentShaderID:me,isRawShaderMaterial:v.isRawShaderMaterial===!0,glslVersion:v.glslVersion,precision:ne,batching:B,batchingColor:B&&A._colorsTexture!==null,instancing:P,instancingColor:P&&A.instanceColor!==null,instancingMorph:P&&A.morphTexture!==null,outputColorSpace:W===null?n.outputColorSpace:W.isXRRenderTarget===!0?W.texture.colorSpace:Wt.workingColorSpace,alphaToCoverage:!!v.alphaToCoverage,map:oe,matcap:J,envMap:ce,envMapMode:ce&&k.mapping,envMapPMREM:L,envMapMaxLod:L?Ge.length-1:null,envMapSize:L?Ge[0].width:null,aoMap:ee,lightMap:re,bumpMap:N,normalMap:te,displacementMap:he,emissiveMap:V,normalMapObjectSpace:te&&v.normalMapType===z3,normalMapTangentSpace:te&&v.normalMapType===u2,packedNormalMap:te&&v.normalMapType===u2&&Kp(v.normalMap.format),metalnessMap:G,roughnessMap:j,anisotropy:le,anisotropyMap:de,clearcoat:Y,clearcoatMap:D,clearcoatNormalMap:S,clearcoatRoughnessMap:$,diffuseRoughness:Ne,diffuseRoughnessMap:_e,dispersion:Ue,retroreflection:ye,iridescence:U,iridescenceMap:we,iridescenceThicknessMap:ke,sheen:fe,sheenColorMap:Le,sheenRoughnessMap:z,specularMap:q,specularColorMap:ve,specularIntensityMap:K,transmission:be,transmissionMap:Te,thicknessMap:ge,gradientMap:Z,opaque:v.transparent===!1&&v.blending===Ns&&v.alphaToCoverage===!1,alphaMap:Qe,alphaTest:Se,alphaHash:Be,combine:v.combine,mapUv:oe&&f(v.map.channel),aoMapUv:ee&&f(v.aoMap.channel),lightMapUv:re&&f(v.lightMap.channel),bumpMapUv:N&&f(v.bumpMap.channel),normalMapUv:te&&f(v.normalMap.channel),displacementMapUv:he&&f(v.displacementMap.channel),emissiveMapUv:V&&f(v.emissiveMap.channel),metalnessMapUv:G&&f(v.metalnessMap.channel),roughnessMapUv:j&&f(v.roughnessMap.channel),anisotropyMapUv:de&&f(v.anisotropyMap.channel),clearcoatMapUv:D&&f(v.clearcoatMap.channel),clearcoatNormalMapUv:S&&f(v.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:$&&f(v.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:_e&&f(v.diffuseRoughnessMap.channel),iridescenceMapUv:we&&f(v.iridescenceMap.channel),iridescenceThicknessMapUv:ke&&f(v.iridescenceThicknessMap.channel),sheenColorMapUv:Le&&f(v.sheenColorMap.channel),sheenRoughnessMapUv:z&&f(v.sheenRoughnessMap.channel),specularMapUv:q&&f(v.specularMap.channel),specularColorMapUv:ve&&f(v.specularColorMap.channel),specularIntensityMapUv:K&&f(v.specularIntensityMap.channel),transmissionMapUv:Te&&f(v.transmissionMap.channel),thicknessMapUv:ge&&f(v.thicknessMap.channel),alphaMapUv:Qe&&f(v.alphaMap.channel),vertexTangents:!!I.attributes.tangent&&(te||le),vertexNormals:!!I.attributes.normal,vertexColors:v.vertexColors,vertexAlphas:v.vertexColors===!0&&!!I.attributes.color&&I.attributes.color.itemSize===4,pointsUvs:A.isPoints===!0&&!!I.attributes.uv&&(oe||Qe),fog:!!se,useFog:v.fog===!0,fogExp2:!!se&&se.isFogExp2,flatShading:v.wireframe===!1&&(v.flatShading===!0||I.attributes.normal===void 0&&te===!1&&(v.isMeshLambertMaterial||v.isMeshPhongMaterial||v.isMeshStandardMaterial||v.isMeshPhysicalMaterial)),sizeAttenuation:v.sizeAttenuation===!0,logarithmicDepthBuffer:d,reversedDepthBuffer:O,skinning:A.isSkinnedMesh===!0,hasPositionAttribute:I.attributes.position!==void 0,morphTargets:I.morphAttributes.position!==void 0,morphNormals:I.morphAttributes.normal!==void 0,morphColors:I.morphAttributes.color!==void 0,morphTargetsCount:xe,morphTextureStride:Fe,numSunLights:Q.sun.length,numDirLights:Q.directional.length,numPointLights:Q.point.length,numSpotLights:Q.spot.length,numSpotLightMaps:Q.spotLightMap.length,numRectAreaLights:Q.rectArea.length,numHemiLights:Q.hemi.length,numSunLightShadows:Q.sunShadowMap.length,numDirLightShadows:Q.directionalShadowMap.length,numPointLightShadows:Q.pointShadowMap.length,numSpotLightShadows:Q.spotShadowMap.length,numSpotLightShadowsWithMaps:Q.numSpotLightShadowsWithMaps,numLightProbes:Q.numLightProbes,numLightProbeGrids:C.filter(qe=>qe.texture!==null).length,numClippingPlanes:s.numPlanes,numClipIntersection:s.numIntersection,dithering:v.dithering,shadowMapEnabled:n.shadowMap.enabled&&_.length>0,shadowMapType:n.shadowMap.type,toneMapping:Me,decodeVideoTexture:oe&&v.map.isVideoTexture===!0&&Wt.getTransfer(v.map.colorSpace)===t0,decodeVideoTextureEmissive:V&&v.emissiveMap.isVideoTexture===!0&&Wt.getTransfer(v.emissiveMap.colorSpace)===t0,premultipliedAlpha:v.premultipliedAlpha,doubleSided:v.side===mt,flipSided:v.side===l0,useDepthPacking:v.depthPacking>=0,depthPacking:v.depthPacking||0,index0AttributeName:v.index0AttributeName,extensionClipCullDistance:$e&&v.extensions.clipCullDistance===!0&&t.has("WEBGL_clip_cull_distance"),extensionMultiDraw:($e&&v.extensions.multiDraw===!0||B)&&t.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:t.has("KHR_parallel_shader_compile"),customProgramCacheKey:v.customProgramCacheKey()};return Xe.vertexUv1s=a.has(1),Xe.vertexUv2s=a.has(2),Xe.vertexUv3s=a.has(3),a.clear(),Xe}function E(v){let Q=[];if(v.shaderID?Q.push(v.shaderID):(Q.push(v.customVertexShaderID),Q.push(v.customFragmentShaderID)),v.defines!==void 0)for(let _ in v.defines)Q.push(_),Q.push(v.defines[_]);return v.isRawShaderMaterial===!1&&(g(Q,v),p(Q,v),Q.push(n.outputColorSpace)),Q.push(v.customProgramCacheKey),Q.join()}function g(v,Q){v.push(Q.precision),v.push(Q.outputColorSpace),v.push(Q.envMapMode),v.push(Q.envMapPMREM),v.push(Q.envMapMaxLod),v.push(Q.envMapSize),v.push(Q.mapUv),v.push(Q.alphaMapUv),v.push(Q.lightMapUv),v.push(Q.aoMapUv),v.push(Q.bumpMapUv),v.push(Q.normalMapUv),v.push(Q.displacementMapUv),v.push(Q.emissiveMapUv),v.push(Q.metalnessMapUv),v.push(Q.roughnessMapUv),v.push(Q.anisotropyMapUv),v.push(Q.clearcoatMapUv),v.push(Q.clearcoatNormalMapUv),v.push(Q.clearcoatRoughnessMapUv),v.push(Q.diffuseRoughnessMapUv),v.push(Q.iridescenceMapUv),v.push(Q.iridescenceThicknessMapUv),v.push(Q.sheenColorMapUv),v.push(Q.sheenRoughnessMapUv),v.push(Q.specularMapUv),v.push(Q.specularColorMapUv),v.push(Q.specularIntensityMapUv),v.push(Q.transmissionMapUv),v.push(Q.thicknessMapUv),v.push(Q.combine),v.push(Q.fogExp2),v.push(Q.sizeAttenuation),v.push(Q.morphTargetsCount),v.push(Q.numSunLights),v.push(Q.numDirLights),v.push(Q.numPointLights),v.push(Q.numSpotLights),v.push(Q.numSpotLightMaps),v.push(Q.numHemiLights),v.push(Q.numRectAreaLights),v.push(Q.numSunLightShadows),v.push(Q.numDirLightShadows),v.push(Q.numPointLightShadows),v.push(Q.numSpotLightShadows),v.push(Q.numSpotLightShadowsWithMaps),v.push(Q.numLightProbes),v.push(Q.numLightProbeGrids),v.push(Q.shadowMapType),v.push(Q.toneMapping),v.push(Q.numClippingPlanes),v.push(Q.numClipIntersection),v.push(Q.depthPacking)}function p(v,Q){o.disableAll(),Q.instancing&&o.enable(0),Q.instancingColor&&o.enable(1),Q.instancingMorph&&o.enable(2),Q.matcap&&o.enable(3),Q.envMap&&o.enable(4),Q.normalMapObjectSpace&&o.enable(5),Q.normalMapTangentSpace&&o.enable(6),Q.clearcoat&&o.enable(7),Q.iridescence&&o.enable(8),Q.alphaTest&&o.enable(9),Q.vertexColors&&o.enable(10),Q.vertexAlphas&&o.enable(11),Q.vertexUv1s&&o.enable(12),Q.vertexUv2s&&o.enable(13),Q.vertexUv3s&&o.enable(14),Q.vertexTangents&&o.enable(15),Q.anisotropy&&o.enable(16),Q.alphaHash&&o.enable(17),Q.batching&&o.enable(18),Q.dispersion&&o.enable(19),Q.retroreflection&&o.enable(24),Q.diffuseRoughness&&o.enable(25),Q.batchingColor&&o.enable(20),Q.gradientMap&&o.enable(21),Q.packedNormalMap&&o.enable(22),Q.vertexNormals&&o.enable(23),v.push(o.mask),o.disableAll(),Q.fog&&o.enable(0),Q.useFog&&o.enable(1),Q.flatShading&&o.enable(2),Q.logarithmicDepthBuffer&&o.enable(3),Q.reversedDepthBuffer&&o.enable(4),Q.skinning&&o.enable(5),Q.morphTargets&&o.enable(6),Q.morphNormals&&o.enable(7),Q.morphColors&&o.enable(8),Q.premultipliedAlpha&&o.enable(9),Q.shadowMapEnabled&&o.enable(10),Q.doubleSided&&o.enable(11),Q.flipSided&&o.enable(12),Q.useDepthPacking&&o.enable(13),Q.dithering&&o.enable(14),Q.transmission&&o.enable(15),Q.sheen&&o.enable(16),Q.opaque&&o.enable(17),Q.pointsUvs&&o.enable(18),Q.decodeVideoTexture&&o.enable(19),Q.decodeVideoTextureEmissive&&o.enable(20),Q.alphaToCoverage&&o.enable(21),Q.numLightProbeGrids>0&&o.enable(22),Q.hasPositionAttribute&&o.enable(23),v.push(o.mask)}function x(v){let Q=h[v.type],_;if(Q){let T=bi[Q];_=ci.clone(T.uniforms)}else _=v.uniforms;return _}function M(v,Q){let _=u.get(Q);return _!==void 0?++_.usedTimes:(_=new Yp(n,Q,v,r),c.push(_),u.set(Q,_)),_}function y(v){if(--v.usedTimes===0){let Q=c.indexOf(v);c[Q]=c[c.length-1],c.pop(),u.delete(v.cacheKey),v.destroy()}}function w(v){l.remove(v)}function b(){l.dispose()}return{getParameters:m,getProgramCacheKey:E,getUniforms:x,acquireProgram:M,releaseProgram:y,releaseShaderCache:w,programs:c,dispose:b}}function jp(){let n=new WeakMap;function e(o){return n.has(o)}function t(o){let l=n.get(o);return l===void 0&&(l={},n.set(o,l)),l}function i(o){n.delete(o)}function r(o,l,a){n.get(o)[l]=a}function s(){n=new WeakMap}return{has:e,get:t,remove:i,update:r,dispose:s}}function e8(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.material.id!==e.material.id?n.material.id-e.material.id:n.materialVariant!==e.materialVariant?n.materialVariant-e.materialVariant:n.z!==e.z?n.z-e.z:n.id-e.id}function Su(n,e){return n.groupOrder!==e.groupOrder?n.groupOrder-e.groupOrder:n.renderOrder!==e.renderOrder?n.renderOrder-e.renderOrder:n.z!==e.z?e.z-n.z:n.id-e.id}function Tu(){let n=[],e=0,t=[],i=[],r=[];function s(){e=0,t.length=0,i.length=0,r.length=0}function o(h){let f=0;return h.isInstancedMesh&&(f+=2),h.isSkinnedMesh&&(f+=1),f}function l(h,f,m,E,g,p){let x=n[e];return x===void 0?(x={id:h.id,object:h,geometry:f,material:m,materialVariant:o(h),groupOrder:E,renderOrder:h.renderOrder,z:g,group:p},n[e]=x):(x.id=h.id,x.object=h,x.geometry=f,x.material=m,x.materialVariant=o(h),x.groupOrder=E,x.renderOrder=h.renderOrder,x.z=g,x.group=p),e++,x}function a(h,f,m,E,g,p,x){x.reversedDepth===!0&&(g=-g);let M=l(h,f,m,E,g,p);m.transmission>0?i.push(M):m.transparent===!0?r.push(M):t.push(M)}function c(h,f,m,E,g,p){let x=l(h,f,m,E,g,p);m.transmission>0?i.unshift(x):m.transparent===!0?r.unshift(x):t.unshift(x)}function u(h,f){t.length>1&&t.sort(h||e8),i.length>1&&i.sort(f||Su),r.length>1&&r.sort(f||Su)}function d(){for(let h=e,f=n.length;h<f;h++){let m=n[h];if(m.id===null)break;m.id=null,m.object=null,m.geometry=null,m.material=null,m.group=null}}return{opaque:t,transmissive:i,transparent:r,init:s,push:a,unshift:c,finish:d,sort:u}}function t8(){let n=new WeakMap;function e(i,r){let s=n.get(i),o;return s===void 0?(o=new Tu,n.set(i,[o])):r>=s.length?(o=new Tu,s.push(o)):o=s[r],o}function t(){n=new WeakMap}return{get:e,dispose:t}}function n8(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={direction:new R,color:new Ve};break;case"SpotLight":t={position:new R,direction:new R,color:new Ve,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":t={position:new R,color:new Ve,distance:0,decay:0};break;case"HemisphereLight":t={direction:new R,skyColor:new Ve,groundColor:new Ve};break;case"RectAreaLight":t={color:new Ve,position:new R,halfWidth:new R,halfHeight:new R};break}return n[e.id]=t,t}}}function i8(){let n={};return{get:function(e){if(n[e.id]!==void 0)return n[e.id];let t;switch(e.type){case"SunLight":case"DirectionalLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new De};break;case"SpotLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new De};break;case"PointLight":t={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new De,shadowCameraNear:1,shadowCameraFar:1e3};break}return n[e.id]=t,t}}}var r8=0;function s8(n,e){return(e.castShadow?2:0)-(n.castShadow?2:0)+(e.map?1:0)-(n.map?1:0)}function o8(n){let e=new n8,t=i8(),i={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let c=0;c<9;c++)i.probe.push(new R);let r=new R,s=new Mt,o=new Mt;function l(c){let u=0,d=0,h=0;for(let C=0;C<9;C++)i.probe[C].set(0,0,0);let f=0,m=0,E=0,g=0,p=0,x=0,M=0,y=0,w=0,b=0,v=0,Q=0,_=0,T=0;c.sort(s8);for(let C=0,se=c.length;C<se;C++){let I=c[C],H=I.color,ie=I.intensity,k=I.distance,X=null;if(I.shadow&&I.shadow.map&&(I.shadow.map.texture.format===ur?X=I.shadow.map.texture:X=I.shadow.map.depthTexture||I.shadow.map.texture),I.isAmbientLight)u+=H.r*ie,d+=H.g*ie,h+=H.b*ie;else if(I.isLightProbe){for(let ne=0;ne<9;ne++)i.probe[ne].addScaledVector(I.sh.coefficients[ne],ie);T++}else if(I.isSunLight){let ne=e.get(I);if(ne.color.copy(I.color).multiplyScalar(I.intensity),I.castShadow){let pe=I.shadow,xe=t.get(I);xe.shadowIntensity=pe.intensity,xe.shadowBias=pe.bias,xe.shadowNormalBias=pe.normalBias,xe.shadowRadius=pe.radius,xe.shadowMapSize.copy(pe.mapSize).multiply(pe.getFrameExtents()),i.sunShadow[m]=xe,i.sunShadowMap[m]=X;let Fe=pe.getViewportCount();for(let ze=0;ze<Fe;ze++)i.sunShadowMatrix[E+ze]=pe.getMatrix(ze),i.sunShadowCascade[E+ze]=pe._cascadeData[ze];E+=Fe,m++}i.sun[f]=ne,f++}else if(I.isDirectionalLight){let ne=e.get(I);if(ne.color.copy(I.color).multiplyScalar(I.intensity),I.castShadow){let pe=I.shadow,xe=t.get(I);xe.shadowIntensity=pe.intensity,xe.shadowBias=pe.bias,xe.shadowNormalBias=pe.normalBias,xe.shadowRadius=pe.radius,xe.shadowMapSize=pe.mapSize,i.directionalShadow[g]=xe,i.directionalShadowMap[g]=X,i.directionalShadowMatrix[g]=I.shadow.matrix,w++}i.directional[g]=ne,g++}else if(I.isSpotLight){let ne=e.get(I);ne.position.setFromMatrixPosition(I.matrixWorld),ne.color.copy(H).multiplyScalar(ie),ne.distance=k,ne.coneCos=Math.cos(I.angle),ne.penumbraCos=Math.cos(I.angle*(1-I.penumbra)),ne.decay=I.decay,i.spot[x]=ne;let pe=I.shadow;if(I.map&&(i.spotLightMap[Q]=I.map,Q++,pe.updateMatrices(I),I.castShadow&&_++),i.spotLightMatrix[x]=pe.matrix,I.castShadow){let xe=t.get(I);xe.shadowIntensity=pe.intensity,xe.shadowBias=pe.bias,xe.shadowNormalBias=pe.normalBias,xe.shadowRadius=pe.radius,xe.shadowMapSize=pe.mapSize,i.spotShadow[x]=xe,i.spotShadowMap[x]=X,v++}x++}else if(I.isRectAreaLight){let ne=e.get(I);ne.color.copy(H).multiplyScalar(ie),ne.halfWidth.set(I.width*.5,0,0),ne.halfHeight.set(0,I.height*.5,0),i.rectArea[M]=ne,M++}else if(I.isPointLight){let ne=e.get(I);if(ne.color.copy(I.color).multiplyScalar(I.intensity),ne.distance=I.distance,ne.decay=I.decay,I.castShadow){let pe=I.shadow,xe=t.get(I);xe.shadowIntensity=pe.intensity,xe.shadowBias=pe.bias,xe.shadowNormalBias=pe.normalBias,xe.shadowRadius=pe.radius,xe.shadowMapSize=pe.mapSize,xe.shadowCameraNear=pe.camera.near,xe.shadowCameraFar=pe.camera.far,i.pointShadow[p]=xe,i.pointShadowMap[p]=X,i.pointShadowMatrix[p]=I.shadow.matrix,b++}i.point[p]=ne,p++}else if(I.isHemisphereLight){let ne=e.get(I);ne.skyColor.copy(I.color).multiplyScalar(ie),ne.groundColor.copy(I.groundColor).multiplyScalar(ie),i.hemi[y]=ne,y++}}M>0&&(n.has("OES_texture_float_linear")===!0?(i.rectAreaLTC1=at.LTC_FLOAT_1,i.rectAreaLTC2=at.LTC_FLOAT_2):(i.rectAreaLTC1=at.LTC_HALF_1,i.rectAreaLTC2=at.LTC_HALF_2)),i.ambient[0]=u,i.ambient[1]=d,i.ambient[2]=h;let A=i.hash;(A.sunLength!==f||A.directionalLength!==g||A.pointLength!==p||A.spotLength!==x||A.rectAreaLength!==M||A.hemiLength!==y||A.numSunShadows!==m||A.numDirectionalShadows!==w||A.numPointShadows!==b||A.numSpotShadows!==v||A.numSpotMaps!==Q||A.numLightProbes!==T)&&(i.sun.length=f,i.directional.length=g,i.spot.length=x,i.rectArea.length=M,i.point.length=p,i.hemi.length=y,i.sunShadow.length=m,i.sunShadowMap.length=m,i.sunShadowMatrix.length=E,i.sunShadowCascade.length=E,i.directionalShadow.length=w,i.directionalShadowMap.length=w,i.directionalShadowMatrix.length=w,i.pointShadow.length=b,i.pointShadowMap.length=b,i.pointShadowMatrix.length=b,i.spotShadow.length=v,i.spotShadowMap.length=v,i.spotLightMatrix.length=v+Q-_,i.spotLightMap.length=Q,i.numSpotLightShadowsWithMaps=_,i.numLightProbes=T,A.sunLength=f,A.directionalLength=g,A.pointLength=p,A.spotLength=x,A.rectAreaLength=M,A.hemiLength=y,A.numSunShadows=m,A.numDirectionalShadows=w,A.numPointShadows=b,A.numSpotShadows=v,A.numSpotMaps=Q,A.numLightProbes=T,i.version=r8++)}function a(c,u){let d=0,h=0,f=0,m=0,E=0,g=0,p=u.matrixWorldInverse;for(let x=0,M=c.length;x<M;x++){let y=c[x];if(y.isSunLight){let w=i.sun[d];w.direction.setFromMatrixPosition(y.matrixWorld),w.direction.transformDirection(p),d++}else if(y.isDirectionalLight){let w=i.directional[h];w.direction.setFromMatrixPosition(y.matrixWorld),r.setFromMatrixPosition(y.target.matrixWorld),w.direction.sub(r),w.direction.transformDirection(p),h++}else if(y.isSpotLight){let w=i.spot[m];w.position.setFromMatrixPosition(y.matrixWorld),w.position.applyMatrix4(p),w.direction.setFromMatrixPosition(y.matrixWorld),r.setFromMatrixPosition(y.target.matrixWorld),w.direction.sub(r),w.direction.transformDirection(p),m++}else if(y.isRectAreaLight){let w=i.rectArea[E];w.position.setFromMatrixPosition(y.matrixWorld),w.position.applyMatrix4(p),o.identity(),s.copy(y.matrixWorld),s.premultiply(p),o.extractRotation(s),w.halfWidth.set(y.width*.5,0,0),w.halfHeight.set(0,y.height*.5,0),w.halfWidth.applyMatrix4(o),w.halfHeight.applyMatrix4(o),E++}else if(y.isPointLight){let w=i.point[f];w.position.setFromMatrixPosition(y.matrixWorld),w.position.applyMatrix4(p),f++}else if(y.isHemisphereLight){let w=i.hemi[g];w.direction.setFromMatrixPosition(y.matrixWorld),w.direction.transformDirection(p),g++}}}return{setup:l,setupView:a,state:i}}function Au(n){let e=new o8(n),t=[],i=[],r=[];function s(d){u.camera=d,t.length=0,i.length=0,r.length=0}function o(d){d.isLightProbeGrid?r.push(d):t.push(d)}function l(d){i.push(d)}function a(){e.setup(t),r.sort((d,h)=>d.priority-h.priority||d.id-h.id)}function c(d){e.setupView(t,d)}let u={lightsArray:t,shadowsArray:i,lightProbeGridArray:r,camera:null,lights:e,transmissionRenderTarget:{},textureUnits:0};return{init:s,state:u,setupLights:a,setupLightsView:c,pushLight:o,pushShadow:l}}function a8(n){let e=new WeakMap;function t(r,s=0){let o=e.get(r),l;return o===void 0?(l=new Au(n),e.set(r,[l])):s>=o.length?(l=new Au(n),o.push(l)):l=o[s],l}function i(){e=new WeakMap}return{get:t,dispose:i}}var l8=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,c8=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,u8=[new R(1,0,0),new R(-1,0,0),new R(0,1,0),new R(0,-1,0),new R(0,0,1),new R(0,0,-1)],h8=[new R(0,-1,0),new R(0,-1,0),new R(0,0,1),new R(0,0,-1),new R(0,-1,0),new R(0,-1,0)],Ru=new Mt,ua=new R,C2=new R;function d8(n,e,t){let i=new Br,r=new De,s=new De,o=new Ut,l=new I1,a=new F1,c={},u=t.maxTextureSize,d={[Mn]:l0,[l0]:Mn,[mt]:mt},h=new Ye({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new De},radius:{value:4}},vertexShader:l8,fragmentShader:c8}),f=h.clone();f.defines.HORIZONTAL_PASS=1;let m=new ct;m.setAttribute("position",new ut(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let E=new Ae(m,h),g=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Ko;let p=this.type;this.render=function(b,v,Q){if(g.enabled===!1||g.autoUpdate===!1&&g.needsUpdate===!1||b.length===0)return;this.type===E3&&(wt("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=Ko);let _=n.getRenderTarget(),T=n.getActiveCubeFace(),A=n.getActiveMipmapLevel(),C=n.state;C.setBlending(Wi),C.buffers.depth.getReversed()===!0?C.buffers.color.setClear(0,0,0,0):C.buffers.color.setClear(1,1,1,1),C.buffers.depth.setTest(!0),C.setScissorTest(!1);let se=p!==this.type;se&&v.traverse(function(I){I.material&&(Array.isArray(I.material)?I.material.forEach(H=>H.needsUpdate=!0):I.material.needsUpdate=!0)});for(let I=0,H=b.length;I<H;I++){let ie=b[I],k=ie.shadow;if(k===void 0){wt("WebGLShadowMap:",ie,"has no shadow.");continue}if(k.autoUpdate===!1&&k.needsUpdate===!1)continue;r.copy(k.mapSize);let X=k.getFrameExtents();r.multiply(X),s.copy(k.mapSize),(r.x>u||r.y>u)&&(r.x>u&&(s.x=Math.floor(u/X.x),r.x=s.x*X.x,k.mapSize.x=s.x),r.y>u&&(s.y=Math.floor(u/X.y),r.y=s.y*X.y,k.mapSize.y=s.y));let ne=n.state.buffers.depth.getReversed();if(k.camera._reversedDepth=ne,k.map===null||se===!0){if(k.map!==null&&(k.map.depthTexture!==null&&(k.map.depthTexture.dispose(),k.map.depthTexture=null),k.map.dispose()),this.type===Ds){if(ie.isPointLight){wt("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}k.map=new qt(r.x,r.y,{format:ur,type:o0,minFilter:M0,magFilter:M0,generateMipmaps:!1}),k.map.texture.name=ie.name+".shadowMap",k.map.depthTexture=new si(r.x,r.y,$n),k.map.depthTexture.name=ie.name+".shadowMapDepth",k.map.depthTexture.format=Oi,k.map.depthTexture.compareFunction=null,k.map.depthTexture.minFilter=G0,k.map.depthTexture.magFilter=G0}else ie.isPointLight?(k.map=new da(r.x),k.map.depthTexture=new Do(r.x,li)):(k.map=new qt(r.x,r.y),k.map.depthTexture=new si(r.x,r.y,li)),k.map.depthTexture.name=ie.name+".shadowMap",k.map.depthTexture.format=Oi,this.type===Ko?(k.map.depthTexture.compareFunction=ne?d2:h2,k.map.depthTexture.minFilter=M0,k.map.depthTexture.magFilter=M0):(k.map.depthTexture.compareFunction=null,k.map.depthTexture.minFilter=G0,k.map.depthTexture.magFilter=G0);k.camera.updateProjectionMatrix()}k.map.isWebGLCubeRenderTarget!==!0&&(k.map.width!==r.x||k.map.height!==r.y)&&k.map.setSize(r.x,r.y);let pe=k.map.isWebGLCubeRenderTarget?6:k.getViewportCount();ie.isPointLight!==!0&&k.updateMatrices(ie,Q);let xe=(k.camera.layers.mask&4294967294)!==0?k.camera.layers:Q.layers;for(let Fe=0;Fe<pe;Fe++){let ze=k.getCamera(Fe);if(ie.isPointLight){let Pe=k.camera,ue=k.matrix,me=ie.distance||Pe.far;me!==Pe.far&&(Pe.far=me,Pe.updateProjectionMatrix()),ua.setFromMatrixPosition(ie.matrixWorld),Pe.position.copy(ua),C2.copy(Pe.position),C2.add(u8[Fe]),Pe.up.copy(h8[Fe]),Pe.lookAt(C2),Pe.updateMatrixWorld(),ue.makeTranslation(-ua.x,-ua.y,-ua.z),Ru.multiplyMatrices(Pe.projectionMatrix,Pe.matrixWorldInverse),k._frustum.setFromProjectionMatrix(Ru,Pe.coordinateSystem,Pe.reversedDepth)}if(k.map.isWebGLCubeRenderTarget)n.setRenderTarget(k.map,Fe),n.clear();else{Fe===0&&(n.setRenderTarget(k.map),n.clear());let Pe=k.getViewport(Fe);o.set(s.x*Pe.x,s.y*Pe.y,s.x*Pe.z,s.y*Pe.w),C.viewport(o)}i=k.getFrustum(Fe),y(v,Q,ze,ie,xe,this.type)}k.isPointLightShadow!==!0&&this.type===Ds&&x(k,Q),k.needsUpdate=!1}p=this.type,g.needsUpdate=!1,n.setRenderTarget(_,T,A)};function x(b,v){let Q=e.update(E);h.defines.VSM_SAMPLES!==b.blurSamples&&(h.defines.VSM_SAMPLES=b.blurSamples,f.defines.VSM_SAMPLES=b.blurSamples,h.needsUpdate=!0,f.needsUpdate=!0),b.mapPass===null?b.mapPass=new qt(r.x,r.y,{format:ur,type:o0}):(b.mapPass.width!==b.map.width||b.mapPass.height!==b.map.height)&&b.mapPass.setSize(b.map.width,b.map.height),h.uniforms.shadow_pass.value=b.map.depthTexture,h.uniforms.resolution.value.set(b.map.width,b.map.height),h.uniforms.radius.value=b.radius,n.setRenderTarget(b.mapPass),n.clear(),n.renderBufferDirect(v,null,Q,h,E,null),f.uniforms.shadow_pass.value=b.mapPass.texture,f.uniforms.resolution.value.set(b.map.width,b.map.height),f.uniforms.radius.value=b.radius,n.setRenderTarget(b.map),n.clear(),n.renderBufferDirect(v,null,Q,f,E,null)}function M(b,v,Q,_){let T=null,A=Q.isPointLight===!0?b.customDistanceMaterial:b.customDepthMaterial;if(A!==void 0)T=A;else if(T=Q.isPointLight===!0?a:l,n.localClippingEnabled&&v.clipShadows===!0&&Array.isArray(v.clippingPlanes)&&v.clippingPlanes.length!==0||v.displacementMap&&v.displacementScale!==0||v.alphaMap&&v.alphaTest>0||v.map&&v.alphaTest>0||v.alphaToCoverage===!0){let C=T.uuid,se=v.uuid,I=c[C];I===void 0&&(I={},c[C]=I);let H=I[se];H===void 0&&(H=T.clone(),I[se]=H,v.addEventListener("dispose",w)),T=H}if(T.visible=v.visible,T.wireframe=v.wireframe,_===Ds?T.side=v.shadowSide!==null?v.shadowSide:v.side:T.side=v.shadowSide!==null?v.shadowSide:d[v.side],T.alphaMap=v.alphaMap,T.alphaTest=v.alphaToCoverage===!0?.5:v.alphaTest,T.map=v.map,T.clipShadows=v.clipShadows,T.clippingPlanes=v.clippingPlanes,T.clipIntersection=v.clipIntersection,T.displacementMap=v.displacementMap,T.displacementScale=v.displacementScale,T.displacementBias=v.displacementBias,T.wireframeLinewidth=v.wireframeLinewidth,T.linewidth=v.linewidth,Q.isPointLight===!0&&T.isMeshDistanceMaterial===!0){let C=n.properties.get(T);C.light=Q}return T}function y(b,v,Q,_,T,A){if(b.visible===!1)return;if(b.layers.test(T)&&(b.isMesh||b.isLine||b.isPoints)&&(b.castShadow||b.receiveShadow&&A===Ds)&&(!b.frustumCulled||b.intersectsFrustum(i))){b.modelViewMatrix.multiplyMatrices(Q.matrixWorldInverse,b.matrixWorld);let I=e.update(b),H=b.material;if(Array.isArray(H)){let ie=I.groups;for(let k=0,X=ie.length;k<X;k++){let ne=ie[k],pe=H[ne.materialIndex];if(pe&&pe.visible){let xe=M(b,pe,_,A);b.onBeforeShadow(n,b,v,Q,I,xe,ne),n.renderBufferDirect(Q,null,I,xe,b,ne),b.onAfterShadow(n,b,v,Q,I,xe,ne)}}}else if(H.visible){let ie=M(b,H,_,A);b.onBeforeShadow(n,b,v,Q,I,ie,null),n.renderBufferDirect(Q,null,I,ie,b,null),b.onAfterShadow(n,b,v,Q,I,ie,null)}}let se=b.children;for(let I=0,H=se.length;I<H;I++)y(se[I],v,Q,_,T,A)}function w(b){b.target.removeEventListener("dispose",w);for(let Q in c){let _=c[Q],T=b.target.uuid;T in _&&(_[T].dispose(),delete _[T])}}}function f8(n,e){function t(){let K=!1,Te=new Ut,ge=null,Z=new Ut(0,0,0,0);return{setMask:function(Qe){ge!==Qe&&!K&&(n.colorMask(Qe,Qe,Qe,Qe),ge=Qe)},setLocked:function(Qe){K=Qe},setClear:function(Qe,Se,Be,$e,Me){Me===!0&&(Qe*=$e,Se*=$e,Be*=$e),Te.set(Qe,Se,Be,$e),Z.equals(Te)===!1&&(n.clearColor(Qe,Se,Be,$e),Z.copy(Te))},reset:function(){K=!1,ge=null,Z.set(-1,0,0,0)}}}function i(){let K=!1,Te=!1,ge=null,Z=null,Qe=null;return{setReversed:function(Se){if(Te!==Se){let Be=e.get("EXT_clip_control");Se?Be.clipControlEXT(Be.LOWER_LEFT_EXT,Be.ZERO_TO_ONE_EXT):Be.clipControlEXT(Be.LOWER_LEFT_EXT,Be.NEGATIVE_ONE_TO_ONE_EXT),Te=Se;let $e=Qe;Qe=null,this.setClear($e)}},getReversed:function(){return Te},setTest:function(Se){Se?O(n.DEPTH_TEST):P(n.DEPTH_TEST)},setMask:function(Se){ge!==Se&&!K&&(n.depthMask(Se),ge=Se)},setFunc:function(Se){if(Te&&(Se=j3[Se]),Z!==Se){switch(Se){case p1:n.depthFunc(n.NEVER);break;case m1:n.depthFunc(n.ALWAYS);break;case v1:n.depthFunc(n.LESS);break;case Es:n.depthFunc(n.LEQUAL);break;case g1:n.depthFunc(n.EQUAL);break;case x1:n.depthFunc(n.GEQUAL);break;case y1:n.depthFunc(n.GREATER);break;case Q1:n.depthFunc(n.NOTEQUAL);break;default:n.depthFunc(n.LEQUAL)}Z=Se}},setLocked:function(Se){K=Se},setClear:function(Se){Qe!==Se&&(Qe=Se,Te&&(Se=1-Se),n.clearDepth(Se))},reset:function(){K=!1,ge=null,Z=null,Qe=null,Te=!1}}}function r(){let K=!1,Te=null,ge=null,Z=null,Qe=null,Se=null,Be=null,$e=null,Me=null;return{setTest:function(Ge){K||(Ge?O(n.STENCIL_TEST):P(n.STENCIL_TEST))},setMask:function(Ge){Te!==Ge&&!K&&(n.stencilMask(Ge),Te=Ge)},setFunc:function(Ge,Xe,qe){(ge!==Ge||Z!==Xe||Qe!==qe)&&(n.stencilFunc(Ge,Xe,qe),ge=Ge,Z=Xe,Qe=qe)},setOp:function(Ge,Xe,qe){(Se!==Ge||Be!==Xe||$e!==qe)&&(n.stencilOp(Ge,Xe,qe),Se=Ge,Be=Xe,$e=qe)},setLocked:function(Ge){K=Ge},setClear:function(Ge){Me!==Ge&&(n.clearStencil(Ge),Me=Ge)},reset:function(){K=!1,Te=null,ge=null,Z=null,Qe=null,Se=null,Be=null,$e=null,Me=null}}}let s=new t,o=new i,l=new r,a={},c=new WeakMap,u={},d={},h={},f=new WeakMap,m=[],E=null,g=!1,p=null,x=null,M=null,y=null,w=null,b=null,v=null,Q=new Ve(0,0,0),_=0,T=!1,A=null,C=null,se=null,I=null,H=null,ie=n.getParameter(n.MAX_COMBINED_TEXTURE_IMAGE_UNITS),k=!1,X=0,ne=n.getParameter(n.VERSION);ne.indexOf("WebGL")!==-1?(X=parseFloat(/^WebGL (\d)/.exec(ne)[1]),k=X>=1):ne.indexOf("OpenGL ES")!==-1&&(X=parseFloat(/^OpenGL ES (\d)/.exec(ne)[1]),k=X>=2);let pe=null,xe={},Fe=n.getParameter(n.SCISSOR_BOX),ze=n.getParameter(n.VIEWPORT),Pe=new Ut().fromArray(Fe),ue=new Ut().fromArray(ze);function me(K,Te,ge,Z){let Qe=new Uint8Array(4),Se=n.createTexture();n.bindTexture(K,Se),n.texParameteri(K,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(K,n.TEXTURE_MAG_FILTER,n.NEAREST);for(let Be=0;Be<ge;Be++)K===n.TEXTURE_3D||K===n.TEXTURE_2D_ARRAY?n.texImage3D(Te,0,n.RGBA,1,1,Z,0,n.RGBA,n.UNSIGNED_BYTE,Qe):n.texImage2D(Te+Be,0,n.RGBA,1,1,0,n.RGBA,n.UNSIGNED_BYTE,Qe);return Se}let W={};W[n.TEXTURE_2D]=me(n.TEXTURE_2D,n.TEXTURE_2D,1),W[n.TEXTURE_CUBE_MAP]=me(n.TEXTURE_CUBE_MAP,n.TEXTURE_CUBE_MAP_POSITIVE_X,6),W[n.TEXTURE_2D_ARRAY]=me(n.TEXTURE_2D_ARRAY,n.TEXTURE_2D_ARRAY,1,1),W[n.TEXTURE_3D]=me(n.TEXTURE_3D,n.TEXTURE_3D,1,1),s.setClear(0,0,0,1),o.setClear(1),l.setClear(0),O(n.DEPTH_TEST),o.setFunc(Es),N(!1),te(Jl),O(n.CULL_FACE),ee(Wi);function O(K){u[K]!==!0&&(n.enable(K),u[K]=!0)}function P(K){u[K]!==!1&&(n.disable(K),u[K]=!1)}function B(K,Te){return h[K]!==Te?(n.bindFramebuffer(K,Te),h[K]=Te,K===n.DRAW_FRAMEBUFFER&&(h[n.FRAMEBUFFER]=Te),K===n.FRAMEBUFFER&&(h[n.DRAW_FRAMEBUFFER]=Te),!0):!1}function oe(K,Te){let ge=m,Z=!1;if(K){ge=f.get(Te),ge===void 0&&(ge=[],f.set(Te,ge));let Qe=K.textures;if(ge.length!==Qe.length||ge[0]!==n.COLOR_ATTACHMENT0){for(let Se=0,Be=Qe.length;Se<Be;Se++)ge[Se]=n.COLOR_ATTACHMENT0+Se;ge.length=Qe.length,Z=!0}}else ge[0]!==n.BACK&&(ge[0]=n.BACK,Z=!0);Z&&n.drawBuffers(ge)}function J(K){return E!==K?(n.useProgram(K),E=K,!0):!1}let ce={[Wr]:n.FUNC_ADD,[M3]:n.FUNC_SUBTRACT,[b3]:n.FUNC_REVERSE_SUBTRACT};ce[w3]=n.MIN,ce[_3]=n.MAX;let L={[S3]:n.ZERO,[W0]:n.ONE,[T3]:n.SRC_COLOR,[t2]:n.SRC_ALPHA,[I3]:n.SRC_ALPHA_SATURATE,[P3]:n.DST_COLOR,[R3]:n.DST_ALPHA,[A3]:n.ONE_MINUS_SRC_COLOR,[Ei]:n.ONE_MINUS_SRC_ALPHA,[L3]:n.ONE_MINUS_DST_COLOR,[C3]:n.ONE_MINUS_DST_ALPHA,[F3]:n.CONSTANT_COLOR,[D3]:n.ONE_MINUS_CONSTANT_COLOR,[N3]:n.CONSTANT_ALPHA,[H3]:n.ONE_MINUS_CONSTANT_ALPHA};function ee(K,Te,ge,Z,Qe,Se,Be,$e,Me,Ge){if(K===Wi){g===!0&&(P(n.BLEND),g=!1);return}if(g===!1&&(O(n.BLEND),g=!0),K!==bn){if(K!==p||Ge!==T){if((x!==Wr||w!==Wr)&&(n.blendEquation(n.FUNC_ADD),x=Wr,w=Wr),Ge)switch(K){case Ns:n.blendFuncSeparate(n.ONE,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Lt:n.blendFunc(n.ONE,n.ONE);break;case jl:n.blendFuncSeparate(n.ZERO,n.ONE_MINUS_SRC_COLOR,n.ZERO,n.ONE);break;case e2:n.blendFuncSeparate(n.DST_COLOR,n.ONE_MINUS_SRC_ALPHA,n.ZERO,n.ONE);break;default:At("WebGLState: Invalid blending: ",K);break}else switch(K){case Ns:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE_MINUS_SRC_ALPHA,n.ONE,n.ONE_MINUS_SRC_ALPHA);break;case Lt:n.blendFuncSeparate(n.SRC_ALPHA,n.ONE,n.ONE,n.ONE);break;case jl:At("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case e2:At("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:At("WebGLState: Invalid blending: ",K);break}M=null,y=null,b=null,v=null,Q.set(0,0,0),_=0,p=K,T=Ge}return}Qe=Qe||Te,Se=Se||ge,Be=Be||Z,(Te!==x||Qe!==w)&&(n.blendEquationSeparate(ce[Te],ce[Qe]),x=Te,w=Qe),(ge!==M||Z!==y||Se!==b||Be!==v)&&(n.blendFuncSeparate(L[ge],L[Z],L[Se],L[Be]),M=ge,y=Z,b=Se,v=Be),($e.equals(Q)===!1||Me!==_)&&(n.blendColor($e.r,$e.g,$e.b,Me),Q.copy($e),_=Me),p=K,T=!1}function re(K,Te){K.side===mt?P(n.CULL_FACE):O(n.CULL_FACE);let ge=K.side===l0;Te&&(ge=!ge),N(ge),K.blending===Ns&&K.transparent===!1?ee(Wi):ee(K.blending,K.blendEquation,K.blendSrc,K.blendDst,K.blendEquationAlpha,K.blendSrcAlpha,K.blendDstAlpha,K.blendColor,K.blendAlpha,K.premultipliedAlpha),o.setFunc(K.depthFunc),o.setTest(K.depthTest),o.setMask(K.depthWrite),s.setMask(K.colorWrite);let Z=K.stencilWrite;l.setTest(Z),Z&&(l.setMask(K.stencilWriteMask),l.setFunc(K.stencilFunc,K.stencilRef,K.stencilFuncMask),l.setOp(K.stencilFail,K.stencilZFail,K.stencilZPass)),V(K.polygonOffset,K.polygonOffsetFactor,K.polygonOffsetUnits),K.alphaToCoverage===!0?O(n.SAMPLE_ALPHA_TO_COVERAGE):P(n.SAMPLE_ALPHA_TO_COVERAGE)}function N(K){A!==K&&(K?n.frontFace(n.CW):n.frontFace(n.CCW),A=K)}function te(K){K!==y3?(O(n.CULL_FACE),K!==C&&(K===Jl?n.cullFace(n.BACK):K===Q3?n.cullFace(n.FRONT):n.cullFace(n.FRONT_AND_BACK))):P(n.CULL_FACE),C=K}function he(K){K!==se&&(k&&n.lineWidth(K),se=K)}function V(K,Te,ge){K?(O(n.POLYGON_OFFSET_FILL),(I!==Te||H!==ge)&&(I=Te,H=ge,o.getReversed()&&(Te=-Te,ge=-ge),n.polygonOffset(Te,ge))):P(n.POLYGON_OFFSET_FILL)}function G(K){K?O(n.SCISSOR_TEST):P(n.SCISSOR_TEST)}function j(K){K===void 0&&(K=n.TEXTURE0+ie-1),pe!==K&&(n.activeTexture(K),pe=K)}function le(K,Te,ge){ge===void 0&&(pe===null?ge=n.TEXTURE0+ie-1:ge=pe);let Z=xe[ge];Z===void 0&&(Z={type:void 0,texture:void 0},xe[ge]=Z),(Z.type!==K||Z.texture!==Te)&&(pe!==ge&&(n.activeTexture(ge),pe=ge),n.bindTexture(K,Te||W[K]),Z.type=K,Z.texture=Te)}function Y(){let K=xe[pe];K!==void 0&&K.type!==void 0&&(n.bindTexture(K.type,null),K.type=void 0,K.texture=void 0)}function Ne(){try{n.compressedTexImage2D(...arguments)}catch(K){At("WebGLState:",K)}}function Ue(){try{n.compressedTexImage3D(...arguments)}catch(K){At("WebGLState:",K)}}function ye(){try{n.texSubImage2D(...arguments)}catch(K){At("WebGLState:",K)}}function U(){try{n.texSubImage3D(...arguments)}catch(K){At("WebGLState:",K)}}function fe(){try{n.compressedTexSubImage2D(...arguments)}catch(K){At("WebGLState:",K)}}function be(){try{n.compressedTexSubImage3D(...arguments)}catch(K){At("WebGLState:",K)}}function de(){try{n.texStorage2D(...arguments)}catch(K){At("WebGLState:",K)}}function D(){try{n.texStorage3D(...arguments)}catch(K){At("WebGLState:",K)}}function S(){try{n.texImage2D(...arguments)}catch(K){At("WebGLState:",K)}}function $(){try{n.texImage3D(...arguments)}catch(K){At("WebGLState:",K)}}function _e(K){return d[K]!==void 0?d[K]:n.getParameter(K)}function we(K,Te){d[K]!==Te&&(n.pixelStorei(K,Te),d[K]=Te)}function ke(K){Pe.equals(K)===!1&&(n.scissor(K.x,K.y,K.z,K.w),Pe.copy(K))}function Le(K){ue.equals(K)===!1&&(n.viewport(K.x,K.y,K.z,K.w),ue.copy(K))}function z(K,Te){let ge=c.get(Te);ge===void 0&&(ge=new WeakMap,c.set(Te,ge));let Z=ge.get(K);Z===void 0&&(Z=n.getUniformBlockIndex(Te,K.name),n.uniformBlockBinding(Te,Z,Z),ge.set(K,Z))}function q(K,Te,ge){let Qe=c.get(Te).get(K);a[Qe]!==ge&&(n.bindBufferBase(n.UNIFORM_BUFFER,Qe,ge),a[Qe]=ge)}function ve(){n.disable(n.BLEND),n.disable(n.CULL_FACE),n.disable(n.DEPTH_TEST),n.disable(n.POLYGON_OFFSET_FILL),n.disable(n.SCISSOR_TEST),n.disable(n.STENCIL_TEST),n.disable(n.SAMPLE_ALPHA_TO_COVERAGE),n.blendEquation(n.FUNC_ADD),n.blendFunc(n.ONE,n.ZERO),n.blendFuncSeparate(n.ONE,n.ZERO,n.ONE,n.ZERO),n.blendColor(0,0,0,0),n.colorMask(!0,!0,!0,!0),n.clearColor(0,0,0,0),n.depthMask(!0),n.depthFunc(n.LESS),o.setReversed(!1),n.clearDepth(1),n.stencilMask(4294967295),n.stencilFunc(n.ALWAYS,0,4294967295),n.stencilOp(n.KEEP,n.KEEP,n.KEEP),n.clearStencil(0),n.cullFace(n.BACK),n.frontFace(n.CCW),n.polygonOffset(0,0),n.activeTexture(n.TEXTURE0),n.bindFramebuffer(n.FRAMEBUFFER,null),n.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),n.bindFramebuffer(n.READ_FRAMEBUFFER,null),n.useProgram(null),n.lineWidth(1),n.scissor(0,0,n.canvas.width,n.canvas.height),n.viewport(0,0,n.canvas.width,n.canvas.height),n.pixelStorei(n.PACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_ALIGNMENT,4),n.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,!1),n.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),n.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,n.BROWSER_DEFAULT_WEBGL),n.pixelStorei(n.PACK_ROW_LENGTH,0),n.pixelStorei(n.PACK_SKIP_PIXELS,0),n.pixelStorei(n.PACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_ROW_LENGTH,0),n.pixelStorei(n.UNPACK_IMAGE_HEIGHT,0),n.pixelStorei(n.UNPACK_SKIP_PIXELS,0),n.pixelStorei(n.UNPACK_SKIP_ROWS,0),n.pixelStorei(n.UNPACK_SKIP_IMAGES,0),u={},d={},pe=null,xe={},h={},a={},f=new WeakMap,m=[],E=null,g=!1,p=null,x=null,M=null,y=null,w=null,b=null,v=null,Q=new Ve(0,0,0),_=0,T=!1,A=null,C=null,se=null,I=null,H=null,Pe.set(0,0,n.canvas.width,n.canvas.height),ue.set(0,0,n.canvas.width,n.canvas.height),s.reset(),o.reset(),l.reset()}return{buffers:{color:s,depth:o,stencil:l},enable:O,disable:P,bindFramebuffer:B,drawBuffers:oe,useProgram:J,setBlending:ee,setMaterial:re,setFlipSided:N,setCullFace:te,setLineWidth:he,setPolygonOffset:V,setScissorTest:G,activeTexture:j,bindTexture:le,unbindTexture:Y,compressedTexImage2D:Ne,compressedTexImage3D:Ue,texImage2D:S,texImage3D:$,pixelStorei:we,getParameter:_e,updateUBOMapping:z,uniformBlockBinding:q,texStorage2D:de,texStorage3D:D,texSubImage2D:ye,texSubImage3D:U,compressedTexSubImage2D:fe,compressedTexSubImage3D:be,scissor:ke,viewport:Le,reset:ve}}function p8(n,e,t,i,r,s,o){let l=e.has("WEBGL_multisampled_render_to_texture")?e.get("WEBGL_multisampled_render_to_texture"):null,a=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new De,u=new WeakMap,d=new Set,h,f=new WeakMap,m=new Set,E=new FinalizationRegistry(D=>m.delete(D)),g=!1;try{g=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function p(D,S){return g?new OffscreenCanvas(D,S):Ro("canvas")}function x(D,S,$){let _e=1,we=de(D);if((we.width>$||we.height>$)&&(_e=$/Math.max(we.width,we.height)),_e<1)if(typeof HTMLImageElement<"u"&&D instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&D instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&D instanceof ImageBitmap||typeof VideoFrame<"u"&&D instanceof VideoFrame){let ke=Math.floor(_e*we.width),Le=Math.floor(_e*we.height);h===void 0&&(h=p(ke,Le));let z=S?p(ke,Le):h;return z.width=ke,z.height=Le,z.getContext("2d").drawImage(D,0,0,ke,Le),wt("WebGLRenderer: Texture has been resized from ("+we.width+"x"+we.height+") to ("+ke+"x"+Le+")."),z}else return"data"in D&&wt("WebGLRenderer: Image in DataTexture is too big ("+we.width+"x"+we.height+")."),D;return D}function M(D){return D.generateMipmaps}function y(D){n.generateMipmap(D)}function w(D){return D.isWebGLCubeRenderTarget?n.TEXTURE_CUBE_MAP:D.isWebGL3DRenderTarget?n.TEXTURE_3D:D.isWebGLArrayRenderTarget||D.isCompressedArrayTexture?n.TEXTURE_2D_ARRAY:n.TEXTURE_2D}function b(D,S,$,_e,we,ke=!1){if(D!==null){if(n[D]!==void 0)return n[D];wt("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+D+"'")}let Le;_e&&(Le=e.get("EXT_texture_norm16"),Le||wt("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let z=S;if(S===n.RED&&($===n.FLOAT&&(z=n.R32F),$===n.HALF_FLOAT&&(z=n.R16F),$===n.UNSIGNED_BYTE&&(z=n.R8),$===n.UNSIGNED_SHORT&&Le&&(z=Le.R16_EXT),$===n.SHORT&&Le&&(z=Le.R16_SNORM_EXT)),S===n.RED_INTEGER&&($===n.UNSIGNED_BYTE&&(z=n.R8UI),$===n.UNSIGNED_SHORT&&(z=n.R16UI),$===n.UNSIGNED_INT&&(z=n.R32UI),$===n.BYTE&&(z=n.R8I),$===n.SHORT&&(z=n.R16I),$===n.INT&&(z=n.R32I)),S===n.RG&&($===n.FLOAT&&(z=n.RG32F),$===n.HALF_FLOAT&&(z=n.RG16F),$===n.UNSIGNED_BYTE&&(z=n.RG8),$===n.UNSIGNED_SHORT&&Le&&(z=Le.RG16_EXT),$===n.SHORT&&Le&&(z=Le.RG16_SNORM_EXT)),S===n.RG_INTEGER&&($===n.UNSIGNED_BYTE&&(z=n.RG8UI),$===n.UNSIGNED_SHORT&&(z=n.RG16UI),$===n.UNSIGNED_INT&&(z=n.RG32UI),$===n.BYTE&&(z=n.RG8I),$===n.SHORT&&(z=n.RG16I),$===n.INT&&(z=n.RG32I)),S===n.RGB_INTEGER&&($===n.UNSIGNED_BYTE&&(z=n.RGB8UI),$===n.UNSIGNED_SHORT&&(z=n.RGB16UI),$===n.UNSIGNED_INT&&(z=n.RGB32UI),$===n.BYTE&&(z=n.RGB8I),$===n.SHORT&&(z=n.RGB16I),$===n.INT&&(z=n.RGB32I)),S===n.RGBA_INTEGER&&($===n.UNSIGNED_BYTE&&(z=n.RGBA8UI),$===n.UNSIGNED_SHORT&&(z=n.RGBA16UI),$===n.UNSIGNED_INT&&(z=n.RGBA32UI),$===n.BYTE&&(z=n.RGBA8I),$===n.SHORT&&(z=n.RGBA16I),$===n.INT&&(z=n.RGBA32I)),S===n.RGB&&($===n.UNSIGNED_SHORT&&Le&&(z=Le.RGB16_EXT),$===n.SHORT&&Le&&(z=Le.RGB16_SNORM_EXT),$===n.UNSIGNED_INT_5_9_9_9_REV&&(z=n.RGB9_E5),$===n.UNSIGNED_INT_10F_11F_11F_REV&&(z=n.R11F_G11F_B10F)),S===n.RGBA){let q=ke?To:Wt.getTransfer(we);$===n.FLOAT&&(z=n.RGBA32F),$===n.HALF_FLOAT&&(z=n.RGBA16F),$===n.UNSIGNED_BYTE&&(z=q===t0?n.SRGB8_ALPHA8:n.RGBA8),$===n.UNSIGNED_SHORT&&Le&&(z=Le.RGBA16_EXT),$===n.SHORT&&Le&&(z=Le.RGBA16_SNORM_EXT),$===n.UNSIGNED_SHORT_4_4_4_4&&(z=n.RGBA4),$===n.UNSIGNED_SHORT_5_5_5_1&&(z=n.RGB5_A1)}return(z===n.R16F||z===n.R32F||z===n.RG16F||z===n.RG32F||z===n.RGBA16F||z===n.RGBA32F)&&e.get("EXT_color_buffer_float"),z}function v(D,S){let $;return D?S===null||S===li||S===Zr?$=n.DEPTH24_STENCIL8:S===$n?$=n.DEPTH32F_STENCIL8:S===Us&&($=n.DEPTH24_STENCIL8,wt("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):S===null||S===li||S===Zr?$=n.DEPTH_COMPONENT24:S===$n?$=n.DEPTH_COMPONENT32F:S===Us&&($=n.DEPTH_COMPONENT16),$}function Q(D,S){return M(D)===!0||D.isFramebufferTexture&&D.minFilter!==G0&&D.minFilter!==M0?Math.log2(Math.max(S.width,S.height))+1:D.mipmaps.length>0?D.mipmaps.length:D.isCompressedTexture&&Array.isArray(D.image)?S.mipmaps.length:1}function _(D){let S=new WeakRef(D);i.get(D).__ref=S,m.add(S),E.register(D,S,S)}function T(D){let S=i.get(D).__ref;S!==void 0&&(m.delete(S),E.unregister(S))}function A(D){se(D.target)}function C(D){I(D.target)}function se(D){D.removeEventListener("dispose",A),T(D),ie(D),D.isVideoTexture&&u.delete(D),D.isHTMLTexture&&d.delete(D)}function I(D){D.removeEventListener("dispose",C),T(D),X(D)}function H(){for(let D of m){let S=D.deref();S!==void 0&&(S.isRenderTarget===!0?I(S):se(S))}m.clear(),d.clear()}function ie(D){let S=i.get(D);if(S.__webglInit===void 0)return;let $=D.source,_e=f.get($);if(_e){let we=_e[S.__cacheKey];we.usedTimes--,we.usedTimes===0&&k(D),Object.keys(_e).length===0&&f.delete($)}i.remove(D)}function k(D){let S=i.get(D);n.deleteTexture(S.__webglTexture);let $=D.source,_e=f.get($);delete _e[S.__cacheKey],o.memory.textures--}function X(D){let S=i.get(D);S.__depthDisposeCallback&&S.__depthDisposeCallback();let $=D.depthTexture;if($&&$.renderTarget===D&&se($),D.isWebGLCubeRenderTarget)for(let we=0;we<6;we++){if(Array.isArray(S.__webglFramebuffer[we]))for(let ke=0;ke<S.__webglFramebuffer[we].length;ke++)n.deleteFramebuffer(S.__webglFramebuffer[we][ke]);else n.deleteFramebuffer(S.__webglFramebuffer[we]);S.__webglDepthbuffer&&n.deleteRenderbuffer(S.__webglDepthbuffer[we])}else{if(Array.isArray(S.__webglFramebuffer))for(let we=0;we<S.__webglFramebuffer.length;we++)n.deleteFramebuffer(S.__webglFramebuffer[we]);else n.deleteFramebuffer(S.__webglFramebuffer);if(S.__webglDepthbuffer&&n.deleteRenderbuffer(S.__webglDepthbuffer),S.__webglMultisampledFramebuffer&&n.deleteFramebuffer(S.__webglMultisampledFramebuffer),S.__webglColorRenderbuffer)for(let we=0;we<S.__webglColorRenderbuffer.length;we++)S.__webglColorRenderbuffer[we]&&n.deleteRenderbuffer(S.__webglColorRenderbuffer[we]);S.__webglDepthRenderbuffer&&n.deleteRenderbuffer(S.__webglDepthRenderbuffer)}let _e=D.textures;for(let we=0,ke=_e.length;we<ke;we++){let Le=i.get(_e[we]);Le.__webglTexture&&(n.deleteTexture(Le.__webglTexture),o.memory.textures--),i.remove(_e[we])}i.remove(D)}let ne=0;function pe(){ne=0}function xe(){return ne}function Fe(D){ne=D}function ze(){let D=ne;return D>=r.maxTextures&&wt("WebGLTextures: Trying to use "+(D+1)+" texture units while this GPU supports only "+r.maxTextures),ne+=1,D}function Pe(D){let S=[];return S.push(D.wrapS),S.push(D.wrapT),S.push(D.wrapR||0),S.push(D.magFilter),S.push(D.minFilter),S.push(D.anisotropy),S.push(D.internalFormat),S.push(D.format),S.push(D.type),S.push(D.generateMipmaps),S.push(D.mipmapsAutoUpdate),S.push(D.premultiplyAlpha),S.push(D.flipY),S.push(D.unpackAlignment),S.push(D.colorSpace),S.join()}function ue(D,S){let $=i.get(D);if(D.isVideoTexture&&fe(D),D.isRenderTargetTexture===!1&&D.isExternalTexture!==!0&&D.version>0&&$.__version!==D.version){let _e=D.image;if(_e===null)wt("WebGLRenderer: Texture marked for update but no image data found.");else if(_e.complete===!1)wt("WebGLRenderer: Texture marked for update but image is incomplete");else{re($,D,S);return}}else D.isExternalTexture&&($.__webglTexture=D.sourceTexture?D.sourceTexture:null);t.bindTexture(n.TEXTURE_2D,$.__webglTexture,n.TEXTURE0+S)}function me(D,S){let $=i.get(D);if(D.isRenderTargetTexture===!1&&D.version>0&&$.__version!==D.version){re($,D,S);return}else D.isExternalTexture&&($.__webglTexture=D.sourceTexture?D.sourceTexture:null);t.bindTexture(n.TEXTURE_2D_ARRAY,$.__webglTexture,n.TEXTURE0+S)}function W(D,S){let $=i.get(D);if(D.isRenderTargetTexture===!1&&D.version>0&&$.__version!==D.version){re($,D,S);return}t.bindTexture(n.TEXTURE_3D,$.__webglTexture,n.TEXTURE0+S)}function O(D,S){let $=i.get(D);if(D.version>0&&$.__version!==D.version){N($,D,S);return}t.bindTexture(n.TEXTURE_CUBE_MAP,$.__webglTexture,n.TEXTURE0+S)}let P={[an]:n.REPEAT,[K0]:n.CLAMP_TO_EDGE,[Ms]:n.MIRRORED_REPEAT},B={[G0]:n.NEAREST,[k3]:n.NEAREST_MIPMAP_NEAREST,[ia]:n.NEAREST_MIPMAP_LINEAR,[M0]:n.LINEAR,[Z1]:n.LINEAR_MIPMAP_NEAREST,[X0]:n.LINEAR_MIPMAP_LINEAR},oe={[G3]:n.NEVER,[f2]:n.ALWAYS,[W3]:n.LESS,[h2]:n.LEQUAL,[X3]:n.EQUAL,[d2]:n.GEQUAL,[q3]:n.GREATER,[Z3]:n.NOTEQUAL};function J(D,S){if(S.type===$n&&e.has("OES_texture_float_linear")===!1&&(S.magFilter===M0||S.magFilter===Z1||S.magFilter===ia||S.magFilter===X0||S.minFilter===M0||S.minFilter===Z1||S.minFilter===ia||S.minFilter===X0)&&wt("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),n.texParameteri(D,n.TEXTURE_WRAP_S,P[S.wrapS]),n.texParameteri(D,n.TEXTURE_WRAP_T,P[S.wrapT]),(D===n.TEXTURE_3D||D===n.TEXTURE_2D_ARRAY)&&n.texParameteri(D,n.TEXTURE_WRAP_R,P[S.wrapR]),n.texParameteri(D,n.TEXTURE_MAG_FILTER,B[S.magFilter]),n.texParameteri(D,n.TEXTURE_MIN_FILTER,B[S.minFilter]),S.compareFunction&&(n.texParameteri(D,n.TEXTURE_COMPARE_MODE,n.COMPARE_REF_TO_TEXTURE),n.texParameteri(D,n.TEXTURE_COMPARE_FUNC,oe[S.compareFunction])),e.has("EXT_texture_filter_anisotropic")===!0){if(S.magFilter===G0||S.minFilter!==ia&&S.minFilter!==X0||S.type===$n&&e.has("OES_texture_float_linear")===!1)return;if(S.anisotropy>1||i.get(S).__currentAnisotropy){let $=e.get("EXT_texture_filter_anisotropic");n.texParameterf(D,$.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(S.anisotropy,r.getMaxAnisotropy())),i.get(S).__currentAnisotropy=S.anisotropy}}}function ce(D,S){let $=!1;D.__webglInit===void 0&&(D.__webglInit=!0,S.addEventListener("dispose",A),_(S));let _e=S.source,we=f.get(_e);we===void 0&&(we={},f.set(_e,we));let ke=Pe(S);if(ke!==D.__cacheKey){we[ke]===void 0&&(we[ke]={texture:n.createTexture(),usedTimes:0},o.memory.textures++,$=!0),we[ke].usedTimes++;let Le=we[D.__cacheKey];Le!==void 0&&(we[D.__cacheKey].usedTimes--,Le.usedTimes===0&&k(S)),D.__cacheKey=ke,D.__webglTexture=we[ke].texture}return $}function L(D,S,$){return Math.floor(Math.floor(D/$)/S)}function ee(D,S,$,_e){let ke=D.updateRanges;if(ke.length===0)t.texSubImage2D(n.TEXTURE_2D,0,0,0,S.width,S.height,$,_e,S.data);else{ke.sort((K,Te)=>K.start-Te.start);let Le=0;for(let K=1;K<ke.length;K++){let Te=ke[Le],ge=ke[K],Z=Te.start+Te.count,Qe=L(ge.start,S.width,4),Se=L(Te.start,S.width,4);ge.start<=Z+1&&Qe===Se&&L(ge.start+ge.count-1,S.width,4)===Qe?Te.count=Math.max(Te.count,ge.start+ge.count-Te.start):(++Le,ke[Le]=ge)}ke.length=Le+1;let z=t.getParameter(n.UNPACK_ROW_LENGTH),q=t.getParameter(n.UNPACK_SKIP_PIXELS),ve=t.getParameter(n.UNPACK_SKIP_ROWS);t.pixelStorei(n.UNPACK_ROW_LENGTH,S.width);for(let K=0,Te=ke.length;K<Te;K++){let ge=ke[K],Z=Math.floor(ge.start/4),Qe=Math.ceil(ge.count/4),Se=Z%S.width,Be=Math.floor(Z/S.width),$e=Qe,Me=1;t.pixelStorei(n.UNPACK_SKIP_PIXELS,Se),t.pixelStorei(n.UNPACK_SKIP_ROWS,Be),t.texSubImage2D(n.TEXTURE_2D,0,Se,Be,$e,Me,$,_e,S.data)}D.clearUpdateRanges(),t.pixelStorei(n.UNPACK_ROW_LENGTH,z),t.pixelStorei(n.UNPACK_SKIP_PIXELS,q),t.pixelStorei(n.UNPACK_SKIP_ROWS,ve)}}function re(D,S,$){let _e=n.TEXTURE_2D;(S.isDataArrayTexture||S.isCompressedArrayTexture)&&(_e=n.TEXTURE_2D_ARRAY),S.isData3DTexture&&(_e=n.TEXTURE_3D);let we=ce(D,S),ke=S.source;t.bindTexture(_e,D.__webglTexture,n.TEXTURE0+$);let Le=i.get(ke);if(ke.version!==Le.__version||we===!0){if(t.activeTexture(n.TEXTURE0+$),(typeof ImageBitmap<"u"&&S.image instanceof ImageBitmap)===!1){let Me=Wt.getPrimaries(Wt.workingColorSpace),Ge=S.colorSpace===q0?null:Wt.getPrimaries(S.colorSpace),Xe=S.colorSpace===q0||Me===Ge?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,Xe)}t.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment);let q=x(S.image,!1,r.maxTextureSize);q=be(S,q);let ve=s.convert(S.format,S.colorSpace),K=s.convert(S.type),Te=b(S.internalFormat,ve,K,S.normalized,S.colorSpace,S.isVideoTexture);J(_e,S);let ge,Z=S.mipmaps,Qe=S.isVideoTexture!==!0,Se=Le.__version===void 0||we===!0,Be=ke.dataReady,$e=Q(S,q);if(S.isDepthTexture)Te=v(S.format===Xi,S.type),Se&&(Qe?t.texStorage2D(n.TEXTURE_2D,1,Te,q.width,q.height):t.texImage2D(n.TEXTURE_2D,0,Te,q.width,q.height,0,ve,K,null));else if(S.isDataTexture)if(Z.length>0){Qe&&Se&&t.texStorage2D(n.TEXTURE_2D,$e,Te,Z[0].width,Z[0].height);for(let Me=0,Ge=Z.length;Me<Ge;Me++)ge=Z[Me],Qe?Be&&t.texSubImage2D(n.TEXTURE_2D,Me,0,0,ge.width,ge.height,ve,K,ge.data):t.texImage2D(n.TEXTURE_2D,Me,Te,ge.width,ge.height,0,ve,K,ge.data);S.generateMipmaps=!1}else Qe?(Se&&t.texStorage2D(n.TEXTURE_2D,$e,Te,q.width,q.height),Be&&ee(S,q,ve,K)):t.texImage2D(n.TEXTURE_2D,0,Te,q.width,q.height,0,ve,K,q.data);else if(S.isCompressedTexture)if(S.isCompressedArrayTexture){Qe&&Se&&t.texStorage3D(n.TEXTURE_2D_ARRAY,$e,Te,Z[0].width,Z[0].height,q.depth);for(let Me=0,Ge=Z.length;Me<Ge;Me++)if(ge=Z[Me],S.format!==Bn)if(ve!==null)if(Qe){if(Be)if(S.layerUpdates.size>0){let Xe=b2(ge.width,ge.height,S.format,S.type);for(let qe of S.layerUpdates){let bt=ge.data.subarray(qe*Xe/ge.data.BYTES_PER_ELEMENT,(qe+1)*Xe/ge.data.BYTES_PER_ELEMENT);t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Me,0,0,qe,ge.width,ge.height,1,ve,bt)}}else t.compressedTexSubImage3D(n.TEXTURE_2D_ARRAY,Me,0,0,0,ge.width,ge.height,q.depth,ve,ge.data)}else t.compressedTexImage3D(n.TEXTURE_2D_ARRAY,Me,Te,ge.width,ge.height,q.depth,0,ge.data,0,0);else wt("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else Qe?Be&&t.texSubImage3D(n.TEXTURE_2D_ARRAY,Me,0,0,0,ge.width,ge.height,q.depth,ve,K,ge.data):t.texImage3D(n.TEXTURE_2D_ARRAY,Me,Te,ge.width,ge.height,q.depth,0,ve,K,ge.data);S.layerUpdates.size>0&&S.clearLayerUpdates()}else{Qe&&Se&&t.texStorage2D(n.TEXTURE_2D,$e,Te,Z[0].width,Z[0].height);for(let Me=0,Ge=Z.length;Me<Ge;Me++)ge=Z[Me],S.format!==Bn?ve!==null?Qe?Be&&t.compressedTexSubImage2D(n.TEXTURE_2D,Me,0,0,ge.width,ge.height,ve,ge.data):t.compressedTexImage2D(n.TEXTURE_2D,Me,Te,ge.width,ge.height,0,ge.data):wt("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):Qe?Be&&t.texSubImage2D(n.TEXTURE_2D,Me,0,0,ge.width,ge.height,ve,K,ge.data):t.texImage2D(n.TEXTURE_2D,Me,Te,ge.width,ge.height,0,ve,K,ge.data)}else if(S.isDataArrayTexture)if(Qe){if(Se&&t.texStorage3D(n.TEXTURE_2D_ARRAY,$e,Te,q.width,q.height,q.depth),Be)if(S.layerUpdates.size>0){let Me=b2(q.width,q.height,S.format,S.type);for(let Ge of S.layerUpdates){let Xe=q.data.subarray(Ge*Me/q.data.BYTES_PER_ELEMENT,(Ge+1)*Me/q.data.BYTES_PER_ELEMENT);t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,Ge,q.width,q.height,1,ve,K,Xe)}S.clearLayerUpdates()}else t.texSubImage3D(n.TEXTURE_2D_ARRAY,0,0,0,0,q.width,q.height,q.depth,ve,K,q.data)}else t.texImage3D(n.TEXTURE_2D_ARRAY,0,Te,q.width,q.height,q.depth,0,ve,K,q.data);else if(S.isData3DTexture)Qe?(Se&&t.texStorage3D(n.TEXTURE_3D,$e,Te,q.width,q.height,q.depth),Be&&t.texSubImage3D(n.TEXTURE_3D,0,0,0,0,q.width,q.height,q.depth,ve,K,q.data)):t.texImage3D(n.TEXTURE_3D,0,Te,q.width,q.height,q.depth,0,ve,K,q.data);else if(S.isFramebufferTexture){if(Se)if(Qe)t.texStorage2D(n.TEXTURE_2D,$e,Te,q.width,q.height);else{let Me=q.width,Ge=q.height;for(let Xe=0;Xe<$e;Xe++)t.texImage2D(n.TEXTURE_2D,Xe,Te,Me,Ge,0,ve,K,null),Me>>=1,Ge>>=1}}else if(S.isHTMLTexture){if("texElementImage2D"in n){let Me=n.canvas;if(Me.hasAttribute("layoutsubtree")||Me.setAttribute("layoutsubtree","true"),q.parentNode!==Me){Me.appendChild(q),d.add(S),Me.onpaint=Ge=>{let Xe=Ge.changedElements;for(let qe of d)Xe.includes(qe.image)&&(qe.needsUpdate=!0)},Me.requestPaint();return}if(n.texElementImage2D.length===3)n.texElementImage2D(n.TEXTURE_2D,n.RGBA8,q);else{let Xe=n.RGBA,qe=n.RGBA,bt=n.UNSIGNED_BYTE;n.texElementImage2D(n.TEXTURE_2D,0,Xe,qe,bt,q)}n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}}else if(Z.length>0){if(Qe&&Se){let Me=de(Z[0]);t.texStorage2D(n.TEXTURE_2D,$e,Te,Me.width,Me.height)}for(let Me=0,Ge=Z.length;Me<Ge;Me++)ge=Z[Me],Qe?Be&&t.texSubImage2D(n.TEXTURE_2D,Me,0,0,ve,K,ge):t.texImage2D(n.TEXTURE_2D,Me,Te,ve,K,ge);S.generateMipmaps=!1}else if(Qe){if(Se){let Me=de(q);t.texStorage2D(n.TEXTURE_2D,$e,Te,Me.width,Me.height)}Be&&t.texSubImage2D(n.TEXTURE_2D,0,0,0,ve,K,q)}else t.texImage2D(n.TEXTURE_2D,0,Te,ve,K,q);M(S)&&S.mipmapsAutoUpdate===!0&&y(_e),Le.__version=ke.version,S.onUpdate&&S.onUpdate(S)}D.__version=S.version}function N(D,S,$){if(S.image.length!==6)return;let _e=ce(D,S),we=S.source;t.bindTexture(n.TEXTURE_CUBE_MAP,D.__webglTexture,n.TEXTURE0+$);let ke=i.get(we);if(we.version!==ke.__version||_e===!0){t.activeTexture(n.TEXTURE0+$);let Le=Wt.getPrimaries(Wt.workingColorSpace),z=S.colorSpace===q0?null:Wt.getPrimaries(S.colorSpace),q=S.colorSpace===q0||Le===z?n.NONE:n.BROWSER_DEFAULT_WEBGL;t.pixelStorei(n.UNPACK_FLIP_Y_WEBGL,S.flipY),t.pixelStorei(n.UNPACK_PREMULTIPLY_ALPHA_WEBGL,S.premultiplyAlpha),t.pixelStorei(n.UNPACK_ALIGNMENT,S.unpackAlignment),t.pixelStorei(n.UNPACK_COLORSPACE_CONVERSION_WEBGL,q);let ve=S.isCompressedTexture||S.image[0].isCompressedTexture,K=S.image[0]&&S.image[0].isDataTexture,Te=[];for(let qe=0;qe<6;qe++)!ve&&!K?Te[qe]=x(S.image[qe],!0,r.maxCubemapSize):Te[qe]=K?S.image[qe].image:S.image[qe],Te[qe]=be(S,Te[qe]);let ge=Te[0],Z=s.convert(S.format,S.colorSpace),Qe=s.convert(S.type),Se=b(S.internalFormat,Z,Qe,S.normalized,S.colorSpace),Be=S.isVideoTexture!==!0,$e=ke.__version===void 0||_e===!0,Me=we.dataReady,Ge=Q(S,ge);J(n.TEXTURE_CUBE_MAP,S);let Xe;if(S.isDepthTexture){if(Se=v(S.format===Xi,S.type),$e)if(Be)t.texStorage2D(n.TEXTURE_CUBE_MAP,1,Se,ge.width,ge.height);else for(let qe=0;qe<6;qe++)t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,0,Se,ge.width,ge.height,0,Z,Qe,null)}else if(ve){Be&&$e&&t.texStorage2D(n.TEXTURE_CUBE_MAP,Ge,Se,ge.width,ge.height);for(let qe=0;qe<6;qe++){Xe=Te[qe].mipmaps;for(let bt=0;bt<Xe.length;bt++){let It=Xe[bt];S.format!==Bn?Z!==null?Be?Me&&t.compressedTexSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt,0,0,It.width,It.height,Z,It.data):t.compressedTexImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt,Se,It.width,It.height,0,It.data):wt("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Be?Me&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt,0,0,It.width,It.height,Z,Qe,It.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt,Se,It.width,It.height,0,Z,Qe,It.data)}}}else{if(Xe=S.mipmaps,Be&&$e){Xe.length>0&&Ge++;let qe=de(Te[0]);t.texStorage2D(n.TEXTURE_CUBE_MAP,Ge,Se,qe.width,qe.height)}for(let qe=0;qe<6;qe++)if(K){Be?Me&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,0,0,0,Te[qe].width,Te[qe].height,Z,Qe,Te[qe].data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,0,Se,Te[qe].width,Te[qe].height,0,Z,Qe,Te[qe].data);for(let bt=0;bt<Xe.length;bt++){let Y0=Xe[bt].image[qe].image;Be?Me&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt+1,0,0,Y0.width,Y0.height,Z,Qe,Y0.data):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt+1,Se,Y0.width,Y0.height,0,Z,Qe,Y0.data)}}else{Be?Me&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,0,0,0,Z,Qe,Te[qe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,0,Se,Z,Qe,Te[qe]);for(let bt=0;bt<Xe.length;bt++){let It=Xe[bt];Be?Me&&t.texSubImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt+1,0,0,Z,Qe,It.image[qe]):t.texImage2D(n.TEXTURE_CUBE_MAP_POSITIVE_X+qe,bt+1,Se,Z,Qe,It.image[qe])}}}M(S)&&S.mipmapsAutoUpdate===!0&&y(n.TEXTURE_CUBE_MAP),ke.__version=we.version,S.onUpdate&&S.onUpdate(S)}D.__version=S.version}function te(D,S,$,_e,we,ke){let Le=s.convert($.format,$.colorSpace),z=s.convert($.type),q=b($.internalFormat,Le,z,$.normalized,$.colorSpace),ve=i.get(S),K=i.get($);if(K.__renderTarget=S,!ve.__hasExternalTextures){let Te=Math.max(1,S.width>>ke),ge=Math.max(1,S.height>>ke);we===n.TEXTURE_3D||we===n.TEXTURE_2D_ARRAY?t.texImage3D(we,ke,q,Te,ge,S.depth,0,Le,z,null):t.texImage2D(we,ke,q,Te,ge,0,Le,z,null)}t.bindFramebuffer(n.FRAMEBUFFER,D),U(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,_e,we,K.__webglTexture,0,ye(S)):(we===n.TEXTURE_2D||we>=n.TEXTURE_CUBE_MAP_POSITIVE_X&&we<=n.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&n.framebufferTexture2D(n.FRAMEBUFFER,_e,we,K.__webglTexture,ke),t.bindFramebuffer(n.FRAMEBUFFER,null)}function he(D,S,$){if(n.bindRenderbuffer(n.RENDERBUFFER,D),S.depthBuffer){let _e=S.depthTexture,we=_e&&_e.isDepthTexture?_e.type:null,ke=v(S.stencilBuffer,we),Le=S.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;U(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ye(S),ke,S.width,S.height):$?n.renderbufferStorageMultisample(n.RENDERBUFFER,ye(S),ke,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,ke,S.width,S.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,Le,n.RENDERBUFFER,D)}else{let _e=S.textures;for(let we=0;we<_e.length;we++){let ke=_e[we],Le=s.convert(ke.format,ke.colorSpace),z=s.convert(ke.type),q=b(ke.internalFormat,Le,z,ke.normalized,ke.colorSpace);U(S)?l.renderbufferStorageMultisampleEXT(n.RENDERBUFFER,ye(S),q,S.width,S.height):$?n.renderbufferStorageMultisample(n.RENDERBUFFER,ye(S),q,S.width,S.height):n.renderbufferStorage(n.RENDERBUFFER,q,S.width,S.height)}}n.bindRenderbuffer(n.RENDERBUFFER,null)}function V(D,S,$){let _e=S.isWebGLCubeRenderTarget===!0;if(t.bindFramebuffer(n.FRAMEBUFFER,D),!(S.depthTexture&&S.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let we=i.get(S.depthTexture);we.__renderTarget=S;let ke=_e?S.depthTexture.image[0]:S.depthTexture.image;(!we.__webglTexture||ke.width!==S.width||ke.height!==S.height)&&(ke.width=S.width,ke.height=S.height,S.depthTexture.needsUpdate=!0),_e?O(S.depthTexture,0):ue(S.depthTexture,0);let Le=we.__webglTexture,z=ye(S),q=_e?n.TEXTURE_CUBE_MAP_POSITIVE_X+$:n.TEXTURE_2D,ve=S.depthTexture.format===Xi?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;if(S.depthTexture.format===Oi)U(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ve,q,Le,0,z):n.framebufferTexture2D(n.FRAMEBUFFER,ve,q,Le,0);else if(S.depthTexture.format===Xi)U(S)?l.framebufferTexture2DMultisampleEXT(n.FRAMEBUFFER,ve,q,Le,0,z):n.framebufferTexture2D(n.FRAMEBUFFER,ve,q,Le,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function G(D){let S=i.get(D),$=D.isWebGLCubeRenderTarget===!0;if(S.__boundDepthTexture!==D.depthTexture){let _e=D.depthTexture;if(S.__depthDisposeCallback&&S.__depthDisposeCallback(),_e){let we=()=>{delete S.__boundDepthTexture,delete S.__depthDisposeCallback,_e.removeEventListener("dispose",we)};_e.addEventListener("dispose",we),S.__depthDisposeCallback=we}S.__boundDepthTexture=_e}if(D.depthTexture&&!S.__autoAllocateDepthBuffer)if($)for(let _e=0;_e<6;_e++)V(S.__webglFramebuffer[_e],D,_e);else D.texture.mipmaps.length>0?V(S.__webglFramebuffer[0],D,0):V(S.__webglFramebuffer,D,0);else if($){S.__webglDepthbuffer=[];for(let _e=0;_e<6;_e++)if(t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[_e]),S.__webglDepthbuffer[_e]===void 0)S.__webglDepthbuffer[_e]=n.createRenderbuffer(),he(S.__webglDepthbuffer[_e],D,!1);else{let we=D.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ke=S.__webglDepthbuffer[_e];n.bindRenderbuffer(n.RENDERBUFFER,ke),n.framebufferRenderbuffer(n.FRAMEBUFFER,we,n.RENDERBUFFER,ke)}}else if(D.texture.mipmaps.length>0?t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer[0]):t.bindFramebuffer(n.FRAMEBUFFER,S.__webglFramebuffer),S.__webglDepthbuffer===void 0)S.__webglDepthbuffer=n.createRenderbuffer(),he(S.__webglDepthbuffer,D,!1);else{let we=D.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,ke=S.__webglDepthbuffer;n.bindRenderbuffer(n.RENDERBUFFER,ke),n.framebufferRenderbuffer(n.FRAMEBUFFER,we,n.RENDERBUFFER,ke)}t.bindFramebuffer(n.FRAMEBUFFER,null)}function j(D,S,$){let _e=i.get(D);S!==void 0&&te(_e.__webglFramebuffer,D,D.texture,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,0),$!==void 0&&G(D)}function le(D){let S=D.texture,$=i.get(D),_e=i.get(S);D.addEventListener("dispose",C),_(D);let we=D.textures,ke=D.isWebGLCubeRenderTarget===!0,Le=we.length>1;if(Le||(_e.__webglTexture===void 0&&(_e.__webglTexture=n.createTexture()),_e.__version=S.version,o.memory.textures++),ke){$.__webglFramebuffer=[];for(let z=0;z<6;z++)if(S.mipmaps.length>0){$.__webglFramebuffer[z]=[];for(let q=0;q<S.mipmaps.length;q++)$.__webglFramebuffer[z][q]=n.createFramebuffer()}else $.__webglFramebuffer[z]=n.createFramebuffer()}else{if(S.mipmaps.length>0){$.__webglFramebuffer=[];for(let z=0;z<S.mipmaps.length;z++)$.__webglFramebuffer[z]=n.createFramebuffer()}else $.__webglFramebuffer=n.createFramebuffer();if(Le)for(let z=0,q=we.length;z<q;z++){let ve=i.get(we[z]);ve.__webglTexture===void 0&&(ve.__webglTexture=n.createTexture(),o.memory.textures++)}if(D.samples>0&&U(D)===!1){$.__webglMultisampledFramebuffer=n.createFramebuffer(),$.__webglColorRenderbuffer=[],t.bindFramebuffer(n.FRAMEBUFFER,$.__webglMultisampledFramebuffer);for(let z=0;z<we.length;z++){let q=we[z];$.__webglColorRenderbuffer[z]=n.createRenderbuffer(),n.bindRenderbuffer(n.RENDERBUFFER,$.__webglColorRenderbuffer[z]);let ve=s.convert(q.format,q.colorSpace),K=s.convert(q.type),Te=b(q.internalFormat,ve,K,q.normalized,q.colorSpace,D.isXRRenderTarget===!0),ge=ye(D);n.renderbufferStorageMultisample(n.RENDERBUFFER,ge,Te,D.width,D.height),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+z,n.RENDERBUFFER,$.__webglColorRenderbuffer[z])}n.bindRenderbuffer(n.RENDERBUFFER,null),D.depthBuffer&&($.__webglDepthRenderbuffer=n.createRenderbuffer(),he($.__webglDepthRenderbuffer,D,!0)),t.bindFramebuffer(n.FRAMEBUFFER,null)}}if(ke){t.bindTexture(n.TEXTURE_CUBE_MAP,_e.__webglTexture),J(n.TEXTURE_CUBE_MAP,S);for(let z=0;z<6;z++)if(S.mipmaps.length>0)for(let q=0;q<S.mipmaps.length;q++)te($.__webglFramebuffer[z][q],D,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+z,q);else te($.__webglFramebuffer[z],D,S,n.COLOR_ATTACHMENT0,n.TEXTURE_CUBE_MAP_POSITIVE_X+z,0);M(S)?y(n.TEXTURE_CUBE_MAP):S.mipmaps.length>0&&n.texParameteri(n.TEXTURE_CUBE_MAP,n.TEXTURE_MAX_LEVEL,S.mipmaps.length-1),t.unbindTexture()}else if(Le){for(let z=0,q=we.length;z<q;z++){let ve=we[z],K=i.get(ve),Te=n.TEXTURE_2D;(D.isWebGL3DRenderTarget||D.isWebGLArrayRenderTarget)&&(Te=D.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(Te,K.__webglTexture),J(Te,ve),te($.__webglFramebuffer,D,ve,n.COLOR_ATTACHMENT0+z,Te,0),M(ve)&&y(Te)}t.unbindTexture()}else{let z=n.TEXTURE_2D;if((D.isWebGL3DRenderTarget||D.isWebGLArrayRenderTarget)&&(z=D.isWebGL3DRenderTarget?n.TEXTURE_3D:n.TEXTURE_2D_ARRAY),t.bindTexture(z,_e.__webglTexture),J(z,S),S.mipmaps.length>0)for(let q=0;q<S.mipmaps.length;q++)te($.__webglFramebuffer[q],D,S,n.COLOR_ATTACHMENT0,z,q);else te($.__webglFramebuffer,D,S,n.COLOR_ATTACHMENT0,z,0);M(S)?y(z):S.mipmaps.length>0&&n.texParameteri(z,n.TEXTURE_MAX_LEVEL,S.mipmaps.length-1),t.unbindTexture()}D.depthBuffer&&G(D)}function Y(D){let S=D.textures;for(let $=0,_e=S.length;$<_e;$++){let we=S[$];if(M(we)&&we.mipmapsAutoUpdate===!0){let ke=w(D),Le=i.get(we).__webglTexture;t.bindTexture(ke,Le),y(ke),t.unbindTexture()}}}let Ne=[];function Ue(D){if(D.samples>0){if(U(D)===!1){let S=D.textures,$=D.width,_e=D.height,we=n.COLOR_BUFFER_BIT,ke=D.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT,Le=i.get(D),z=S.length>1;if(z)for(let ve=0;ve<S.length;ve++)t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.RENDERBUFFER,null),t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.TEXTURE_2D,null,0);t.bindFramebuffer(n.READ_FRAMEBUFFER,Le.__webglMultisampledFramebuffer),D.texture.mipmaps.length>0?t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Le.__webglFramebuffer[0]):t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Le.__webglFramebuffer);for(let ve=0;ve<S.length;ve++){if(D.resolveDepthBuffer&&(D.depthBuffer&&(we|=n.DEPTH_BUFFER_BIT),D.stencilBuffer&&D.resolveStencilBuffer&&(we|=n.STENCIL_BUFFER_BIT)),z){n.framebufferRenderbuffer(n.READ_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.RENDERBUFFER,Le.__webglColorRenderbuffer[ve]);let K=i.get(S[ve]).__webglTexture;n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,K,0)}n.blitFramebuffer(0,0,$,_e,0,0,$,_e,we,n.NEAREST),a===!0&&(Ne.length=0,Ne.push(n.COLOR_ATTACHMENT0+ve),D.depthBuffer&&D.storeMultisampledDepthBuffer===!1&&Ne.push(ke),n.invalidateFramebuffer(n.READ_FRAMEBUFFER,Ne))}if(t.bindFramebuffer(n.READ_FRAMEBUFFER,null),t.bindFramebuffer(n.DRAW_FRAMEBUFFER,null),z)for(let ve=0;ve<S.length;ve++){t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglMultisampledFramebuffer),n.framebufferRenderbuffer(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.RENDERBUFFER,Le.__webglColorRenderbuffer[ve]);let K=i.get(S[ve]).__webglTexture;t.bindFramebuffer(n.FRAMEBUFFER,Le.__webglFramebuffer),n.framebufferTexture2D(n.DRAW_FRAMEBUFFER,n.COLOR_ATTACHMENT0+ve,n.TEXTURE_2D,K,0)}t.bindFramebuffer(n.DRAW_FRAMEBUFFER,Le.__webglMultisampledFramebuffer)}else if(D.depthBuffer&&D.storeMultisampledDepthBuffer===!1&&a){let S=D.stencilBuffer?n.DEPTH_STENCIL_ATTACHMENT:n.DEPTH_ATTACHMENT;n.invalidateFramebuffer(n.DRAW_FRAMEBUFFER,[S])}}}function ye(D){return Math.min(r.maxSamples,D.samples)}function U(D){let S=i.get(D);return D.samples>0&&e.has("WEBGL_multisampled_render_to_texture")===!0&&S.__useRenderToTexture!==!1}function fe(D){let S=o.render.frame;u.get(D)!==S&&(u.set(D,S),D.update())}function be(D,S){let $=D.colorSpace,_e=D.format,we=D.type;return D.isCompressedTexture===!0||D.isVideoTexture===!0||$!==So&&$!==q0&&(Wt.getTransfer($)===t0?(_e!==Bn||we!==Un)&&wt("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):At("WebGLTextures: Unsupported texture color space:",$)),S}function de(D){return typeof HTMLImageElement<"u"&&D instanceof HTMLImageElement?(c.width=D.naturalWidth||D.width,c.height=D.naturalHeight||D.height):typeof VideoFrame<"u"&&D instanceof VideoFrame?(c.width=D.displayWidth,c.height=D.displayHeight):(c.width=D.width,c.height=D.height),c}this.allocateTextureUnit=ze,this.resetTextureUnits=pe,this.getTextureUnits=xe,this.setTextureUnits=Fe,this.setTexture2D=ue,this.setTexture2DArray=me,this.setTexture3D=W,this.setTextureCube=O,this.rebindTextures=j,this.setupRenderTarget=le,this.updateRenderTargetMipmap=Y,this.updateMultisampleRenderTarget=Ue,this.setupDepthRenderbuffer=G,this.setupFrameBufferTexture=te,this.useMultisampledRTT=U,this.dispose=H}function m8(n,e){function t(i,r=q0){let s,o=Wt.getTransfer(r);if(i===Un)return n.UNSIGNED_BYTE;if(i===$1)return n.UNSIGNED_SHORT_4_4_4_4;if(i===K1)return n.UNSIGNED_SHORT_5_5_5_1;if(i===o2)return n.UNSIGNED_INT_5_9_9_9_REV;if(i===a2)return n.UNSIGNED_INT_10F_11F_11F_REV;if(i===r2)return n.BYTE;if(i===s2)return n.SHORT;if(i===Us)return n.UNSIGNED_SHORT;if(i===Y1)return n.INT;if(i===li)return n.UNSIGNED_INT;if(i===$n)return n.FLOAT;if(i===o0)return n.HALF_FLOAT;if(i===l2)return n.ALPHA;if(i===c2)return n.RGB;if(i===Bn)return n.RGBA;if(i===Oi)return n.DEPTH_COMPONENT;if(i===Xi)return n.DEPTH_STENCIL;if(i===J1)return n.RED;if(i===j1)return n.RED_INTEGER;if(i===ur)return n.RG;if(i===e5)return n.RG_INTEGER;if(i===t5)return n.RGBA_INTEGER;if(i===ra||i===sa||i===oa||i===aa)if(o===t0)if(s=e.get("WEBGL_compressed_texture_s3tc_srgb"),s!==null){if(i===ra)return s.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(i===sa)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(i===oa)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(i===aa)return s.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(s=e.get("WEBGL_compressed_texture_s3tc"),s!==null){if(i===ra)return s.COMPRESSED_RGB_S3TC_DXT1_EXT;if(i===sa)return s.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(i===oa)return s.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(i===aa)return s.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(i===n5||i===i5||i===r5||i===s5)if(s=e.get("WEBGL_compressed_texture_pvrtc"),s!==null){if(i===n5)return s.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(i===i5)return s.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(i===r5)return s.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(i===s5)return s.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(i===o5||i===a5||i===l5||i===c5||i===u5||i===la||i===h5)if(s=e.get("WEBGL_compressed_texture_etc"),s!==null){if(i===o5||i===a5)return o===t0?s.COMPRESSED_SRGB8_ETC2:s.COMPRESSED_RGB8_ETC2;if(i===l5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:s.COMPRESSED_RGBA8_ETC2_EAC;if(i===c5)return s.COMPRESSED_R11_EAC;if(i===u5)return s.COMPRESSED_SIGNED_R11_EAC;if(i===la)return s.COMPRESSED_RG11_EAC;if(i===h5)return s.COMPRESSED_SIGNED_RG11_EAC}else return null;if(i===d5||i===f5||i===p5||i===m5||i===v5||i===g5||i===x5||i===y5||i===Q5||i===E5||i===M5||i===b5||i===w5||i===_5)if(s=e.get("WEBGL_compressed_texture_astc"),s!==null){if(i===d5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:s.COMPRESSED_RGBA_ASTC_4x4_KHR;if(i===f5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:s.COMPRESSED_RGBA_ASTC_5x4_KHR;if(i===p5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:s.COMPRESSED_RGBA_ASTC_5x5_KHR;if(i===m5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:s.COMPRESSED_RGBA_ASTC_6x5_KHR;if(i===v5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:s.COMPRESSED_RGBA_ASTC_6x6_KHR;if(i===g5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:s.COMPRESSED_RGBA_ASTC_8x5_KHR;if(i===x5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:s.COMPRESSED_RGBA_ASTC_8x6_KHR;if(i===y5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:s.COMPRESSED_RGBA_ASTC_8x8_KHR;if(i===Q5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:s.COMPRESSED_RGBA_ASTC_10x5_KHR;if(i===E5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:s.COMPRESSED_RGBA_ASTC_10x6_KHR;if(i===M5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:s.COMPRESSED_RGBA_ASTC_10x8_KHR;if(i===b5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:s.COMPRESSED_RGBA_ASTC_10x10_KHR;if(i===w5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:s.COMPRESSED_RGBA_ASTC_12x10_KHR;if(i===_5)return o===t0?s.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:s.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(i===S5||i===T5||i===A5)if(s=e.get("EXT_texture_compression_bptc"),s!==null){if(i===S5)return o===t0?s.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:s.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(i===T5)return s.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(i===A5)return s.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(i===R5||i===C5||i===ca||i===P5)if(s=e.get("EXT_texture_compression_rgtc"),s!==null){if(i===R5)return s.COMPRESSED_RED_RGTC1_EXT;if(i===C5)return s.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(i===ca)return s.COMPRESSED_RED_GREEN_RGTC2_EXT;if(i===P5)return s.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return i===Zr?n.UNSIGNED_INT_24_8:n[i]!==void 0?n[i]:null}return{convert:t}}var v8=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,g8=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,H2=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(e,t){if(this.texture===null){let i=new No(e.texture);(e.depthNear!==t.depthNear||e.depthFar!==t.depthFar)&&(this.depthNear=e.depthNear,this.depthFar=e.depthFar),this.texture=i}}getMesh(e){if(this.texture!==null&&this.mesh===null){let t=e.cameras[0].viewport,i=new Ye({vertexShader:v8,fragmentShader:g8,uniforms:{depthColor:{value:this.texture},depthWidth:{value:t.z},depthHeight:{value:t.w}}});this.mesh=new Ae(new rt(20,20),i)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},U2=class extends gi{constructor(e,t){super();let i=this,r=null,s=1,o=null,l="local-floor",a=1,c=null,u=null,d=null,h=null,f=null,m=null,E=typeof XRWebGLBinding<"u",g=new H2,p={},x=t.getContextAttributes(),M=null,y=null,w=[],b=[],v=new De,Q=null,_=null,T=new D0;T.viewport=new Ut;let A=new D0;A.viewport=new Ut;let C=[T,A],se=new G1,I=null,H=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(Pe){let ue=w[Pe];return ue===void 0&&(ue=new Ss,w[Pe]=ue),ue.getTargetRaySpace()},this.getControllerGrip=function(Pe){let ue=w[Pe];return ue===void 0&&(ue=new Ss,w[Pe]=ue),ue.getGripSpace()},this.getHand=function(Pe){let ue=w[Pe];return ue===void 0&&(ue=new Ss,w[Pe]=ue),ue.getHandSpace()};function ie(Pe){let ue=b.indexOf(Pe.inputSource);if(ue===-1)return;let me=w[ue];me!==void 0&&(me.update(Pe.inputSource,Pe.frame,c||o),me.dispatchEvent({type:Pe.type,data:Pe.inputSource}))}function k(){r.removeEventListener("select",ie),r.removeEventListener("selectstart",ie),r.removeEventListener("selectend",ie),r.removeEventListener("squeeze",ie),r.removeEventListener("squeezestart",ie),r.removeEventListener("squeezeend",ie),r.removeEventListener("end",k),r.removeEventListener("inputsourceschange",X);for(let Pe=0;Pe<w.length;Pe++){let ue=b[Pe];ue!==null&&(b[Pe]=null,w[Pe].disconnect(ue))}I=null,H=null,g.reset();for(let Pe in p)delete p[Pe];if(e.setRenderTarget(M),f=null,h=null,d=null,r=null,y=null,ze.stop(),i.isPresenting=!1,e.setPixelRatio(Q),e.setSize(v.width,v.height,!1),_!==null){let Pe=_.camera;Pe.fov=_.fov,Pe.zoom=_.zoom,Pe.updateProjectionMatrix(),_=null}i.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(Pe){s=Pe,i.isPresenting===!0&&wt("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(Pe){l=Pe,i.isPresenting===!0&&wt("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||o},this.setReferenceSpace=function(Pe){c=Pe},this.getBaseLayer=function(){return h!==null?h:f},this.getBinding=function(){return d===null&&E&&(d=new XRWebGLBinding(r,t)),d},this.getFrame=function(){return m},this.getSession=function(){return r},this.setSession=async function(Pe){if(r=Pe,r!==null){if(M=e.getRenderTarget(),r.addEventListener("select",ie),r.addEventListener("selectstart",ie),r.addEventListener("selectend",ie),r.addEventListener("squeeze",ie),r.addEventListener("squeezestart",ie),r.addEventListener("squeezeend",ie),r.addEventListener("end",k),r.addEventListener("inputsourceschange",X),x.xrCompatible!==!0&&await t.makeXRCompatible(),Q=e.getPixelRatio(),e.getSize(v),E&&"createProjectionLayer"in XRWebGLBinding.prototype){let me=null,W=null,O=null;x.depth&&(O=x.stencil?t.DEPTH24_STENCIL8:t.DEPTH_COMPONENT24,me=x.stencil?Xi:Oi,W=x.stencil?Zr:li);let P={colorFormat:t.RGBA8,depthFormat:O,scaleFactor:s};d=this.getBinding(),h=d.createProjectionLayer(P),r.updateRenderState({layers:[h]}),e.setPixelRatio(1),e.setSize(h.textureWidth,h.textureHeight,!1),y=new qt(h.textureWidth,h.textureHeight,{format:Bn,type:Un,depthTexture:new si(h.textureWidth,h.textureHeight,W,void 0,void 0,void 0,void 0,void 0,void 0,me),stencilBuffer:x.stencil,colorSpace:e.outputColorSpace,samples:x.antialias?4:0,resolveDepthBuffer:h.ignoreDepthValues===!1,resolveStencilBuffer:h.ignoreDepthValues===!1,storeMultisampledDepthBuffer:h.ignoreDepthValues===!1,storeMultisampledStencilBuffer:h.ignoreDepthValues===!1})}else{let me={antialias:x.antialias,alpha:!0,depth:x.depth,stencil:x.stencil,framebufferScaleFactor:s};f=new XRWebGLLayer(r,t,me),r.updateRenderState({baseLayer:f}),e.setPixelRatio(1),e.setSize(f.framebufferWidth,f.framebufferHeight,!1),y=new qt(f.framebufferWidth,f.framebufferHeight,{format:Bn,type:Un,colorSpace:e.outputColorSpace,stencilBuffer:x.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}y.isXRRenderTarget=!0,this.setFoveation(a),c=null,o=await r.requestReferenceSpace(l),ze.setContext(r),ze.start(),i.isPresenting=!0,i.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(r!==null)return r.environmentBlendMode},this.getDepthTexture=function(){return g.getDepthTexture()};function X(Pe){for(let ue=0;ue<Pe.removed.length;ue++){let me=Pe.removed[ue],W=b.indexOf(me);W>=0&&(b[W]=null,w[W].disconnect(me))}for(let ue=0;ue<Pe.added.length;ue++){let me=Pe.added[ue],W=b.indexOf(me);if(W===-1){for(let P=0;P<w.length;P++)if(P>=b.length){b.push(me),W=P;break}else if(b[P]===null){b[P]=me,W=P;break}if(W===-1)break}let O=w[W];O&&O.connect(me)}}function ne(Pe,ue){ue===null?Pe.matrixWorld.copy(Pe.matrix):Pe.matrixWorld.multiplyMatrices(ue.matrixWorld,Pe.matrix),Pe.matrixWorldInverse.copy(Pe.matrixWorld).invert()}this.updateCamera=function(Pe){if(r===null)return;let ue=Pe.near,me=Pe.far;g.texture!==null&&(g.depthNear>0&&(ue=g.depthNear),g.depthFar>0&&(me=g.depthFar)),se.near=A.near=T.near=ue,se.far=A.far=T.far=me,(I!==se.near||H!==se.far)&&(r.updateRenderState({depthNear:se.near,depthFar:se.far}),I=se.near,H=se.far),se.layers.mask=Pe.layers.mask|6,T.layers.mask=se.layers.mask&-5,A.layers.mask=se.layers.mask&-3;let W=Pe.parent,O=se.cameras;ne(se,W);for(let P=0;P<O.length;P++)ne(O[P],W);se.projectionMatrix.copy(T.projectionMatrix),se.projectionMatrixInverse.copy(T.projectionMatrixInverse),_===null&&Pe.isPerspectiveCamera&&(_={camera:Pe,fov:Pe.fov,zoom:Pe.zoom}),pe(Pe,se,W)};function pe(Pe,ue,me){me===null?Pe.matrix.copy(ue.matrixWorld):(Pe.matrix.copy(me.matrixWorld),Pe.matrix.invert(),Pe.matrix.multiply(ue.matrixWorld)),Pe.matrix.decompose(Pe.position,Pe.quaternion,Pe.scale),Pe.updateMatrixWorld(!0),Pe.projectionMatrix.copy(ue.projectionMatrix),Pe.projectionMatrixInverse.copy(ue.projectionMatrixInverse),Pe.isPerspectiveCamera&&(Pe.fov=ws*2*Math.atan(1/Pe.projectionMatrix.elements[5]),Pe.zoom=1)}this.getCamera=function(){return se},this.getFoveation=function(){if(!(h===null&&f===null))return a},this.setFoveation=function(Pe){a=Pe,h!==null&&(h.fixedFoveation=Pe),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=Pe)},this.hasDepthSensing=function(){return g.texture!==null},this.getDepthSensingMesh=function(){return g.getMesh(se)},this.getCameraTexture=function(Pe){return p[Pe]};let xe=null;function Fe(Pe,ue){if(u=ue.getViewerPose(c||o),m=ue,u!==null){let me=u.views;f!==null&&(e.setRenderTargetFramebuffer(y,f.framebuffer),e.setRenderTarget(y));let W=!1;me.length!==se.cameras.length&&(se.cameras.length=0,W=!0);for(let oe=0;oe<me.length;oe++){let J=me[oe],ce=null;if(f!==null)ce=f.getViewport(J);else{let ee=d.getViewSubImage(h,J);ce=ee.viewport,oe===0&&(e.setRenderTargetTextures(y,ee.colorTexture,ee.depthStencilTexture),e.setRenderTarget(y))}let L=C[oe];L===void 0&&(L=new D0,L.layers.enable(oe),L.viewport=new Ut,C[oe]=L),L.matrix.fromArray(J.transform.matrix),L.matrix.decompose(L.position,L.quaternion,L.scale),L.projectionMatrix.fromArray(J.projectionMatrix),L.projectionMatrixInverse.copy(L.projectionMatrix).invert(),L.viewport.set(ce.x,ce.y,ce.width,ce.height),oe===0&&(se.matrix.copy(L.matrix),se.matrix.decompose(se.position,se.quaternion,se.scale)),W===!0&&se.cameras.push(L)}let O=r.enabledFeatures;if(O&&O.includes("depth-sensing")&&r.depthUsage=="gpu-optimized"&&E){d=i.getBinding();let oe=d.getDepthInformation(me[0]);oe&&oe.isValid&&oe.texture&&g.init(oe,r.renderState)}if(O&&O.includes("camera-access")&&E){e.state.unbindTexture(),d=i.getBinding();for(let oe=0;oe<me.length;oe++){let J=me[oe].camera;if(J){let ce=p[J];ce||(ce=new No,p[J]=ce);let L=d.getCameraImage(J);ce.sourceTexture=L}}}}for(let me=0;me<w.length;me++){let W=b[me],O=w[me];W!==null&&O!==void 0&&O.update(W,ue,c||o)}xe&&xe(Pe,ue),ue.detectedPlanes&&i.dispatchEvent({type:"planesdetected",data:ue}),m=null}let ze=new Cu;ze.setAnimationLoop(Fe),this.setAnimationLoop=function(Pe){xe=Pe},this.dispose=function(){}}},x8=new Mt,ku=new yt;ku.set(-1,0,0,0,1,0,0,0,1);function y8(n,e){function t(g,p){g.matrixAutoUpdate===!0&&g.updateMatrix(),p.value.copy(g.matrix)}function i(g,p){p.color.getRGB(g.fogColor.value,Q2(n)),p.isFog?(g.fogNear.value=p.near,g.fogFar.value=p.far):p.isFogExp2&&(g.fogDensity.value=p.density)}function r(g,p,x,M,y){p.isNodeMaterial?p.uniformsNeedUpdate=!1:p.isMeshBasicMaterial?s(g,p):p.isMeshLambertMaterial?(s(g,p),p.envMap&&(g.envMapIntensity.value=p.envMapIntensity)):p.isMeshToonMaterial?(s(g,p),d(g,p)):p.isMeshPhongMaterial?(s(g,p),u(g,p),p.envMap&&(g.envMapIntensity.value=p.envMapIntensity)):p.isMeshStandardMaterial?(s(g,p),h(g,p),p.isMeshPhysicalMaterial&&f(g,p,y)):p.isMeshMatcapMaterial?(s(g,p),m(g,p)):p.isMeshDepthMaterial?s(g,p):p.isMeshDistanceMaterial?(s(g,p),E(g,p)):p.isMeshNormalMaterial?s(g,p):p.isLineBasicMaterial?(o(g,p),p.isLineDashedMaterial&&l(g,p)):p.isPointsMaterial?a(g,p,x,M):p.isSpriteMaterial?c(g,p):p.isShadowMaterial?(g.color.value.copy(p.color),g.opacity.value=p.opacity):p.isShaderMaterial&&(p.uniformsNeedUpdate=!1)}function s(g,p){g.opacity.value=p.opacity,p.color&&g.diffuse.value.copy(p.color),p.emissive&&g.emissive.value.copy(p.emissive).multiplyScalar(p.emissiveIntensity),p.map&&(g.map.value=p.map,t(p.map,g.mapTransform)),p.alphaMap&&(g.alphaMap.value=p.alphaMap,t(p.alphaMap,g.alphaMapTransform)),p.bumpMap&&(g.bumpMap.value=p.bumpMap,t(p.bumpMap,g.bumpMapTransform),g.bumpScale.value=p.bumpScale,p.side===l0&&(g.bumpScale.value*=-1)),p.normalMap&&(g.normalMap.value=p.normalMap,t(p.normalMap,g.normalMapTransform),g.normalScale.value.copy(p.normalScale),p.side===l0&&g.normalScale.value.negate()),p.displacementMap&&(g.displacementMap.value=p.displacementMap,t(p.displacementMap,g.displacementMapTransform),g.displacementScale.value=p.displacementScale,g.displacementBias.value=p.displacementBias),p.emissiveMap&&(g.emissiveMap.value=p.emissiveMap,t(p.emissiveMap,g.emissiveMapTransform)),p.specularMap&&(g.specularMap.value=p.specularMap,t(p.specularMap,g.specularMapTransform)),p.alphaTest>0&&(g.alphaTest.value=p.alphaTest);let x=e.get(p),M=x.envMap,y=x.envMapRotation;M&&(g.envMap.value=M,g.envMapRotation.value.setFromMatrix4(x8.makeRotationFromEuler(y)).transpose(),M.isCubeTexture&&M.isRenderTargetTexture===!1&&g.envMapRotation.value.premultiply(ku),g.reflectivity.value=p.reflectivity,g.ior.value=p.ior,g.refractionRatio.value=p.refractionRatio),p.lightMap&&(g.lightMap.value=p.lightMap,g.lightMapIntensity.value=p.lightMapIntensity,t(p.lightMap,g.lightMapTransform)),p.aoMap&&(g.aoMap.value=p.aoMap,g.aoMapIntensity.value=p.aoMapIntensity,t(p.aoMap,g.aoMapTransform))}function o(g,p){g.diffuse.value.copy(p.color),g.opacity.value=p.opacity,p.map&&(g.map.value=p.map,t(p.map,g.mapTransform))}function l(g,p){g.dashSize.value=p.dashSize,g.totalSize.value=p.dashSize+p.gapSize,g.scale.value=p.scale}function a(g,p,x,M){g.diffuse.value.copy(p.color),g.opacity.value=p.opacity,g.size.value=p.size*x,g.scale.value=M*.5,p.map&&(g.map.value=p.map,t(p.map,g.uvTransform)),p.alphaMap&&(g.alphaMap.value=p.alphaMap,t(p.alphaMap,g.alphaMapTransform)),p.alphaTest>0&&(g.alphaTest.value=p.alphaTest)}function c(g,p){g.diffuse.value.copy(p.color),g.opacity.value=p.opacity,g.rotation.value=p.rotation,p.map&&(g.map.value=p.map,t(p.map,g.mapTransform)),p.alphaMap&&(g.alphaMap.value=p.alphaMap,t(p.alphaMap,g.alphaMapTransform)),p.alphaTest>0&&(g.alphaTest.value=p.alphaTest)}function u(g,p){g.specular.value.copy(p.specular),g.shininess.value=Math.max(p.shininess,1e-4)}function d(g,p){p.gradientMap&&(g.gradientMap.value=p.gradientMap)}function h(g,p){g.metalness.value=p.metalness,p.metalnessMap&&(g.metalnessMap.value=p.metalnessMap,t(p.metalnessMap,g.metalnessMapTransform)),g.roughness.value=p.roughness,p.roughnessMap&&(g.roughnessMap.value=p.roughnessMap,t(p.roughnessMap,g.roughnessMapTransform)),p.envMap&&(g.envMapIntensity.value=p.envMapIntensity)}function f(g,p,x){g.ior.value=p.ior,p.diffuseRoughness>0&&(g.diffuseRoughness.value=p.diffuseRoughness,p.diffuseRoughnessMap&&(g.diffuseRoughnessMap.value=p.diffuseRoughnessMap,t(p.diffuseRoughnessMap,g.diffuseRoughnessMapTransform))),p.sheen>0&&(g.sheenColor.value.copy(p.sheenColor).multiplyScalar(p.sheen),g.sheenRoughness.value=p.sheenRoughness,p.sheenColorMap&&(g.sheenColorMap.value=p.sheenColorMap,t(p.sheenColorMap,g.sheenColorMapTransform)),p.sheenRoughnessMap&&(g.sheenRoughnessMap.value=p.sheenRoughnessMap,t(p.sheenRoughnessMap,g.sheenRoughnessMapTransform))),p.clearcoat>0&&(g.clearcoat.value=p.clearcoat,g.clearcoatRoughness.value=p.clearcoatRoughness,p.clearcoatMap&&(g.clearcoatMap.value=p.clearcoatMap,t(p.clearcoatMap,g.clearcoatMapTransform)),p.clearcoatRoughnessMap&&(g.clearcoatRoughnessMap.value=p.clearcoatRoughnessMap,t(p.clearcoatRoughnessMap,g.clearcoatRoughnessMapTransform)),p.clearcoatNormalMap&&(g.clearcoatNormalMap.value=p.clearcoatNormalMap,t(p.clearcoatNormalMap,g.clearcoatNormalMapTransform),g.clearcoatNormalScale.value.copy(p.clearcoatNormalScale),p.side===l0&&g.clearcoatNormalScale.value.negate())),p.dispersion>0&&(g.dispersion.value=p.dispersion),p.retroreflectivity>0&&(g.retroreflectivity.value=p.retroreflectivity),p.iridescence>0&&(g.iridescence.value=p.iridescence,g.iridescenceIOR.value=p.iridescenceIOR,g.iridescenceThicknessMinimum.value=p.iridescenceThicknessMinimum,g.iridescenceThicknessMaximum.value=p.iridescenceThicknessMaximum,p.iridescenceMap&&(g.iridescenceMap.value=p.iridescenceMap,t(p.iridescenceMap,g.iridescenceMapTransform)),p.iridescenceThicknessMap&&(g.iridescenceThicknessMap.value=p.iridescenceThicknessMap,t(p.iridescenceThicknessMap,g.iridescenceThicknessMapTransform))),p.transmission>0&&(g.transmission.value=p.transmission,g.transmissionSamplerMap.value=x.texture,g.transmissionSamplerSize.value.set(x.width,x.height),p.transmissionMap&&(g.transmissionMap.value=p.transmissionMap,t(p.transmissionMap,g.transmissionMapTransform)),g.thickness.value=p.thickness,p.thicknessMap&&(g.thicknessMap.value=p.thicknessMap,t(p.thicknessMap,g.thicknessMapTransform)),g.attenuationDistance.value=p.attenuationDistance,g.attenuationColor.value.copy(p.attenuationColor)),p.anisotropy>0&&(g.anisotropyVector.value.set(p.anisotropy*Math.cos(p.anisotropyRotation),p.anisotropy*Math.sin(p.anisotropyRotation)),p.anisotropyMap&&(g.anisotropyMap.value=p.anisotropyMap,t(p.anisotropyMap,g.anisotropyMapTransform))),g.specularIntensity.value=p.specularIntensity,g.specularColor.value.copy(p.specularColor),p.specularColorMap&&(g.specularColorMap.value=p.specularColorMap,t(p.specularColorMap,g.specularColorMapTransform)),p.specularIntensityMap&&(g.specularIntensityMap.value=p.specularIntensityMap,t(p.specularIntensityMap,g.specularIntensityMapTransform))}function m(g,p){p.matcap&&(g.matcap.value=p.matcap)}function E(g,p){let x=e.get(p).light;g.referencePosition.value.setFromMatrixPosition(x.matrixWorld),g.nearDistance.value=x.shadow.camera.near,g.farDistance.value=x.shadow.camera.far}return{refreshFogUniforms:i,refreshMaterialUniforms:r}}function Q8(n,e,t,i){let r={},s={};function o(x,M){let y=M.program;i.uniformBlockBinding(x,y,r[x.id])}function l(x,M){let y=r[x.id];y===void 0&&(m(x),y=a(x),r[x.id]=y,x.addEventListener("dispose",g));let w=M.program;i.updateUBOMapping(x,w);let b=e.render.frame;s[x.id]!==b&&(c(x),s[x.id]=b)}function a(x){let M=n.createBuffer(),y=x.__size,w=x.usage;return n.bindBuffer(n.UNIFORM_BUFFER,M),n.bufferData(n.UNIFORM_BUFFER,y,w),n.bindBuffer(n.UNIFORM_BUFFER,null),M}function c(x){let M=r[x.id],y=x.uniforms,w=x.__cache;n.bindBuffer(n.UNIFORM_BUFFER,M);for(let b=0,v=y.length;b<v;b++){let Q=y[b];if(Array.isArray(Q))for(let _=0,T=Q.length;_<T;_++)u(Q[_],b,_,w);else u(Q,b,0,w)}n.bindBuffer(n.UNIFORM_BUFFER,null)}function u(x,M,y,w){if(h(x,M,y,w)===!0){let b=x.__offset,v=x.value;if(Array.isArray(v)){let Q=0;for(let _=0;_<v.length;_++){let T=v[_],A=E(T,!0);d(T,x.__data,Q),Q+=A.storage/Float32Array.BYTES_PER_ELEMENT}}else d(v,x.__data,0);n.bufferSubData(n.UNIFORM_BUFFER,b,x.__data)}}function d(x,M,y){typeof x=="number"||typeof x=="boolean"?M[y]=x:x.isMatrix3?(M[y]=x.elements[0],M[y+1]=x.elements[1],M[y+2]=x.elements[2],M[y+3]=0,M[y+4]=x.elements[3],M[y+5]=x.elements[4],M[y+6]=x.elements[5],M[y+7]=0,M[y+8]=x.elements[6],M[y+9]=x.elements[7],M[y+10]=x.elements[8],M[y+11]=0):ArrayBuffer.isView(x)?M.set(x.subarray(0,M.length-y),y):x.toArray(M,y)}function h(x,M,y,w){let b=x.value,v=M+"_"+y;if(Array.isArray(b)){w[v]===void 0&&(w[v]=[]);let Q=w[v],_=!1;for(let T=0;T<b.length;T++)f(b[T],Q,T)===!0&&(_=!0);return _}return f(b,w,v)}function f(x,M,y){if(M[y]===void 0)return typeof x=="number"||typeof x=="boolean"?M[y]=x:ArrayBuffer.isView(x)?M[y]=x.slice():M[y]=x.clone(),!0;{let w=M[y];if(typeof x=="number"||typeof x=="boolean"){if(w!==x)return M[y]=x,!0}else{if(ArrayBuffer.isView(x))return!0;if(w.equals(x)===!1)return w.copy(x),!0}}return!1}function m(x){let M=x.uniforms,y=0,w=16;for(let v=0,Q=M.length;v<Q;v++){let _=Array.isArray(M[v])?M[v]:[M[v]];for(let T=0,A=_.length;T<A;T++){let C=_[T],se=Array.isArray(C.value)?C.value:[C.value],I=Array.isArray(M[v])||Array.isArray(C.value),H=y;for(let k=0,X=se.length;k<X;k++){let ne=se[k],pe=E(ne,I),xe=y%w,Fe=xe%pe.boundary,ze=xe+Fe;y+=Fe,ze!==0&&w-ze<pe.storage&&(y+=w-ze),k===0&&(H=y),y+=pe.storage}let ie=C.type==="int"?Int32Array:C.type==="uint"?Uint32Array:Float32Array;C.__data=new ie((y-H)/Float32Array.BYTES_PER_ELEMENT),C.__offset=H}}let b=y%w;return b>0&&(y+=w-b),x.__size=y,x.__cache={},this}function E(x,M){let y={boundary:0,storage:0};return typeof x=="number"||typeof x=="boolean"?(y.boundary=4,y.storage=4):x.isVector2?(y.boundary=8,y.storage=8):x.isVector3||x.isColor?(y.boundary=16,y.storage=12):x.isVector4?(y.boundary=16,y.storage=16):x.isMatrix3?(y.boundary=16,y.storage=48):x.isMatrix4?(y.boundary=16,y.storage=64):x.isTexture?wt("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(x)?(y.boundary=16,y.storage=x.byteLength):wt("WebGLRenderer: Unsupported uniform value type.",x),M===!0&&(y.boundary=16,y.storage=Math.ceil(y.storage/16)*16),y}function g(x){let M=x.target;M.removeEventListener("dispose",g),n.deleteBuffer(r[M.id]),delete r[M.id],delete s[M.id]}function p(){for(let x in r)n.deleteBuffer(r[x]);r={},s={}}return{bind:o,update:l,dispose:p}}var E8=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),Mi=null;function M8(){return Mi===null&&(Mi=new Ur(E8,16,16,ur,o0),Mi.name="DFG_LUT",Mi.minFilter=M0,Mi.magFilter=M0,Mi.wrapS=K0,Mi.wrapT=K0,Mi.generateMipmaps=!1,Mi.needsUpdate=!0),Mi}var hr=class{constructor(e={}){let{canvas:t=$3(),context:i=null,depth:r=!0,stencil:s=!1,alpha:o=!1,antialias:l=!1,premultipliedAlpha:a=!0,preserveDrawingBuffer:c=!1,powerPreference:u="default",failIfMajorPerformanceCaveat:d=!1,reversedDepthBuffer:h=!1,outputBufferType:f=Un}=e;this.isWebGLRenderer=!0;let m;if(i!==null){if(typeof WebGLRenderingContext<"u"&&i instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");m=i.getContextAttributes().alpha}else m=o;let E=f,g=new Set([t5,e5,j1]),p=new Set([Un,li,Us,Zr,$1,K1]),x=new Uint32Array(4),M=new Int32Array(4),y={textures:[],min:[],max:[],resolution:[]},w=null,b=null,v=[],Q=[],_=null;this.domElement=t,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Hn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let T=this,A=!1,C=null,se=null,I=null,H=null;this._outputColorSpace=h0;let ie=0,k=0,X=null,ne=-1,pe=null,xe=new Ut,Fe=new Ut,ze=null,Pe=new Ve(0),ue=0,me=t.width,W=t.height,O=1,P=null,B=null,oe=new Ut(0,0,me,W),J=new Ut(0,0,me,W),ce=!1,L=new Br,ee=new _1,re=!1,N=!1,te=new Mt,he=new R,V=new Ut,G={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},j=!1;function le(){return X===null?O:1}let Y=i;function Ne(F,ae){return t.getContext(F,ae)}let Ue,ye,U,fe,be,de,D,S,$,_e,we,ke,Le,z,q,ve,K,Te,ge,Z,Qe,Se,Be;try{let F={alpha:!0,depth:r,stencil:s,antialias:l,premultipliedAlpha:a,preserveDrawingBuffer:c,powerPreference:u,failIfMajorPerformanceCaveat:d};if("setAttribute"in t&&t.setAttribute("data-engine",`three.js r${"187"}`),t.addEventListener("webglcontextlost",Ge,!1),t.addEventListener("webglcontextrestored",Xe,!1),t.addEventListener("webglcontextcreationerror",qe,!1),Y===null){let ae="webgl2";if(Y=Ne(ae,F),Y===null)throw Ne(ae)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}$e()}catch(F){throw t.removeEventListener("webglcontextlost",Ge,!1),t.removeEventListener("webglcontextrestored",Xe,!1),t.removeEventListener("webglcontextcreationerror",qe,!1),At("WebGLRenderer: "+F.message),F}function $e(){Ue=new I7(Y),Ue.init(),Qe=new m8(Y,Ue),ye=new M7(Y,Ue,e,Qe),U=new f8(Y,Ue),ye.reversedDepthBuffer&&h&&U.buffers.depth.setReversed(!0),se=Y.createFramebuffer(),I=Y.createFramebuffer(),H=Y.createFramebuffer(),fe=new N7(Y),be=new jp,de=new p8(Y,Ue,U,be,ye,Qe,fe),D=new L7(T),S=new H4(Y),Se=new Q7(Y,S),$=new F7(Y,S,fe,Se),_e=new U7(Y,$,S,Se,fe),Te=new H7(Y,ye,de),q=new b7(be),we=new Jp(T,D,Ue,ye,Se,q),ke=new y8(T,be),Le=new t8,z=new a8(Ue),K=new y7(T,D,U,_e,m,a),ve=new d8(T,_e,ye),Be=new Q8(Y,fe,ye,U),ge=new E7(Y,Ue,fe),Z=new D7(Y,Ue,fe),fe.programs=we.programs,T.capabilities=ye,T.extensions=Ue,T.properties=be,T.renderLists=Le,T.shadowMap=ve,T.state=U,T.info=fe}E!==Un&&(_=new k7(E,t.width,t.height,l,r,s));let Me=new U2(T,Y);this.xr=Me,this.getContext=function(){return Y},this.getContextAttributes=function(){return Y.getContextAttributes()},this.forceContextLoss=function(){let F=Ue.get("WEBGL_lose_context");F&&F.loseContext()},this.forceContextRestore=function(){let F=Ue.get("WEBGL_lose_context");F&&F.restoreContext()},this.getPixelRatio=function(){return O},this.setPixelRatio=function(F){F!==void 0&&(O=F,this.setSize(me,W,!1))},this.getSize=function(F){return F.set(me,W)},this.setSize=function(F,ae,Re=!0){if(Me.isPresenting){wt("WebGLRenderer: Can't change size while VR device is presenting.");return}me=F,W=ae,t.width=Math.floor(F*O),t.height=Math.floor(ae*O),Re===!0&&(t.style.width=F+"px",t.style.height=ae+"px"),_!==null&&_.setSize(t.width,t.height),this.setViewport(0,0,F,ae)},this.getDrawingBufferSize=function(F){return F.set(me*O,W*O).floor()},this.setDrawingBufferSize=function(F,ae,Re){me=F,W=ae,O=Re,t.width=Math.floor(F*Re),t.height=Math.floor(ae*Re),this.setViewport(0,0,F,ae)},this.setEffects=function(F){if(E===Un){At("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(F){for(let ae=0;ae<F.length;ae++)if(F[ae].isOutputPass===!0){wt("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}_.setEffects(F||[])},this.getCurrentViewport=function(F){return F.copy(xe)},this.getViewport=function(F){return F.copy(oe)},this.setViewport=function(F,ae,Re,Ce){F.isVector4?oe.set(F.x,F.y,F.z,F.w):oe.set(F,ae,Re,Ce),U.viewport(xe.copy(oe).multiplyScalar(le()).round())},this.getScissor=function(F){return F.copy(J)},this.setScissor=function(F,ae,Re,Ce){F.isVector4?J.set(F.x,F.y,F.z,F.w):J.set(F,ae,Re,Ce),U.scissor(Fe.copy(J).multiplyScalar(le()).round())},this.getScissorTest=function(){return ce},this.setScissorTest=function(F){U.setScissorTest(ce=F)},this.setOpaqueSort=function(F){P=F},this.setTransparentSort=function(F){B=F},this.getClearColor=function(F){return F.copy(K.getClearColor())},this.setClearColor=function(){K.setClearColor(...arguments)},this.getClearAlpha=function(){return K.getClearAlpha()},this.setClearAlpha=function(){K.setClearAlpha(...arguments)},this.clear=function(F=!0,ae=!0,Re=!0){let Ce=0;if(F){let Ie=!1;if(X!==null){let et=X.texture.format;Ie=g.has(et)}if(Ie){let et=X.texture.type,lt=p.has(et),je=K.getClearColor(),nt=K.getClearAlpha(),ht=je.r,Ct=je.g,Xt=je.b;lt?(x[0]=ht,x[1]=Ct,x[2]=Xt,x[3]=nt,Y.clearBufferuiv(Y.COLOR,0,x)):(M[0]=ht,M[1]=Ct,M[2]=Xt,M[3]=nt,Y.clearBufferiv(Y.COLOR,0,M))}else Ce|=Y.COLOR_BUFFER_BIT}ae&&(Ce|=Y.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),Re&&(Ce|=Y.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),Ce!==0&&Y.clear(Ce)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(F){F.setRenderer(this),C=F},this.dispose=function(){t.removeEventListener("webglcontextlost",Ge,!1),t.removeEventListener("webglcontextrestored",Xe,!1),t.removeEventListener("webglcontextcreationerror",qe,!1),K.dispose(),Le.dispose(),z.dispose(),de.dispose(),be.dispose(),D.dispose(),_e.dispose(),$.dispose(),Se.dispose(),Be.dispose(),we.dispose(),Me.dispose(),Me.removeEventListener("sessionstart",ss),Me.removeEventListener("sessionend",Cr),nn.stop()};function Ge(F){F.preventDefault(),m2("WebGLRenderer: Context Lost."),A=!0}function Xe(){m2("WebGLRenderer: Context Restored."),A=!1;let F=fe.autoReset,ae=ve.enabled,Re=ve.autoUpdate,Ce=ve.needsUpdate,Ie=ve.type;$e(),fe.autoReset=F,ve.enabled=ae,ve.autoUpdate=Re,ve.needsUpdate=Ce,ve.type=Ie}function qe(F){At("WebGLRenderer: A WebGL context could not be created. Reason: ",F.statusMessage)}function bt(F){let ae=F.target;ae.removeEventListener("dispose",bt),It(ae)}function It(F){Y0(F),be.remove(F)}function Y0(F){let ae=be.get(F).programs;ae!==void 0&&(ae.forEach(function(Re){we.releaseProgram(Re)}),F.isShaderMaterial&&we.releaseShaderCache(F))}this.renderBufferDirect=function(F,ae,Re,Ce,Ie,et){ae===null&&(ae=G);let lt=Ie.isMesh&&Ie.matrixWorld.determinantAffine()<0,je=vl(F,ae,Re,Ce,Ie);U.setMaterial(Ce,lt);let nt=Re.index,ht=1;if(Ce.wireframe===!0){if(nt=$.getWireframeAttribute(Re),nt===void 0)return;ht=2}let Ct=Re.drawRange,Xt=Re.attributes.position,pt=Ct.start*ht,Pt=(Ct.start+Ct.count)*ht;et!==null&&(pt=Math.max(pt,et.start*ht),Pt=Math.min(Pt,(et.start+et.count)*ht)),nt!==null?(pt=Math.max(pt,0),Pt=Math.min(Pt,nt.count)):Xt!=null&&(pt=Math.max(pt,0),Pt=Math.min(Pt,Xt.count));let x0=Pt-pt;if(x0<0||x0===1/0)return;Se.setup(Ie,Ce,je,Re,nt);let Gt,r0=ge;if(nt!==null&&(Gt=S.get(nt),r0=Z,r0.setIndex(Gt)),Ie.isMesh)Ce.wireframe===!0?(U.setLineWidth(Ce.wireframeLinewidth*le()),r0.setMode(Y.LINES)):r0.setMode(Y.TRIANGLES);else if(Ie.isLine){let F0=Ce.linewidth;F0===void 0&&(F0=1),U.setLineWidth(F0*le()),Ie.isLineSegments?r0.setMode(Y.LINES):Ie.isLineLoop?r0.setMode(Y.LINE_LOOP):r0.setMode(Y.LINE_STRIP)}else Ie.isPoints?r0.setMode(Y.POINTS):Ie.isSprite&&r0.setMode(Y.TRIANGLES);if(Ie.isBatchedMesh)if(Ue.get("WEBGL_multi_draw"))r0.renderMultiDraw(Ie._multiDrawStarts,Ie._multiDrawCounts,Ie._multiDrawCount);else{let F0=Ie._multiDrawStarts,dt=Ie._multiDrawCounts,$0=Ie._multiDrawCount,e0=nt?S.get(nt).bytesPerElement:1,yn=be.get(Ce).currentProgram.getUniforms();for(let z0=0;z0<$0;z0++)yn.setValue(Y,"_gl_DrawID",z0),r0.render(F0[z0]/e0,dt[z0])}else if(Ie.isInstancedMesh)r0.renderInstances(pt,x0,Ie.count);else if(Re.isInstancedBufferGeometry){let F0=Re._maxInstanceCount!==void 0?Re._maxInstanceCount:1/0,dt=Math.min(Re.instanceCount,F0);r0.renderInstances(pt,x0,dt)}else r0.render(pt,x0)};function jn(F,ae,Re,Ce){C!==null&&F.isNodeMaterial&&C.setObject(Ce,F),re===!0&&q.setState(F,Re,!1),F.transparent===!0&&F.side===mt&&F.forceSinglePass===!1?(F.side=l0,F.needsUpdate=!0,Lr(F,ae,Ce),F.side=Mn,F.needsUpdate=!0,Lr(F,ae,Ce),F.side=mt):Lr(F,ae,Ce)}this.compile=function(F,ae,Re=null){Re===null&&(Re=F),C!==null&&C.renderStart(F,ae,Re),b=z.get(Re),b.init(ae),Q.push(b),Re.traverseVisible(function(Ie){Ie.isLight&&Ie.layers.test(ae.layers)&&(b.pushLight(Ie),Ie.castShadow&&b.pushShadow(Ie))}),F!==Re&&F.traverseVisible(function(Ie){Ie.isLight&&Ie.layers.test(ae.layers)&&(b.pushLight(Ie),Ie.castShadow&&b.pushShadow(Ie))}),b.setupLights(),C!==null&&C.updateLights(b.state.lightsArray),N=this.localClippingEnabled,re=q.init(this.clippingPlanes,N),re===!0&&q.setGlobalState(this.clippingPlanes,ae),C!==null&&ve.render(b.state.shadowsArray,Re,ae);let Ce=new Set;return F.traverse(function(Ie){if(!(Ie.isMesh||Ie.isPoints||Ie.isLine||Ie.isSprite))return;let et=Ie.material;if(et)if(Array.isArray(et))for(let lt=0;lt<et.length;lt++){let je=et[lt];jn(je,Re,ae,Ie),Ce.add(je)}else jn(et,Re,ae,Ie),Ce.add(et)}),b=Q.pop(),C!==null&&C.renderEnd(),Ce},this.compileAsync=function(F,ae,Re=null){let Ce=this.compile(F,ae,Re);return new Promise(Ie=>{function et(){if(Ce.forEach(function(lt){let nt=be.get(lt).currentProgram;(nt===void 0||nt.isReady())&&Ce.delete(lt)}),Ce.size===0){Ie(F);return}setTimeout(et,10)}Ue.get("KHR_parallel_shader_compile")!==null?et():setTimeout(et,10)})};let ei=null;function An(F){ei&&ei(F)}function ss(){nn.stop()}function Cr(){nn.start()}let nn=new Cu;nn.setAnimationLoop(An),typeof self<"u"&&nn.setContext(self),this.setAnimationLoop=function(F){ei=F,Me.setAnimationLoop(F),F===null?nn.stop():nn.start()},Me.addEventListener("sessionstart",ss),Me.addEventListener("sessionend",Cr),this.render=function(F,ae){if(ae!==void 0&&ae.isCamera!==!0){At("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(A===!0)return;C!==null&&C.renderStart(F,ae);let Re=Me.enabled===!0&&Me.isPresenting===!0,Ce=_!==null&&(X===null||Re)&&_.begin(T,X);if(F.matrixWorldAutoUpdate===!0&&F.updateMatrixWorld(),ae.parent===null&&ae.matrixWorldAutoUpdate===!0&&ae.updateMatrixWorld(),Me.enabled===!0&&Me.isPresenting===!0&&(_===null||_.isCompositing()===!1)&&(Me.cameraAutoUpdate===!0&&Me.updateCamera(ae),ae=Me.getCamera()),F.isScene===!0&&F.onBeforeRender(T,F,ae,X),b=z.get(F,Q.length),b.init(ae),b.state.textureUnits=de.getTextureUnits(),Q.push(b),te.multiplyMatrices(ae.projectionMatrix,ae.matrixWorldInverse),ae.isArrayCamera?ee.setFromArrayCamera(ae):L.setFromProjectionMatrix(te,qn,ae.reversedDepth),N=this.localClippingEnabled,re=q.init(this.clippingPlanes,N),w=Le.get(F,v.length),w.init(),v.push(w),this.info.render.frame++,Me.enabled===!0&&Me.isPresenting===!0){let lt=T.xr.getDepthSensingMesh();lt!==null&&rn(lt,ae,-1/0,T.sortObjects)}rn(F,ae,0,T.sortObjects),w.finish(),C!==null&&C.updateLights(b.state.lightsArray),T.sortObjects===!0&&w.sort(P,B),j=Me.enabled===!1||Me.isPresenting===!1||Me.hasDepthSensing()===!1,j&&K.addToRenderList(w,F),this.info.autoReset===!0&&this.info.reset(),re===!0&&q.beginShadows();let Ie=b.state.shadowsArray;if(ve.render(Ie,F,ae),re===!0&&q.endShadows(),(Ce&&_.hasRenderPass())===!1){let lt=w.opaque,je=w.transmissive;if(b.setupLights(),ae.isArrayCamera){let nt=ae.cameras;if(je.length>0)for(let ht=0,Ct=nt.length;ht<Ct;ht++){let Xt=nt[ht];Pr(lt,je,F,Xt)}j&&K.render(F);for(let ht=0,Ct=nt.length;ht<Ct;ht++){let Xt=nt[ht];mi(w,F,Xt,Xt.viewport)}}else je.length>0&&Pr(lt,je,F,ae),j&&K.render(F),mi(w,F,ae)}X!==null&&k===0&&(de.updateMultisampleRenderTarget(X),de.updateRenderTargetMipmap(X)),Ce&&_.end(T),F.isScene===!0&&F.onAfterRender(T,F,ae),Se.resetDefaultState(),ne=-1,pe=null,Q.pop(),Q.length>0?(b=Q[Q.length-1],de.setTextureUnits(b.state.textureUnits),re===!0&&q.setGlobalState(T.clippingPlanes,b.state.camera)):b=null,v.pop(),v.length>0?w=v[v.length-1]:w=null,C!==null&&C.renderEnd()};function rn(F,ae,Re,Ce){if(F.visible===!1)return;if(F.layers.test(ae.layers)){if(F.isGroup)Re=F.renderOrder;else if(F.isLOD)F.autoUpdate===!0&&F.update(ae);else if(F.isLight)b.pushLight(F),F.castShadow&&b.pushShadow(F);else if(F.isSprite){let lt=ae.isArrayCamera?ee:L;if(!F.frustumCulled||F.intersectsFrustum(lt)){Ce&&V.setFromMatrixPosition(F.matrixWorld).applyMatrix4(te);let je=_e.update(F),nt=F.material;nt.visible&&w.push(F,je,nt,Re,V.z,null,ae)}}else if(F.isMesh||F.isLine||F.isPoints){let lt=ae.isArrayCamera?ee:L;if(!F.frustumCulled||F.intersectsFrustum(lt)){let je=_e.update(F),nt=F.material;if(Ce&&(F.boundingSphere!==void 0?(F.boundingSphere===null&&F.computeBoundingSphere(),V.copy(F.boundingSphere.center)):(je.boundingSphere===null&&je.computeBoundingSphere(),V.copy(je.boundingSphere.center)),V.applyMatrix4(F.matrixWorld).applyMatrix4(te)),Array.isArray(nt)){let ht=je.groups;for(let Ct=0,Xt=ht.length;Ct<Xt;Ct++){let pt=ht[Ct],Pt=nt[pt.materialIndex];Pt&&Pt.visible&&w.push(F,je,Pt,Re,V.z,pt,ae)}}else nt.visible&&w.push(F,je,nt,Re,V.z,null,ae)}}}let et=F.children;for(let lt=0,je=et.length;lt<je;lt++)rn(et[lt],ae,Re,Ce)}function mi(F,ae,Re,Ce){let{opaque:Ie,transmissive:et,transparent:lt}=F;b.setupLightsView(Re),re===!0&&q.setGlobalState(T.clippingPlanes,Re),Ce&&U.viewport(xe.copy(Ce)),Ie.length>0&&Wn(Ie,ae,Re),et.length>0&&Wn(et,ae,Re),lt.length>0&&Wn(lt,ae,Re),U.buffers.depth.setTest(!0),U.buffers.depth.setMask(!0),U.buffers.color.setMask(!0),U.setPolygonOffset(!1)}function Pr(F,ae,Re,Ce){if((Re.isScene===!0?Re.overrideMaterial:null)!==null)return;if(b.state.transmissionRenderTarget[Ce.id]===void 0){let pt=Ue.has("EXT_color_buffer_half_float")||Ue.has("EXT_color_buffer_float");b.state.transmissionRenderTarget[Ce.id]=new qt(1,1,{generateMipmaps:!0,type:pt?o0:Un,minFilter:X0,samples:Math.max(4,ye.samples),stencilBuffer:s,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:Wt.workingColorSpace})}let et=b.state.transmissionRenderTarget[Ce.id],lt=Ce.viewport||xe;et.setSize(lt.z*T.transmissionResolutionScale,lt.w*T.transmissionResolutionScale);let je=T.getRenderTarget(),nt=T.getActiveCubeFace(),ht=T.getActiveMipmapLevel();T.setRenderTarget(et),T.getClearColor(Pe),ue=T.getClearAlpha(),ue<1&&T.setClearColor(16777215,.5),T.clear(),j&&K.render(Re);let Ct=T.toneMapping;T.toneMapping=Hn;let Xt=Ce.viewport;if(Ce.viewport!==void 0&&(Ce.viewport=void 0),b.setupLightsView(Ce),re===!0&&q.setGlobalState(T.clippingPlanes,Ce),Wn(F,Re,Ce),de.updateMultisampleRenderTarget(et),de.updateRenderTargetMipmap(et),Ue.has("WEBGL_multisampled_render_to_texture")===!1){let pt=!1;for(let Pt=0,x0=ae.length;Pt<x0;Pt++){let Gt=ae[Pt],{object:r0,geometry:F0,material:dt,group:$0}=Gt;if(dt.side===mt&&r0.layers.test(Ce.layers)){let e0=dt.side;dt.side=l0,dt.needsUpdate=!0,Ha(r0,Re,Ce,F0,dt,$0),dt.side=e0,dt.needsUpdate=!0,pt=!0}}pt===!0&&(de.updateMultisampleRenderTarget(et),de.updateRenderTargetMipmap(et))}T.setRenderTarget(je,nt,ht),T.setClearColor(Pe,ue),Xt!==void 0&&(Ce.viewport=Xt),T.toneMapping=Ct}function Wn(F,ae,Re){let Ce=ae.isScene===!0?ae.overrideMaterial:null;for(let Ie=0,et=F.length;Ie<et;Ie++){let lt=F[Ie],{object:je,geometry:nt,group:ht}=lt,Ct=lt.material;Ct.allowOverride===!0&&Ce!==null&&(Ct=Ce),je.layers.test(Re.layers)&&Ha(je,ae,Re,nt,Ct,ht)}}function Ha(F,ae,Re,Ce,Ie,et){C!==null&&Ie.isNodeMaterial&&C.setObject(F,Ie),F.onBeforeRender(T,ae,Re,Ce,Ie,et),F.modelViewMatrix.multiplyMatrices(Re.matrixWorldInverse,F.matrixWorld),F.normalMatrix.getNormalMatrix(F.modelViewMatrix),Ie.onBeforeRender(T,ae,Re,Ce,F,et),Ie.transparent===!0&&Ie.side===mt&&Ie.forceSinglePass===!1?(Ie.side=l0,Ie.needsUpdate=!0,T.renderBufferDirect(Re,ae,Ce,Ie,F,et),Ie.side=Mn,Ie.needsUpdate=!0,T.renderBufferDirect(Re,ae,Ce,Ie,F,et),Ie.side=mt):T.renderBufferDirect(Re,ae,Ce,Ie,F,et),F.onAfterRender(T,ae,Re,Ce,Ie,et)}function Ua(F){let ae=0;for(let Re of F)Re.texture!==null&&ae++;return ae}function Lr(F,ae,Re){ae.isScene!==!0&&(ae=G);let Ce=be.get(F),Ie=b.state.lights,et=b.state.shadowsArray,lt=Ie.state.version,je=we.getParameters(F,Ie.state,et,ae,Re,b.state.lightProbeGridArray),nt=we.getProgramCacheKey(je),ht=Ce.programs;Ce.environment=F.isMeshStandardMaterial||F.isMeshLambertMaterial||F.isMeshPhongMaterial?ae.environment:null,Ce.fog=ae.fog;let Ct=F.isMeshStandardMaterial||F.isMeshLambertMaterial&&!F.envMap||F.isMeshPhongMaterial&&!F.envMap;Ce.envMap=D.get(F.envMap||Ce.environment,Ct),Ce.envMapRotation=Ce.environment!==null&&F.envMap===null?ae.environmentRotation:F.envMapRotation,ht===void 0&&(F.addEventListener("dispose",bt),ht=new Map,Ce.programs=ht,Ce.programVariants=new Map);let Xt=ht.get(nt);if(Xt!==void 0){if(Ce.currentProgram===Xt&&Ce.lightsStateVersion===lt)return Ii(F,je),Xt}else je.uniforms=we.getUniforms(F),C!==null&&F.isNodeMaterial&&C.build(F,Re,je),F.onBeforeCompile(je,T),Xt=we.acquireProgram(je,nt),ht.set(nt,Xt),Ce.uniforms=je.uniforms;let pt=Ce.uniforms;return(!F.isShaderMaterial&&!F.isRawShaderMaterial||F.clipping===!0)&&(pt.clippingPlanes=q.uniform),Ii(F,je),Ce.needsLights=Ee(F),Ce.lightsStateVersion=lt,Ce.needsLights&&(pt.ambientLightColor.value=Ie.state.ambient,pt.lightProbe.value=Ie.state.probe,pt.sunLights.value=Ie.state.sun,pt.sunLightShadows.value=Ie.state.sunShadow,pt.directionalLights.value=Ie.state.directional,pt.directionalLightShadows.value=Ie.state.directionalShadow,pt.spotLights.value=Ie.state.spot,pt.spotLightShadows.value=Ie.state.spotShadow,pt.rectAreaLights.value=Ie.state.rectArea,pt.ltc_1.value=Ie.state.rectAreaLTC1,pt.ltc_2.value=Ie.state.rectAreaLTC2,pt.pointLights.value=Ie.state.point,pt.pointLightShadows.value=Ie.state.pointShadow,pt.hemisphereLights.value=Ie.state.hemi,pt.sunShadowMatrix.value=Ie.state.sunShadowMatrix,pt.sunShadowCascade.value=Ie.state.sunShadowCascade,pt.directionalShadowMatrix.value=Ie.state.directionalShadowMatrix,pt.spotLightMatrix.value=Ie.state.spotLightMatrix,pt.spotLightMap.value=Ie.state.spotLightMap,pt.pointShadowMatrix.value=Ie.state.pointShadowMatrix),Ce.numLightProbeGrids=Ua(b.state.lightProbeGridArray),Ce.currentProgram=Xt,Ce.uniformsList=null,Xt}function ml(F,ae,Re,Ce,Ie){let et=be.get(F),lt=et.currentProgram.id+","+Ce+","+Ie,je=et.programVariants.get(lt);return je===void 0?(je=Lr(F,ae,Re),et.programVariants.set(lt,je)):(et.currentProgram=je,et.uniformsList=null,et.outputColorSpace=Ce,et.toneMapping=Ie),je}function uo(F){if(F.uniformsList===null){let ae=F.currentProgram.getUniforms();F.uniformsList=Bs.seqWithValue(ae.seq,F.uniforms)}return F.uniformsList}function Ii(F,ae){let Re=be.get(F);Re.outputColorSpace=ae.outputColorSpace,Re.batching=ae.batching,Re.batchingColor=ae.batchingColor,Re.instancing=ae.instancing,Re.instancingColor=ae.instancingColor,Re.instancingMorph=ae.instancingMorph,Re.skinning=ae.skinning,Re.morphTargets=ae.morphTargets,Re.morphNormals=ae.morphNormals,Re.morphColors=ae.morphColors,Re.morphTargetsCount=ae.morphTargetsCount,Re.numClippingPlanes=ae.numClippingPlanes,Re.numIntersection=ae.numClipIntersection,Re.vertexAlphas=ae.vertexAlphas,Re.vertexTangents=ae.vertexTangents,Re.toneMapping=ae.toneMapping}function vl(F,ae,Re,Ce,Ie){ae.isScene!==!0&&(ae=G),de.resetTextureUnits();let et=ae.fog,lt=Ce.isMeshStandardMaterial||Ce.isMeshLambertMaterial||Ce.isMeshPhongMaterial?ae.environment:null,je=X===null?T.outputColorSpace:X.isXRRenderTarget===!0?X.texture.colorSpace:Wt.workingColorSpace,nt=Ce.isMeshStandardMaterial||Ce.isMeshLambertMaterial&&!Ce.envMap||Ce.isMeshPhongMaterial&&!Ce.envMap,ht=D.get(Ce.envMap||lt,nt),Ct=Ce.vertexColors===!0&&!!Re.attributes.color&&Re.attributes.color.itemSize===4,Xt=!!Re.attributes.tangent&&(!!Ce.normalMap||Ce.anisotropy>0),pt=!!Re.morphAttributes.position,Pt=!!Re.morphAttributes.normal,x0=!!Re.morphAttributes.color,Gt=Hn;Ce.toneMapped&&(X===null||X.isXRRenderTarget===!0)&&(Gt=T.toneMapping);let r0=Re.morphAttributes.position||Re.morphAttributes.normal||Re.morphAttributes.color,F0=r0!==void 0?r0.length:0,dt=be.get(Ce),$0=b.state.lights;if(re===!0&&(N===!0||F!==pe)){let it=F===pe&&Ce.id===ne;q.setState(Ce,F,it)}let e0=!1,yn=!1;Ce.version===dt.__version?dt.needsLights&&dt.lightsStateVersion!==$0.state.version||Ie.isBatchedMesh&&dt.batching===!1||!Ie.isBatchedMesh&&dt.batching===!0||Ie.isBatchedMesh&&dt.batchingColor===!0&&Ie._colorsTexture===null||Ie.isBatchedMesh&&dt.batchingColor===!1&&Ie._colorsTexture!==null||Ie.isInstancedMesh&&dt.instancing===!1||!Ie.isInstancedMesh&&dt.instancing===!0||Ie.isSkinnedMesh&&dt.skinning===!1||!Ie.isSkinnedMesh&&dt.skinning===!0||Ie.isInstancedMesh&&dt.instancingColor===!0&&Ie.instanceColor===null||Ie.isInstancedMesh&&dt.instancingColor===!1&&Ie.instanceColor!==null||Ie.isInstancedMesh&&dt.instancingMorph===!0&&Ie.morphTexture===null||Ie.isInstancedMesh&&dt.instancingMorph===!1&&Ie.morphTexture!==null||dt.envMap!==ht||Ce.fog===!0&&dt.fog!==et||dt.numClippingPlanes!==void 0&&(dt.numClippingPlanes!==q.numPlanes||dt.numIntersection!==q.numIntersection)||dt.vertexAlphas!==Ct||dt.vertexTangents!==Xt||dt.morphTargets!==pt||dt.morphNormals!==Pt||dt.morphColors!==x0||dt.morphTargetsCount!==F0||dt.numLightProbeGrids!==Ua(b.state.lightProbeGridArray)?e0=!0:(dt.outputColorSpace!==je||dt.toneMapping!==Gt)&&(yn=!0):(e0=!0,dt.__version=Ce.version);let z0=dt.currentProgram;(e0===!0||yn===!0)&&(z0=yn===!0?ml(Ce,ae,Ie,je,Gt):Lr(Ce,ae,Ie),C&&Ce.isNodeMaterial&&C.onUpdateProgram(Ce,z0,dt));let er=!1,Rn=!1,ti=!1,$t=z0.getUniforms(),v0=dt.uniforms;if(U.useProgram(z0.program)&&(er=!0,Rn=!0,ti=!0),Ce.id!==ne&&(ne=Ce.id,Rn=!0),er||pe!==F){U.buffers.depth.getReversed()&&F.reversedDepth!==!0&&(F._reversedDepth=!0,F.updateProjectionMatrix()),$t.setValue(Y,"projectionMatrix",F.projectionMatrix),$t.setValue(Y,"viewMatrix",F.matrixWorldInverse);let _t=$t.map.cameraPosition;_t!==void 0&&_t.setValue(Y,he.setFromMatrixPosition(F.matrixWorld)),ye.logarithmicDepthBuffer&&$t.setValue(Y,"logDepthBufFC",2/(Math.log(F.far+1)/Math.LN2)),(Ce.isMeshPhongMaterial||Ce.isMeshToonMaterial||Ce.isMeshLambertMaterial||Ce.isMeshBasicMaterial||Ce.isMeshStandardMaterial||Ce.isShaderMaterial)&&$t.setValue(Y,"isOrthographic",F.isOrthographicCamera===!0),pe!==F&&(pe=F,Rn=!0,ti=!0)}if(dt.needsLights&&($0.state.sunShadowMap.length>0&&$t.setValue(Y,"sunShadowMap",$0.state.sunShadowMap,de),$0.state.directionalShadowMap.length>0&&$t.setValue(Y,"directionalShadowMap",$0.state.directionalShadowMap,de),$0.state.spotShadowMap.length>0&&$t.setValue(Y,"spotShadowMap",$0.state.spotShadowMap,de),$0.state.pointShadowMap.length>0&&$t.setValue(Y,"pointShadowMap",$0.state.pointShadowMap,de)),Ie.isSkinnedMesh){$t.setOptional(Y,Ie,"bindMatrix"),$t.setOptional(Y,Ie,"bindMatrixInverse");let it=Ie.skeleton;it&&(it.boneTexture===null&&it.computeBoneTexture(),$t.setValue(Y,"boneTexture",it.boneTexture,de))}Ie.isBatchedMesh&&($t.setOptional(Y,Ie,"batchingTexture"),$t.setValue(Y,"batchingTexture",Ie._matricesTexture,de),$t.setOptional(Y,Ie,"batchingIdTexture"),$t.setValue(Y,"batchingIdTexture",Ie._indirectTexture,de),$t.setOptional(Y,Ie,"batchingColorTexture"),Ie._colorsTexture!==null&&$t.setValue(Y,"batchingColorTexture",Ie._colorsTexture,de));let C0=Re.morphAttributes;if((C0.position!==void 0||C0.normal!==void 0||C0.color!==void 0)&&Te.update(Ie,Re,z0),(Rn||dt.receiveShadow!==Ie.receiveShadow)&&(dt.receiveShadow=Ie.receiveShadow,$t.setValue(Y,"receiveShadow",Ie.receiveShadow)),(Ce.isMeshStandardMaterial||Ce.isMeshLambertMaterial||Ce.isMeshPhongMaterial)&&Ce.envMap===null&&ae.environment!==null&&(v0.envMapIntensity.value=ae.environmentIntensity),v0.dfgLUT!==void 0&&(v0.dfgLUT.value=M8()),Rn){if($t.setValue(Y,"toneMappingExposure",T.toneMappingExposure),dt.needsLights&&Ic(v0,ti),et&&Ce.fog===!0&&ke.refreshFogUniforms(v0,et),ke.refreshMaterialUniforms(v0,Ce,O,W,b.state.transmissionRenderTarget[F.id]),dt.needsLights&&dt.numLightProbeGrids>0){let it=y,_t=0;for(let Ot of b.state.lightProbeGridArray)Ot.texture!==null&&(it.textures[_t]=Ot.texture,it.min[_t]=Ot.boundingBox.min,it.max[_t]=Ot.boundingBox.max,it.resolution[_t]=Ot.resolution,_t++);for(let Ot in it)it[Ot].length=_t;v0.probesSH.value=it.textures,v0.probesMin.value=it.min,v0.probesMax.value=it.max,v0.probesResolution.value=it.resolution}Bs.upload(Y,uo(dt),v0,de)}if(Ce.isShaderMaterial&&Ce.uniformsNeedUpdate===!0&&(Bs.upload(Y,uo(dt),v0,de),Ce.uniformsNeedUpdate=!1),Ce.isSpriteMaterial&&$t.setValue(Y,"center",Ie.center),$t.setValue(Y,"modelViewMatrix",Ie.modelViewMatrix),$t.setValue(Y,"normalMatrix",Ie.normalMatrix),$t.setValue(Y,"modelMatrix",Ie.matrixWorld),Ce.uniformsGroups!==void 0){let it=Ce.uniformsGroups;for(let _t=0,Ot=it.length;_t<Ot;_t++){let y0=it[_t];Be.update(y0,z0),Be.bind(y0,z0)}}return z0}function Ic(F,ae){F.ambientLightColor.needsUpdate=ae,F.lightProbe.needsUpdate=ae,F.sunLights.needsUpdate=ae,F.sunLightShadows.needsUpdate=ae,F.directionalLights.needsUpdate=ae,F.directionalLightShadows.needsUpdate=ae,F.pointLights.needsUpdate=ae,F.pointLightShadows.needsUpdate=ae,F.spotLights.needsUpdate=ae,F.spotLightShadows.needsUpdate=ae,F.rectAreaLights.needsUpdate=ae,F.hemisphereLights.needsUpdate=ae}function Ee(F){return F.isMeshLambertMaterial||F.isMeshToonMaterial||F.isMeshPhongMaterial||F.isMeshStandardMaterial||F.isShadowMaterial||F.isShaderMaterial&&F.lights===!0}this.getActiveCubeFace=function(){return ie},this.getActiveMipmapLevel=function(){return k},this.getRenderTarget=function(){return X},this.setRenderTargetTextures=function(F,ae,Re){let Ce=be.get(F);Ce.__autoAllocateDepthBuffer=F.resolveDepthBuffer===!1,Ce.__autoAllocateDepthBuffer===!1&&(Ce.__useRenderToTexture=!1),be.get(F.texture).__webglTexture=ae,be.get(F.depthTexture).__webglTexture=Ce.__autoAllocateDepthBuffer?void 0:Re,Ce.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(F,ae){let Re=be.get(F);Re.__webglFramebuffer=ae,Re.__useDefaultFramebuffer=ae===void 0},this.setRenderTarget=function(F,ae=0,Re=0){X=F,ie=ae,k=Re;let Ce=null,Ie=!1,et=!1;if(F){let je=be.get(F);if(je.__useDefaultFramebuffer!==void 0){U.bindFramebuffer(Y.FRAMEBUFFER,je.__webglFramebuffer),xe.copy(F.viewport),Fe.copy(F.scissor),ze=F.scissorTest,U.viewport(xe),U.scissor(Fe),U.setScissorTest(ze),ne=-1;return}else if(je.__webglFramebuffer===void 0)de.setupRenderTarget(F);else if(je.__hasExternalTextures)de.rebindTextures(F,be.get(F.texture).__webglTexture,be.get(F.depthTexture).__webglTexture);else if(F.depthBuffer){let Ct=F.depthTexture;if(je.__boundDepthTexture!==Ct){if(Ct!==null&&be.has(Ct)&&(F.width!==Ct.image.width||F.height!==Ct.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");de.setupDepthRenderbuffer(F)}}let nt=F.texture;(nt.isData3DTexture||nt.isDataArrayTexture||nt.isCompressedArrayTexture)&&(et=!0);let ht=be.get(F).__webglFramebuffer;F.isWebGLCubeRenderTarget?(Array.isArray(ht[ae])?Ce=ht[ae][Re]:Ce=ht[ae],Ie=!0):F.samples>0&&de.useMultisampledRTT(F)===!1?Ce=be.get(F).__webglMultisampledFramebuffer:Array.isArray(ht)?Ce=ht[Re]:Ce=ht,xe.copy(F.viewport),Fe.copy(F.scissor),ze=F.scissorTest}else xe.copy(oe).multiplyScalar(O).floor(),Fe.copy(J).multiplyScalar(O).floor(),ze=ce;if(Re!==0&&(Ce=se),U.bindFramebuffer(Y.FRAMEBUFFER,Ce)&&U.drawBuffers(F,Ce),U.viewport(xe),U.scissor(Fe),U.setScissorTest(ze),Ie){let je=be.get(F.texture);Y.framebufferTexture2D(Y.FRAMEBUFFER,Y.COLOR_ATTACHMENT0,Y.TEXTURE_CUBE_MAP_POSITIVE_X+ae,je.__webglTexture,Re)}else if(et){let je=ae;for(let nt=0;nt<F.textures.length;nt++){let ht=be.get(F.textures[nt]);Y.framebufferTextureLayer(Y.FRAMEBUFFER,Y.COLOR_ATTACHMENT0+nt,ht.__webglTexture,Re,je)}}else if(F!==null&&Re!==0){let je=be.get(F.texture);Y.framebufferTexture2D(Y.FRAMEBUFFER,Y.COLOR_ATTACHMENT0,Y.TEXTURE_2D,je.__webglTexture,Re)}ne=-1};function Ze(F){let ae=be.get(F);return(ae.__readFormat!==F.format||ae.__readType!==F.type)&&(ae.__readFormat=F.format,ae.__readType=F.type,ae.__formatReadable=ye.textureFormatReadable(F.format),ae.__typeReadable=ye.textureTypeReadable(F.type)),ae}this.readRenderTargetPixels=function(F,ae,Re,Ce,Ie,et,lt,je=0){if(!(F&&F.isWebGLRenderTarget)){At("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let nt=be.get(F).__webglFramebuffer;if(F.isWebGLCubeRenderTarget&&lt!==void 0&&(nt=nt[lt],Array.isArray(nt)&&(nt=nt[0])),nt){U.bindFramebuffer(Y.FRAMEBUFFER,nt);try{let ht=F.textures[je],Ct=ht.format,Xt=ht.type;F.textures.length>1&&Y.readBuffer(Y.COLOR_ATTACHMENT0+je);let pt=Ze(ht);if(pt.__formatReadable===!1){At("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(pt.__typeReadable===!1){At("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}ae>=0&&ae<=F.width-Ce&&Re>=0&&Re<=F.height-Ie&&Y.readPixels(ae,Re,Ce,Ie,Qe.convert(Ct),Qe.convert(Xt),et)}finally{let ht=X!==null?be.get(X).__webglFramebuffer:null;U.bindFramebuffer(Y.FRAMEBUFFER,ht)}}},this.readRenderTargetPixelsAsync=async function(F,ae,Re,Ce,Ie,et,lt,je=0){if(!(F&&F.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let nt=be.get(F).__webglFramebuffer;if(F.isWebGLCubeRenderTarget&&lt!==void 0&&(nt=nt[lt],Array.isArray(nt)&&(nt=nt[0])),nt)if(ae>=0&&ae<=F.width-Ce&&Re>=0&&Re<=F.height-Ie){U.bindFramebuffer(Y.FRAMEBUFFER,nt);let ht=F.textures[je],Ct=ht.format,Xt=ht.type;F.textures.length>1&&Y.readBuffer(Y.COLOR_ATTACHMENT0+je);let pt=Ze(ht);if(pt.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(pt.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let Pt=Y.createBuffer();Y.bindBuffer(Y.PIXEL_PACK_BUFFER,Pt),Y.bufferData(Y.PIXEL_PACK_BUFFER,et.byteLength,Y.STREAM_READ),Y.readPixels(ae,Re,Ce,Ie,Qe.convert(Ct),Qe.convert(Xt),0),Y.bindBuffer(Y.PIXEL_PACK_BUFFER,null);let x0=X!==null?be.get(X).__webglFramebuffer:null;U.bindFramebuffer(Y.FRAMEBUFFER,x0);let Gt=Y.fenceSync(Y.SYNC_GPU_COMMANDS_COMPLETE,0);return Y.flush(),await J3(Y,Gt,4),Y.bindBuffer(Y.PIXEL_PACK_BUFFER,Pt),Y.getBufferSubData(Y.PIXEL_PACK_BUFFER,0,et),Y.bindBuffer(Y.PIXEL_PACK_BUFFER,null),Y.deleteBuffer(Pt),Y.deleteSync(Gt),et}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(F,ae=null,Re=0){let Ce=Math.pow(2,-Re),Ie=Math.floor(F.image.width*Ce),et=Math.floor(F.image.height*Ce),lt=ae!==null?ae.x:0,je=ae!==null?ae.y:0;de.setTexture2D(F,0),Y.copyTexSubImage2D(Y.TEXTURE_2D,Re,0,0,lt,je,Ie,et),U.unbindTexture()},this.copyTextureToTexture=function(F,ae,Re=null,Ce=null,Ie=0,et=0){let lt,je,nt,ht,Ct,Xt,pt,Pt,x0,Gt=F.isCompressedTexture?F.mipmaps[et]:F.image;if(Re!==null)lt=Re.max.x-Re.min.x,je=Re.max.y-Re.min.y,nt=Re.isBox3?Re.max.z-Re.min.z:1,ht=Re.min.x,Ct=Re.min.y,Xt=Re.isBox3?Re.min.z:0;else{let $t=Math.pow(2,-Ie);lt=Math.floor(Gt.width*$t),je=Math.floor(Gt.height*$t),F.isDataArrayTexture?nt=Gt.depth:F.isData3DTexture?nt=Math.floor(Gt.depth*$t):nt=1,ht=0,Ct=0,Xt=0}Ce!==null?(pt=Ce.x,Pt=Ce.y,x0=Ce.z):(pt=0,Pt=0,x0=0);let r0=Qe.convert(ae.format),F0=Qe.convert(ae.type),dt;ae.isData3DTexture?(de.setTexture3D(ae,0),dt=Y.TEXTURE_3D):ae.isDataArrayTexture||ae.isCompressedArrayTexture?(de.setTexture2DArray(ae,0),dt=Y.TEXTURE_2D_ARRAY):(de.setTexture2D(ae,0),dt=Y.TEXTURE_2D),U.activeTexture(Y.TEXTURE0),U.pixelStorei(Y.UNPACK_FLIP_Y_WEBGL,ae.flipY),U.pixelStorei(Y.UNPACK_PREMULTIPLY_ALPHA_WEBGL,ae.premultiplyAlpha),U.pixelStorei(Y.UNPACK_ALIGNMENT,ae.unpackAlignment);let $0=U.getParameter(Y.UNPACK_ROW_LENGTH),e0=U.getParameter(Y.UNPACK_IMAGE_HEIGHT),yn=U.getParameter(Y.UNPACK_SKIP_PIXELS),z0=U.getParameter(Y.UNPACK_SKIP_ROWS),er=U.getParameter(Y.UNPACK_SKIP_IMAGES);U.pixelStorei(Y.UNPACK_ROW_LENGTH,Gt.width),U.pixelStorei(Y.UNPACK_IMAGE_HEIGHT,Gt.height),U.pixelStorei(Y.UNPACK_SKIP_PIXELS,ht),U.pixelStorei(Y.UNPACK_SKIP_ROWS,Ct),U.pixelStorei(Y.UNPACK_SKIP_IMAGES,Xt);let Rn=F.isDataArrayTexture||F.isData3DTexture,ti=ae.isDataArrayTexture||ae.isData3DTexture;if(F.isDepthTexture){let $t=be.get(F),v0=be.get(ae),C0=be.get($t.__renderTarget),it=be.get(v0.__renderTarget);U.bindFramebuffer(Y.READ_FRAMEBUFFER,C0.__webglFramebuffer),U.bindFramebuffer(Y.DRAW_FRAMEBUFFER,it.__webglFramebuffer);for(let _t=0;_t<nt;_t++)Rn&&(Y.framebufferTextureLayer(Y.READ_FRAMEBUFFER,Y.COLOR_ATTACHMENT0,be.get(F).__webglTexture,Ie,Xt+_t),Y.framebufferTextureLayer(Y.DRAW_FRAMEBUFFER,Y.COLOR_ATTACHMENT0,be.get(ae).__webglTexture,et,x0+_t)),Y.blitFramebuffer(ht,Ct,ht+lt,Ct+je,pt,Pt,pt+lt,Pt+je,Y.DEPTH_BUFFER_BIT,Y.NEAREST);U.bindFramebuffer(Y.READ_FRAMEBUFFER,null),U.bindFramebuffer(Y.DRAW_FRAMEBUFFER,null)}else if(Ie!==0||F.isRenderTargetTexture||be.has(F)){let $t=be.get(F),v0=be.get(ae);U.bindFramebuffer(Y.READ_FRAMEBUFFER,I),U.bindFramebuffer(Y.DRAW_FRAMEBUFFER,H);for(let C0=0;C0<nt;C0++)Rn?Y.framebufferTextureLayer(Y.READ_FRAMEBUFFER,Y.COLOR_ATTACHMENT0,$t.__webglTexture,Ie,Xt+C0):Y.framebufferTexture2D(Y.READ_FRAMEBUFFER,Y.COLOR_ATTACHMENT0,Y.TEXTURE_2D,$t.__webglTexture,Ie),ti?Y.framebufferTextureLayer(Y.DRAW_FRAMEBUFFER,Y.COLOR_ATTACHMENT0,v0.__webglTexture,et,x0+C0):Y.framebufferTexture2D(Y.DRAW_FRAMEBUFFER,Y.COLOR_ATTACHMENT0,Y.TEXTURE_2D,v0.__webglTexture,et),Ie!==0?Y.blitFramebuffer(ht,Ct,ht+lt,Ct+je,pt,Pt,pt+lt,Pt+je,Y.COLOR_BUFFER_BIT,Y.NEAREST):ti?Y.copyTexSubImage3D(dt,et,pt,Pt,x0+C0,ht,Ct,lt,je):Y.copyTexSubImage2D(dt,et,pt,Pt,ht,Ct,lt,je);U.bindFramebuffer(Y.READ_FRAMEBUFFER,null),U.bindFramebuffer(Y.DRAW_FRAMEBUFFER,null)}else ti?F.isDataTexture||F.isData3DTexture?Y.texSubImage3D(dt,et,pt,Pt,x0,lt,je,nt,r0,F0,Gt.data):ae.isCompressedArrayTexture?Y.compressedTexSubImage3D(dt,et,pt,Pt,x0,lt,je,nt,r0,Gt.data):Y.texSubImage3D(dt,et,pt,Pt,x0,lt,je,nt,r0,F0,Gt):F.isDataTexture?Y.texSubImage2D(Y.TEXTURE_2D,et,pt,Pt,lt,je,r0,F0,Gt.data):F.isCompressedTexture?Y.compressedTexSubImage2D(Y.TEXTURE_2D,et,pt,Pt,Gt.width,Gt.height,r0,Gt.data):Y.texSubImage2D(Y.TEXTURE_2D,et,pt,Pt,lt,je,r0,F0,Gt);U.pixelStorei(Y.UNPACK_ROW_LENGTH,$0),U.pixelStorei(Y.UNPACK_IMAGE_HEIGHT,e0),U.pixelStorei(Y.UNPACK_SKIP_PIXELS,yn),U.pixelStorei(Y.UNPACK_SKIP_ROWS,z0),U.pixelStorei(Y.UNPACK_SKIP_IMAGES,er),et===0&&ae.generateMipmaps===!0&&ae.mipmapsAutoUpdate===!0&&Y.generateMipmap(dt),U.unbindTexture()},this.initRenderTarget=function(F){be.get(F).__webglFramebuffer===void 0&&de.setupRenderTarget(F)},this.initTexture=function(F){F.isCubeTexture?de.setTextureCube(F,0):F.isData3DTexture?de.setTexture3D(F,0):F.isDataArrayTexture||F.isCompressedArrayTexture?de.setTexture2DArray(F,0):de.setTexture2D(F,0),U.unbindTexture()},this.resetState=function(){ie=0,k=0,X=null,U.reset(),Se.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return qn}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e;let t=this.getContext();t.drawingBufferColorSpace=Wt._getDrawingBufferColorSpace(e),t.unpackColorSpace=Wt._getUnpackColorSpace()}};var Os={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`};var kn=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}},b8=new Nn(-1,1,1,-1,0,1),B2=class extends ct{constructor(){super(),this.setAttribute("position",new st([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new st([0,2,0,0,2,0],2))}},w8=new B2,dr=class{constructor(e){this._mesh=new Ae(w8,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,b8)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}};var On=class extends kn{constructor(e,t="tDiffuse"){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof Ye?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=ci.clone(e.uniforms),this.material=new Ye({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new dr(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}};var pa=class extends kn{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){let r=e.getContext(),s=e.state;s.buffers.color.setMask(!1),s.buffers.depth.setMask(!1),s.buffers.color.setLocked(!0),s.buffers.depth.setLocked(!0);let o,l;this.inverse?(o=0,l=1):(o=1,l=0),s.buffers.stencil.setTest(!0),s.buffers.stencil.setOp(r.REPLACE,r.REPLACE,r.REPLACE),s.buffers.stencil.setFunc(r.ALWAYS,o,4294967295),s.buffers.stencil.setClear(l),s.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),s.buffers.color.setLocked(!1),s.buffers.depth.setLocked(!1),s.buffers.color.setMask(!0),s.buffers.depth.setMask(!0),s.buffers.stencil.setLocked(!1),s.buffers.stencil.setFunc(r.EQUAL,1,4294967295),s.buffers.stencil.setOp(r.KEEP,r.KEEP,r.KEEP),s.buffers.stencil.setLocked(!0)}},H5=class extends kn{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}};var fr=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let i=e.getSize(new De);this._width=i.width,this._height=i.height,t=new qt(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:o0}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new On(Os),this.copyPass.material.blending=Wi,this.timer=new $o}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());let t=this.renderer.getRenderTarget(),i=!1;for(let r=0,s=this.passes.length;r<s;r++){let o=this.passes[r];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(r),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){let l=this.renderer.getContext(),a=this.renderer.state.buffers.stencil;a.setFunc(l.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),a.setFunc(l.EQUAL,1,4294967295)}this.swapBuffers()}pa!==void 0&&(o instanceof pa?i=!0:o instanceof H5&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new De);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let i=this._width*this._pixelRatio,r=this._height*this._pixelRatio;this.renderTarget1.setSize(i,r),this.renderTarget2.setSize(i,r);for(let s=0;s<this.passes.length;s++)this.passes[s].setSize(i,r)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}};var pr=class extends kn{constructor(e,t,i=null,r=null,s=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=r,this.clearAlpha=s,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new Ve}render(e,t,i){let r=e.autoClear;e.autoClear=!1;let s,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor,e.getClearAlpha())),this.clearAlpha!==null&&(s=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(s),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=r}};var Ou={name:"LuminosityHighPassShader",uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new Ve(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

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

		}`};var wi=class n extends kn{constructor(e,t=1,i,r){super(),this.strength=t,this.radius=i,this.threshold=r,this.resolution=e!==void 0?new De(e.x,e.y):new De(256,256),this.clearColor=new Ve(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let s=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new qt(s,o,{type:o0,depthBuffer:!1}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let u=0;u<this.nMips;u++){let d=new qt(s,o,{type:o0,depthBuffer:!1});d.texture.name="UnrealBloomPass.h"+u,d.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(d);let h=new qt(s,o,{type:o0,depthBuffer:!1});h.texture.name="UnrealBloomPass.v"+u,h.texture.generateMipmaps=!1,this.renderTargetsVertical.push(h),s=Math.round(s/2),o=Math.round(o/2)}let l=Ou;this.highPassUniforms=ci.clone(l.uniforms),this.highPassUniforms.luminosityThreshold.value=r,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new Ye({uniforms:this.highPassUniforms,vertexShader:l.vertexShader,fragmentShader:l.fragmentShader}),this.separableBlurMaterials=[];let a=[6,10,14,18,22];s=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let u=0;u<this.nMips;u++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(a[u])),this.separableBlurMaterials[u].uniforms.invSize.value=new De(1/s,1/o),s=Math.round(s/2),o=Math.round(o/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new R(1,1,1),new R(1,1,1),new R(1,1,1),new R(1,1,1),new R(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=ci.clone(Os.uniforms),this.blendMaterial=new Ye({uniforms:this.copyUniforms,vertexShader:Os.vertexShader,fragmentShader:Os.fragmentShader,premultipliedAlpha:!0,blending:Lt,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new Ve,this._oldClearAlpha=1,this._basic=new w0,this._fsQuad=new dr(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),r=Math.round(t/2);this.renderTargetBright.setSize(i,r);for(let s=0;s<this.nMips;s++)this.renderTargetsHorizontal[s].setSize(i,r),this.renderTargetsVertical[s].setSize(i,r),this.separableBlurMaterials[s].uniforms.invSize.value=new De(1/i,1/r),i=Math.round(i/2),r=Math.round(r/2)}render(e,t,i,r,s){e.getClearColor(this._oldClearColor),this._oldClearAlpha=e.getClearAlpha();let o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),s&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=i.texture,e.setRenderTarget(null),e.clear(),this._fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this._fsQuad.render(e);let l=this.renderTargetBright;for(let a=0;a<this.nMips;a++)this._fsQuad.material=this.separableBlurMaterials[a],this.separableBlurMaterials[a].uniforms.colorTexture.value=l.texture,this.separableBlurMaterials[a].uniforms.direction.value=n.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[a]),e.clear(),this._fsQuad.render(e),this.separableBlurMaterials[a].uniforms.colorTexture.value=this.renderTargetsHorizontal[a].texture,this.separableBlurMaterials[a].uniforms.direction.value=n.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[a]),e.clear(),this._fsQuad.render(e),l=this.renderTargetsVertical[a];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this._fsQuad.render(e),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,s&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(i),this._fsQuad.render(e)),e.setClearColor(this._oldClearColor,this._oldClearAlpha),e.autoClear=o}_getSeparableBlurMaterial(e){let t=[],i=e/3;for(let o=0;o<e;o++)t.push(.39894*Math.exp(-.5*o*o/(i*i))/i);let r=[],s=[];for(let o=1;o<e;o+=2){let l=t[o],a=o+1<e?t[o+1]:0,c=l+a;r.push((o*l+(o+1)*a)/c),s.push(c)}return new Ye({defines:{KERNEL_PAIRS:r.length},uniforms:{colorTexture:{value:null},invSize:{value:new De(.5,.5)},direction:{value:new De(.5,.5)},centerWeight:{value:t[0]},gaussianOffsets:{value:r},gaussianWeights:{value:s}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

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

				}`})}_getCompositeMaterial(e){return new Ye({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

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

				}`})}};wi.BlurDirectionX=new De(1,0);wi.BlurDirectionY=new De(0,1);var ma={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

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

		}`};var mr=class extends kn{constructor(){super(),this.isOutputPass=!0,this.uniforms=ci.clone(ma.uniforms),this.material=new Ls({name:ma.name,uniforms:this.uniforms,vertexShader:ma.vertexShader,fragmentShader:ma.fragmentShader}),this._fsQuad=new dr(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},Wt.getTransfer(this._outputColorSpace)===t0&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===Jo?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===jo?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===ea?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===ta?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Xr?this.material.defines.AGX_TONE_MAPPING="":this._toneMapping===ai?this.material.defines.NEUTRAL_TONE_MAPPING="":this._toneMapping===na&&(this.material.defines.CUSTOM_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}};var St=`
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
float fbm3(vec3 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++){ s += a * snoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return s;
}
`,vr=`
vec3 thinFilm(float cosT, float thick){
  float d = thick * (1.15 - 0.55 * cosT);
  return 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.31, 0.62) + d * vec3(1.0, 1.08, 1.16)));
}
`;var xn={night:"#010208",abyss:"#04091A",sea:"#0B1738",indigo:"#192B59",silk:"#425C96",glow:"#8EAFE5",silver:"#D6E6FA",crystal:"#F0F6FF",pearl:"#F4E9DC",azNight:"#030712",azDeep:"#081B52",azCobalt:"#1246AC",azSapphire:"#2879DF",azIce:"#73B8FF",azGlow:"#C6E5FF",mNight:"#02040C",mShadow:"#101D38",mBlue:"#354B78",mIce:"#7899C9",mSilver:"#B9CFEA",mLight:"#EDF5FF",water:"#040B19",wReflect:"#D6E6FA",wHigh:"#86B5F5"},Vt={};for(let n in xn){let e="c"+n[0].toUpperCase()+n.slice(1);Vt[e]={value:new Ve(xn[n])}}var Jt=Object.keys(Vt).map(n=>`uniform vec3 ${n};`).join(`
`);function U5(n){for(let e in n){let t="c"+e[0].toUpperCase()+e.slice(1);Vt[t]&&Vt[t].value.set(n[e]),xn[e]!==void 0&&(xn[e]=n[e])}}var Rt=(n,e=0,t=1)=>Math.min(t,Math.max(e,n)),tt=(n,e,t)=>n+(e-n)*t,He=(n,e,t)=>{let i=Rt((t-n)/(e-n));return i*i*(3-2*i)},Ke=(n,e,t)=>{let i=Rt((t-n)/(e-n));return i*i*i*(i*(i*6-15)+10)};var gr=n=>1-Math.pow(1-n,3);var jt=(n,e,t,i,r)=>He(n,e,r)*(1-He(t,i,r));function xt(n=1){let e=n>>>0;return function(){e|=0,e=e+1831565813|0;let t=Math.imul(e^e>>>15,1|e);return t=t+Math.imul(t^t>>>7,61|t)^t,((t^t>>>14)>>>0)/4294967296}}var j0=class{constructor(e,{easeEnds:t=!0}={}){this.k=e,this.easeEnds=t}at(e,t=[0,0,0]){let i=this.k,r=i.length;if(e<=i[0][0])return t[0]=i[0][1],t[1]=i[0][2],t[2]=i[0][3],t;if(e>=i[r-1][0])return t[0]=i[r-1][1],t[1]=i[r-1][2],t[2]=i[r-1][3],t;let s=0;for(;s<r-2&&e>i[s+1][0];)s++;let o=i[s],l=i[s+1],a=l[0]-o[0],c=(e-o[0])/a,u=c*c,d=u*c,h=2*d-3*u+1,f=d-2*u+c,m=-2*d+3*u,E=d-u;for(let g=1;g<=3;g++){let p,x;s===0?p=this.easeEnds?0:l[g]-o[g]:p=(l[g]-i[s-1][g])/(l[0]-i[s-1][0])*a,s+2>=r?x=this.easeEnds?0:l[g]-o[g]:x=(i[s+2][g]-o[g])/(i[s+2][0]-o[0])*a,t[g-1]=h*o[g]+f*p+m*l[g]+E*x}return t}},zs=()=>typeof window<"u"&&("ontouchstart"in window||navigator.maxTouchPoints>0);function L0(n,e){try{if(e===void 0){let t=localStorage.getItem(n);return t?JSON.parse(t):null}return e===null?(localStorage.removeItem(n),null):(localStorage.setItem(n,JSON.stringify(e)),e)}catch{return null}}var Kr=new R(0,48,-300),ga=38,Ti=Kr.clone().normalize(),V5=new R(0,7.6,-30),z2=2.62,_8=new R(0,4.2,-40),S8=5,qi=new R(0,0,20.5),T8=new R(0,5.2,-12.6),G5=T8.clone().sub(V5).normalize(),V2=new R(1,0,0),G2=new R().crossVectors(G5,V2).normalize(),A8=new j0([[0,0,.42,30],[3,0,.62,24.2],[4.3,-.45,1.3,20.7],[5.2,-.15,1.55,18.1],[6.2,.15,1.45,14.9],[7.4,.1,1.38,10.9],[9,-.5,1.3,4],[11,-.2,2.25,-3],[12.6,0,3.9,-9.2],[14.2,0,5,-11.8],[16.2,0,5.4,-13.4],[17.5,0,3.6,-26.5],[18.85,0,2.3,-40.6],[20.3,0,1.8,-52]]),R8=new j0([[0,0,20,-300],[3,0,12,-250],[6,0,4,-60],[9,0,3.4,-40],[11,0,6.5,-24],[12.6,0,6.6,-28],[14.2,0,6.4,-30],[16.2,0,6.4,-30],[17.5,0,4.6,-40],[18.85,0,6.5,-120],[20.3,0,22,-300]]),zu=new j0([[3,0,-.08,20.5],[3.5,0,.3,20.3],[4.3,.25,.8,18.8],[5.2,.7,1,15.8],[6.2,.3,.55,12],[7.12,-.65,.17,8.3],[8.2,-.3,.5,3.6],[9.2,.7,1.1,-1],[10.2,.6,2.6,-7],[11.2,-.6,4.4,-13.5],[12.2,-.2,6.2,-20],[13,1.6,7,-25.5],[13.8,3.6,8.4,-28.5],[14.6,2.2,10.6,-30],[15.4,-1.4,10.4,-29],[16.3,-3.4,7.8,-28],[17.2,-1.6,5.2,-33],[18.05,0,4,-39],[18.85,.5,3.6,-50],[19.65,1.2,3.8,-58],[20.45,2.4,4.2,-62.5]],{easeEnds:!1}),k2=new R(3.6,4.6,-64),W2={on:!1};function C8(n,e){let t=(n-20.45)*.24;if(e[0]=k2.x+Math.cos(t)*2.6-1.2,e[1]=k2.y+Math.sin(t*2)*.45+Math.sin(n*.7)*.25-.4,e[2]=k2.z+Math.sin(t)*1.8+1.5,W2.on&&n>22){let i=(n-22)%7.5/7.5,r=Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,(i-.2)/.6))),2);e[1]-=(e[1]-.22)*r}return e}var Vu=[0,0,0],Gu=[0,0,0];function Si(n,e=[0,0,0]){if(n<=19.65)return zu.at(n,e);zu.at(Math.min(n,20.45),Vu),C8(n,Gu);let t=Ke(19.65,22,n);for(let i=0;i<3;i++)e[i]=tt(Vu[i],Gu[i],t);if(n>20.45){let i=(1-t)*(n-20.45);e[0]+=1.4*i,e[2]-=4*i}return e}var I0={fade:n=>Ke(0,2.6,n),moon:n=>(.35+.65*He(0,2.4,n))*(1-.32*jt(12.2,13.6,16.4,17.8,n)),follow:n=>jt(3.1,4,8.6,10.4,n)*(n<6?.62:.42),emerge:n=>He(3,3.9,n),silkReveal:n=>He(9.55,12,n),silkPhase:n=>n<12.02?0:n<16.2?Ke(12.02,14.44,n):n<18.3?1+Ke(16.2,17.8,n):2+Ke(18.3,21,n),emblemReveal:n=>He(12.2,14.44,n),orbits:n=>He(13,15.6,n)*(1-He(16.4,17.6,n)),sphere:n=>He(12.6,14.2,n)*(1-He(16.1,17.2,n)),gate:n=>Ke(16.2,17.8,n),ring:n=>He(12.3,14,n)*(1-He(19.2,20.8,n)),portal:n=>jt(16.7,17.6,18.3,18.95,n),flash:n=>jt(18.6,18.82,18.9,19.4,n),petalsDrift:n=>jt(9,9.4,11,11.4,n),brand:n=>jt(12,13,16.2,17,n)},B5=new R,O2=new R,k5=new R;function X2(n,e){let t=I0.gate(n);return e.center.lerpVectors(V5,_8,t),e.center.y+=(1-t)*.25*Math.sin(n*.6),e.radius=tt(z2,S8,t),B5.copy(G5).lerp(new R(0,0,1),t).normalize(),k5.set(1,0,0),O2.crossVectors(B5,k5).normalize(),k5.crossVectors(O2,B5).normalize(),e.ex.copy(k5),e.ey.copy(O2),e.ez.copy(B5),e.gate=t,e}var O5=[0,0,0],z5=[0,0,0],ui=[0,0,0],_i=new R,Wu=new R,P8=new R(.84,.24,.49).normalize(),va=new R,Xu=new R,L8=n=>jt(2.35,3.15,4.05,5.2,n);function qu(n,e,t,i=0){A8.at(n,O5),R8.at(n,z5),e.position.set(O5[0],O5[1],O5[2]),_i.set(z5[0],z5[1],z5[2]);let r=L8(n);if(r>0){let a=r*r*(3-2*r);Si(n,ui);let c=tt(.34,.78,Ke(3.25,4.6,n));va.set(ui[0],ui[1]+.07,ui[2]).addScaledVector(P8,c),va.y=Math.max(.085,va.y),Xu.set(ui[0],ui[1]+.07+.05*Ke(3.3,4.4,n),ui[2]-.02);let u=_i.clone().sub(e.position).normalize(),d=Xu.clone().sub(va).normalize();e.position.lerp(va,a),u.lerp(d,a).normalize(),_i.copy(e.position).addScaledVector(u,50)}let s=I0.follow(n);if(s>0){Si(n,ui),Wu.set(ui[0],ui[1]+.15,ui[2]);let a=_i.clone().sub(e.position).normalize(),c=Wu.clone().sub(e.position).normalize();a.lerp(c,s).normalize(),_i.copy(e.position).addScaledVector(a,50)}let o=I0.brand(n)*(1-I0.gate(n));if(o>0){let a=t<.85?1:t<1.2?.75:.55,c=e.fov*.21*a*o,u=_i.clone().sub(e.position),d=u.length();u.normalize();let h=new R().crossVectors(u,new R(0,1,0)).normalize();u.applyAxisAngle(h,-p0.degToRad(c)),_i.copy(e.position).addScaledVector(u,d)}let l=Ke(19,21.5,n);if(l>0&&t<.9){let a=_i.clone().sub(e.position),c=a.length();a.normalize();let u=new R().crossVectors(a,new R(0,1,0)).normalize();a.applyAxisAngle(u,-p0.degToRad(e.fov*.18*l)),_i.copy(e.position).addScaledVector(a,c)}e.lookAt(_i),i>0&&t>=1.1?e.rotateY((t>1.45?.36:.3)*i):i>0&&(e.rotateY(.31*i),e.rotateX(-.085*i))}function Vs(n){let t=2*Math.atan(Math.tan(p0.degToRad(21))*1.5),i=2*Math.atan(Math.tan(t/2)/n);return Rt(p0.radToDeg(i),42,74)}var I8=`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`,F8=`
${Jt}
${St}
varying vec2 vUv;
void main(){
  float lon = (vUv.x - 0.5) * 6.2831853;
  float lat = (vUv.y - 0.5) * 3.1415926;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  float h = d.y;
  vec3 col = mix(cSea * 0.62, cNight, smoothstep(-0.02, 0.5, h));
  col = mix(col, cAbyss * 0.55, smoothstep(0.55, 1.0, h));
  col += cIndigo * 0.42 * exp(-max(h, 0.0) * 13.0);
  col += cSilk * 0.08 * exp(-max(h, 0.0) * 40.0);

  // galactic band of silver-blue nebula
  vec3 bn = normalize(vec3(0.46, 0.58, -0.67));
  float bd = dot(d, bn);
  float band = exp(-bd * bd * 6.5);
  float n1 = fbm3(d * 2.3 + 4.0);
  float n2 = fbm3(d * 5.6 + n1 * 0.9);
  float n3 = fbm3(d * 13.0 - 2.0);
  float neb = band * smoothstep(-0.18, 0.8, n1 + 0.4 * n2);
  vec3 ncol = mix(cIndigo, cSilk, smoothstep(-0.25, 0.55, n2));
  ncol = mix(ncol, cGlow, smoothstep(0.4, 0.95, n2 + 0.35 * n3) * 0.55);
  col += ncol * neb * 0.34;
  col *= 1.0 - band * smoothstep(0.05, 0.6, n3 * 0.6 + n2 * 0.45) * 0.5;

  // faint high veils
  float veil = smoothstep(0.2, 0.9, fbm3(d * 3.0 + vec3(9.0, 2.0, 5.0)));
  col += cSea * veil * 0.16 * smoothstep(0.05, 0.6, h);
  col *= mix(0.25, 1.0, smoothstep(-0.12, 0.0, h));
  gl_FragColor = vec4(col, 1.0);
}
`,D8=`
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`,N8=`
${Jt}
uniform sampler2D tSky;
uniform vec3 uMoonDir;
uniform float uMoon, uFade, uRot;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float c = cos(uRot), s = sin(uRot);
  vec3 r = vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
  vec2 uv = vec2(atan(r.z, r.x + 1e-6) / 6.2831853 + 0.5, asin(clamp(r.y, -1.0, 1.0)) / 3.1415926 + 0.5);
  vec3 col = texture2D(tSky, uv).rgb;
  float md = max(dot(d, uMoonDir), 0.0);
  col += cGlow * (pow(md, 300.0) * 0.55 + pow(md, 50.0) * 0.16) * uMoon;
  col += cSilk * pow(md, 7.0) * 0.12 * uMoon;
  gl_FragColor = vec4(col * uFade, 1.0);
}
`,H8=`
attribute float aSize;
attribute float aPhase;
attribute float aTint;
uniform float uTime, uPR, uFade;
varying float vA;
varying float vTint;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec4 p = projectionMatrix * mv;
  gl_Position = p.xyww;
  float tw = 0.62 + 0.38 * sin(uTime * (0.5 + aPhase * 1.9) + aPhase * 37.0);
  vA = tw * uFade;
  vTint = aTint;
  gl_PointSize = aSize * uPR;
}
`,U8=`
${Jt}
varying float vA;
varying float vTint;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = exp(-r * 5.0) * 0.55 + exp(-r * 22.0) * 1.2;
  vec3 col = mix(cGlow, cCrystal, vTint);
  gl_FragColor = vec4(col * a * vA, 1.0);
}
`;function Zu(n){let e=new ot,t=new qt(2048,1024,{type:o0,depthBuffer:!1,wrapS:an});t.texture.wrapS=an;let i=new Ye({uniforms:{...Vt},vertexShader:I8,fragmentShader:F8,depthTest:!1,depthWrite:!1}),r=new Ae(new rt(2,2),i),s=new ln;s.add(r);let o=new Nn(-1,1,1,-1,0,1);function l(){let w=n.getRenderTarget();n.setRenderTarget(t),n.render(s,o),n.setRenderTarget(w)}l();let a=new Ye({uniforms:{...Vt,tSky:{value:t.texture},uMoonDir:{value:Ti},uMoon:{value:1},uFade:{value:1},uRot:{value:0}},vertexShader:D8,fragmentShader:N8,side:l0,depthWrite:!1}),c=new Ae(new Kt(900,64,32),a);c.renderOrder=-10,c.frustumCulled=!1,e.add(c);let u=xt(7),d=3600,h=new Float32Array(d*3),f=new Float32Array(d),m=new Float32Array(d),E=new Float32Array(d),g=new R(.46,.58,-.67).normalize(),p=0;for(;p<d;){let w=u()*2-1,b=u()*Math.PI*2,v=Math.sqrt(1-w*w),Q=new R(v*Math.cos(b),w,v*Math.sin(b));if(Q.y<-.01)continue;let _=Q.dot(g);if(u()>.35+.65*Math.exp(-_*_*8))continue;h.set([Q.x*850,Q.y*850,Q.z*850],p*3);let T=u();f[p]=T>.985?3.2+u()*1.6:T>.9?1.8+u()*.9:.8+u()*.9,m[p]=u(),E[p]=u()*u(),p++}let x=new ct;x.setAttribute("position",new ut(h,3)),x.setAttribute("aSize",new ut(f,1)),x.setAttribute("aPhase",new ut(m,1)),x.setAttribute("aTint",new ut(E,1));let M=new Ye({uniforms:{...Vt,uTime:{value:0},uPR:{value:1},uFade:{value:1}},vertexShader:H8,fragmentShader:U8,transparent:!0,depthWrite:!1,blending:Lt}),y=new d0(x,M);return y.renderOrder=-9,y.frustumCulled=!1,e.add(y),{group:e,bake:l,update(w,b,v,Q,_,T){e.position.copy(v.position),a.uniforms.uFade.value=_,a.uniforms.uMoon.value=T,a.uniforms.uRot.value=b*.0015,M.uniforms.uTime.value=b,M.uniforms.uPR.value=Q,M.uniforms.uFade.value=_,y.rotation.y=b*.0015}}}var q2=`
uniform float uSize;
uniform vec2 uOffset;
uniform vec2 uScale2;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += (position.xy * uScale2 + uOffset) * uSize;
  gl_Position = projectionMatrix * mv;
}
`,B8=`
${Jt}
${St}
${vr}
uniform float uIntensity, uTime, uOpen, uDetail;
varying vec2 vUv;

// cellular craters with an analytic slope, so the relief can be lit
vec4 craters(vec3 p, float density){
  vec3 ip = floor(p), fp = fract(p);
  float h = 0.0;
  vec3 grad = vec3(0.0);
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++){
    vec3 o = vec3(float(x), float(y), float(z));
    vec3 cell = ip + o;
    float rnd = hash11(dot(cell, vec3(7.13, 157.31, 113.77)) * 0.137);
    if (rnd > density) continue;
    vec3 c = o + vec3(hash11(rnd * 13.1 + 0.3), hash11(rnd * 7.7 + 0.6), hash11(rnd * 3.3 + 0.9)) - fp;
    float r = 0.18 + 0.32 * hash11(rnd * 91.3);
    float L = length(c);
    float d = L / r;
    if (d > 1.7) continue;
    float bowl = d < 1.0 ? -(1.0 - d * d) * 0.55 : 0.0;
    float rx = (d - 1.0) * 5.0;
    float rim = 0.5 * exp(-rx * rx);
    h += (bowl + rim) * r;
    float dbowl = d < 1.0 ? 1.1 * d : 0.0;
    float drim = -5.0 * rx * exp(-rx * rx);
    grad += -(dbowl + drim) * (c / max(L, 1e-4));
  }
  return vec4(grad, h);
}

void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float edge = smoothstep(1.0, 0.993, r);
  float z = sqrt(max(0.0, 1.0 - r * r));
  vec3 n = vec3(p, z);
  float a = uTime * 0.004;
  vec3 sp = vec3(n.x * cos(a) - n.z * sin(a), n.y, n.x * sin(a) + n.z * cos(a));

  float maria = fbm3(sp * 1.55 + vec3(3.1, 1.2, 0.4));
  float high = smoothstep(-0.12, 0.42, maria);
  float grain = snoise(sp * 38.0) * 0.5 + (uDetail > 1.5 ? snoise(sp * 90.0) * 0.25 : 0.0);

  // finer crater octaves only where the device can afford them
  vec4 c1 = craters(sp * 5.0, 0.3);
  vec4 c2 = uDetail > 1.5 ? craters(sp * 12.0 + 7.0, 0.28) : vec4(0.0);
  vec4 c3 = uDetail > 2.5 ? craters(sp * 26.0 + 3.0, 0.24) : vec4(0.0);
  vec3 g = c1.xyz * 0.5 + c2.xyz * 0.28 + c3.xyz * 0.12;
  g -= n * dot(g, n);
  vec3 nn = normalize(n - g * 0.36 + vec3(grain * 0.02));

  vec3 L = normalize(vec3(-0.42, 0.36, 0.83));
  float diff = max(dot(nn, L), 0.0);
  float wrap = max(dot(n, L) * 0.5 + 0.5, 0.0);

  vec3 base = mix(mix(cMIce, cMSilver, 0.45), mix(cMSilver, cMLight, 0.35), high);
  base = mix(base, mix(cMBlue, cMIce, 0.5), (1.0 - high) * 0.42);
  base *= 0.92 + grain * 0.05 + (c1.w + c2.w) * 0.18;
  vec3 col = base * (0.22 + 0.98 * diff);
  col = mix(mix(cMNight, cMShadow, 0.7), col, smoothstep(0.08, 0.55, wrap));
  vec3 film = thinFilm(z, 0.65 + maria * 0.35);
  col = mix(col, col * (0.6 + film), 0.14);
  float inner = smoothstep(0.1, 0.8, uDetail > 1.5 ? fbm3(sp * 2.4 - uTime * 0.01) : maria * 0.8 + 0.2) * z;
  col += cMIce * inner * 0.07;
  float limb = 1.0 - z;
  col += cMLight * pow(limb, 7.0) * 1.2 + cAzIce * pow(limb, 3.0) * 0.16;
  // \u6708\u8F2A\u8212\u5C55: the moon turns to liquid crystal and opens into a passage
  if (uOpen > 0.001) {
    float wave = 0.5 + 0.5 * sin(r * 46.0 - uTime * 7.0 - snoise(vec3(p * 3.0, uTime * 0.2)) * 2.0);
    col = mix(col, col * 0.7 + cMIce * pow(wave, 5.0) * 0.55 + cAzGlow * 0.08, smoothstep(0.0, 0.45, uOpen));
    float ra = uOpen * 1.04;
    float inside = 1.0 - smoothstep(ra - 0.08, ra, r);
    float ang = atan(p.y, p.x + 1e-5);
    float rr = r / max(ra, 0.02);
    float streak = snoise(vec3(cos(ang) * 2.6, sin(ang) * 2.6, log(max(rr, 0.03)) * 2.4 - uTime * 2.2)) * 0.5 + 0.5;
    float swirl = snoise(vec3(cos(ang * 3.0 + uTime * 0.4) * 1.5, sin(ang * 3.0 + uTime * 0.4) * 1.5, rr * 3.0 - uTime)) * 0.5 + 0.5;
    // inside: a deep sapphire space with light streaming out of its heart (luminous, never a white-out)
    vec3 deep = mix(cAzDeep * 0.75, cAzSapphire * 0.62, smoothstep(0.95, 0.15, rr));
    vec3 tunnel = mix(deep, mix(cAzIce, cMIce, 0.5) * 0.85, pow(max(1.0 - rr, 0.0), 2.6) * 0.7);
    tunnel += cMLight * pow(streak, 4.0) * 0.62 * smoothstep(0.05, 0.6, rr) + cAzIce * pow(swirl, 3.0) * 0.16;
    float rimL = exp(-pow((r - ra) * 30.0, 2.0));
    col = mix(col, tunnel, inside) + mix(cMLight, cAzGlow, 0.45) * rimL * 1.1 * uOpen;
  }
  gl_FragColor = vec4(col * uIntensity, edge);
}
`,k8=`
${Jt}
uniform float uIntensity;
uniform float uRatio;
varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float d = max(r - uRatio, 0.0) / (1.0 - uRatio);
  float g = exp(-d * 16.0) * 0.30 + exp(-d * 5.0) * 0.07 + exp(-d * 1.6) * 0.02;
  float rx = (d - 0.16) * 26.0;
  float ring = exp(-rx * rx) * 0.025;
  vec3 col = mix(cMIce, cMSilver, 0.4) * g + cMSilver * ring;
  col *= smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(col * uIntensity, 1.0);
}
`,O8=`
${Jt}
${St}
uniform float uTime, uIntensity, uSeed;
uniform vec2 uMoonUV;
uniform float uMoonR;
varying vec2 vUv;
void main(){
  vec2 q = vUv;
  vec3 s = vec3(q.x * 3.2 - uTime * 0.012, q.y * 1.4, uSeed + uTime * 0.01);
  float n = fbm3(s) * 0.6 + fbm3(s * 2.3 + 4.0) * 0.4;
  float band = smoothstep(0.0, 0.35, q.y) * smoothstep(1.0, 0.55, q.y);
  float dens = smoothstep(-0.05, 0.55, n) * band;
  dens *= smoothstep(0.0, 0.18, q.x) * smoothstep(1.0, 0.82, q.x);
  vec2 dm = (q - uMoonUV) * vec2(1.0, 0.36);
  float md = length(dm) / uMoonR;
  float lit = exp(-max(md - 0.85, 0.0) * 3.0);
  vec3 col = mix(cMShadow * 0.5, mix(cMIce, cMSilver, 0.55), lit * (0.35 + 0.65 * (1.0 - dens)));
  float a = dens * mix(0.32, 0.62, lit);
  gl_FragColor = vec4(col * uIntensity, a * min(1.0, uIntensity));
}
`,z8=`
attribute vec3 aRing;
uniform float uSize, uTime, uPR;
varying float vA;
void main(){
  float th = aRing.x + uTime * 0.035 * (1.25 - aRing.y * 0.4);
  vec2 e = vec2(cos(th) * aRing.y, sin(th) * aRing.y * 0.2);
  float tilt = -0.21;
  vec2 rp = vec2(e.x * cos(tilt) - e.y * sin(tilt), e.x * sin(tilt) + e.y * cos(tilt));
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += rp * uSize;
  float front = sin(th);
  mv.z += front < 0.0 ? 25.0 : -25.0;
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aRing.z * uPR;
  vA = (0.45 + 0.55 * abs(front)) * (0.6 + 0.4 * sin(uTime * 2.0 + aRing.x * 20.0));
}
`,V8=`
${Jt}
uniform float uIntensity;
varying float vA;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = exp(-r * 6.0) * 0.6 + exp(-r * 26.0);
  gl_FragColor = vec4(mix(cMIce, cMLight, 0.6) * a * vA * uIntensity, 1.0);
}
`;function Yu(){let n=new ot;n.position.copy(Kr);let e=new rt(2,2),t={value:0},i=new Ye({uniforms:{...Vt,uSize:{value:ga},uOffset:{value:new De},uScale2:{value:new De(1,1)},uIntensity:{value:1.2},uTime:t,uOpen:{value:0},uDetail:{value:3}},vertexShader:q2,fragmentShader:B8,transparent:!0,depthWrite:!0}),r=new Ae(e,i);r.renderOrder=-7,r.frustumCulled=!1;let s=7.5,o=new Ye({uniforms:{...Vt,uSize:{value:ga*s},uOffset:{value:new De},uScale2:{value:new De(1,1)},uIntensity:{value:1},uRatio:{value:1/s}},vertexShader:q2,fragmentShader:k8,transparent:!0,depthWrite:!1,blending:Lt}),l=new Ae(e,o);l.renderOrder=-8,l.frustumCulled=!1;let a=[{w:3.6,h:.9,ox:.25,oy:-.42,seed:1.7},{w:3,h:.62,ox:-.5,oy:.18,seed:6.3}].map(E=>{let g=new Ye({uniforms:{...Vt,uTime:t,uSeed:{value:E.seed},uIntensity:{value:1},uSize:{value:ga},uOffset:{value:new De(E.ox,E.oy)},uScale2:{value:new De(E.w,E.h)},uMoonUV:{value:new De(.5-E.ox/(2*E.w),.5-E.oy/(2*E.h))},uMoonR:{value:1/(2*E.w)}},vertexShader:q2,fragmentShader:O8,transparent:!0,depthWrite:!1}),p=new Ae(e,g);return p.renderOrder=-6.5,p.frustumCulled=!1,p.position.z=20,n.add(p),g}),c=xt(61),u=520,d=new Float32Array(u*3);for(let E=0;E<u;E++)d.set([c()*Math.PI*2,1.2+Math.pow(c(),1.6)*.65,c()<.06?2.6+c()*1.2:.9+c()*1.1],E*3);let h=new ct;h.setAttribute("position",new ut(new Float32Array(u*3),3)),h.setAttribute("aRing",new ut(d,3));let f=new Ye({uniforms:{...Vt,uSize:{value:ga},uTime:t,uPR:{value:1},uIntensity:{value:1}},vertexShader:z8,fragmentShader:V8,transparent:!0,depthWrite:!1,blending:Lt}),m=new d0(h,f);return m.frustumCulled=!1,m.renderOrder=-6,n.add(l,r,m),{group:n,setDetail(E){i.uniforms.uDetail.value=E},update(E,g=0,p=1,x={}){t.value=g,i.uniforms.uIntensity.value=1.18*E,o.uniforms.uIntensity.value=(.85+(x.pulse||0)*.25)*E,f.uniforms.uPR.value=p,f.uniforms.uIntensity.value=.55*E*(x.ring??1);for(let M of a)M.uniforms.uIntensity.value=E*(x.mist??1)*(1-(x.open||0));i.uniforms.uOpen.value=x.open||0}}}var Jr=class n extends Ae{constructor(e,t={}){super(e),this.isReflector=!0,this.type="Reflector",this.forceUpdate=!1,this._reflectionCameras=new WeakMap;let i=this,r=t.color!==void 0?new Ve(t.color):new Ve(8355711),s=t.textureWidth||512,o=t.textureHeight||512,l=t.clipBias||0,a=t.shader||n.ReflectorShader,c=t.multisample!==void 0?t.multisample:4,u=new Ln,d=new R,h=new R,f=new R,m=new Mt,E=new R(0,0,-1),g=new Ut,p=new R,x=new R,M=new Ut,y=new Mt,w=new qt(s,o,{samples:c,type:o0}),b=new Ye({name:a.name!==void 0?a.name:"unspecified",uniforms:ci.clone(a.uniforms),fragmentShader:a.fragmentShader,vertexShader:a.vertexShader});b.uniforms.tDiffuse.value=w.texture,b.uniforms.color.value=r,b.uniforms.textureMatrix.value=y,this.material=b,this.onBeforeRender=function(v,Q,_){let T=this.getReflectionCamera(_);if(h.setFromMatrixPosition(i.matrixWorld),f.setFromMatrixPosition(_.matrixWorld),m.extractRotation(i.matrixWorld),d.set(0,0,1),d.applyMatrix4(m),p.subVectors(h,f),p.dot(d)>0===!0&&this.forceUpdate===!1)return;p.reflect(d).negate(),p.add(h),m.extractRotation(_.matrixWorld),E.set(0,0,-1),E.applyMatrix4(m),E.add(f),x.subVectors(h,E),x.reflect(d).negate(),x.add(h),T.position.copy(p),T.up.set(0,1,0),T.up.applyMatrix4(m),T.up.reflect(d),T.lookAt(x),T.far=_.far,T.updateMatrixWorld(),T.projectionMatrix.copy(_.projectionMatrix),T.projectionMatrix.elements[8]*=-1,T.projectionMatrix.elements[12]*=-1,y.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),y.multiply(T.projectionMatrix),y.multiply(T.matrixWorldInverse),y.multiply(i.matrixWorld),u.setFromNormalAndCoplanarPoint(d,h),u.applyMatrix4(T.matrixWorldInverse),g.set(u.normal.x,u.normal.y,u.normal.z,u.constant);let C=T.projectionMatrix;T.isOrthographicCamera?(M.x=(Math.sign(g.x)+C.elements[8])/C.elements[0],M.y=(Math.sign(g.y)+C.elements[9])/C.elements[5],M.z=-_.far,M.w=1):(M.x=(Math.sign(g.x)+C.elements[8])/C.elements[0],M.y=(Math.sign(g.y)+C.elements[9])/C.elements[5],M.z=-1,M.w=(1+C.elements[10])/C.elements[14]),g.multiplyScalar(2/g.dot(M)),C.elements[2]=g.x,C.elements[6]=g.y,T.isOrthographicCamera?(C.elements[10]=g.z-l,C.elements[14]=g.w-1):(C.elements[10]=g.z+1-l,C.elements[14]=g.w),i.visible=!1;let se=v.getRenderTarget(),I=v.xr.enabled,H=v.shadowMap.autoUpdate;v.xr.enabled=!1,v.shadowMap.autoUpdate=!1,v.setRenderTarget(w),v.state.buffers.depth.setMask(!0),v.autoClear===!1&&v.clear(),v.render(Q,T),v.xr.enabled=I,v.shadowMap.autoUpdate=H,v.setRenderTarget(se);let ie=_.viewport;ie!==void 0&&v.state.viewport(ie),i.visible=!0,this.forceUpdate=!1},this.getRenderTarget=function(){return w},this.dispose=function(){w.dispose(),i.material.dispose()},this.getReflectionCamera=function(v){let Q=this._reflectionCameras.get(v);return Q===void 0&&(Q=v.clone(),this._reflectionCameras.set(v,Q)),Q}}};Jr.ReflectorShader={name:"ReflectorShader",uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:`
		uniform mat4 textureMatrix;
		varying vec4 vUv;

		#include <common>
		#include <logdepthbuf_pars_vertex>

		void main() {

			vUv = textureMatrix * vec4( position, 1.0 );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

			#include <logdepthbuf_vertex>

		}`,fragmentShader:`
		uniform vec3 color;
		uniform sampler2D tDiffuse;
		varying vec4 vUv;

		#include <logdepthbuf_pars_fragment>

		float blendOverlay( float base, float blend ) {

			return( base < 0.5 ? ( 2.0 * base * blend ) : ( 1.0 - 2.0 * ( 1.0 - base ) * ( 1.0 - blend ) ) );

		}

		vec3 blendOverlay( vec3 base, vec3 blend ) {

			return vec3( blendOverlay( base.r, blend.r ), blendOverlay( base.g, blend.g ), blendOverlay( base.b, blend.b ) );

		}

		void main() {

			#include <logdepthbuf_fragment>

			vec4 base = texture2DProj( tDiffuse, vUv );
			gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>

		}`};var jr=[{id:"warmth",name:"\u9918\u6EAB\u9810\u8A2D",desc:"\u9ED1\u66DC\u93E1\u6E56 \xD7 \u6708\u8F2A\u6F23\u6F2A \xD7 \u661F\u6CB3\u788E\u5F71",amp:.35,density:.45,glint:.42,distort:.3,reflect:.75,water:"#040B19",high:"#86B5F5",sparkle:.55,caustic:.35,iri:.35},{id:"moonring",name:"\u6708\u8F2A\u6F23\u6F2A",desc:"\u6708\u5149\u9280\u8272\u74B0\u5F62\u6CE2\u7D0B\uFF0C\u7D30\u81A9\u3001\u5BE7\u975C\u3002",amp:.28,density:.5,glint:.55,distort:.26,reflect:.8,water:"#040B19",high:"#D6E6FA",sparkle:.2,caustic:.22,iri:.25},{id:"silk",name:"\u5E7D\u85CD\u7DA2\u7DDE",desc:"\u67D4\u8EDF\u9023\u7E8C\u7684\u7D72\u7DA2\u5F0F\u6C34\u6CE2\u3002",amp:.6,density:.22,glint:.36,distort:.6,reflect:.72,water:"#061230",high:"#6E9BE8",sparkle:.1,caustic:.15,iri:.2},{id:"stardust",name:"\u661F\u6CB3\u788E\u5F71",desc:"\u661F\u5875\u6CBF\u6C34\u6CE2\u5411\u5916\u64F4\u6563\u3002",amp:.35,density:.5,glint:.5,distort:.3,reflect:.72,water:"#040B19",high:"#C6E5FF",sparkle:1,caustic:.3,iri:.4},{id:"mithril",name:"\u6DB2\u614B\u79D8\u9280",desc:"\u6D41\u52D5\u9280\u8272\u91D1\u5C6C\u8207\u6DF1\u85CD\u53CD\u5C04\u3002",amp:.45,density:.35,glint:.72,distort:.42,reflect:.95,water:"#0A1426",high:"#EDF5FF",sparkle:.3,caustic:.1,iri:.15,metal:.85},{id:"sapphire",name:"\u85CD\u5BF6\u77F3\u4E4B\u6D77",desc:"\u6DF1\u85CD\u5BF6\u77F3\u8272\u6FA4\u3001\u900F\u660E\u6298\u5C04\u3002",amp:.35,density:.45,glint:.45,distort:.35,reflect:.55,water:"#0A2A6E",high:"#73B8FF",sparkle:.25,caustic:.65,iri:.3},{id:"pearl",name:"\u6708\u5149\u73CD\u73E0",desc:"\u51B7\u767D\u8272\u6BCD\u8C9D\u5149\u6FA4\u8207\u67D4\u548C\u8679\u5F69\u3002",amp:.3,density:.4,glint:.5,distort:.3,reflect:.82,water:"#121A2C",high:"#F4F0FF",sparkle:.3,caustic:.2,iri:1},{id:"petals",name:"\u843D\u82B1\u6D6E\u5922",desc:"\u82B1\u74E3\u63A5\u89F8\u6C34\u9762\u6642\u7522\u751F\u5FAE\u578B\u6F23\u6F2A\u3002",amp:.3,density:.45,glint:.42,distort:.3,reflect:.75,water:"#040B19",high:"#C6E5FF",sparkle:.4,caustic:.3,iri:.4,petals:1},{id:"butterfly",name:"\u5E7B\u8776\u9EDE\u6C34",desc:"\u8774\u8776\u63A0\u904E\u6C34\u9762\u7559\u4E0B\u9280\u85CD\u5149\u6CE2\u3002",amp:.3,density:.45,glint:.45,distort:.3,reflect:.75,water:"#040B19",high:"#73B8FF",sparkle:.5,caustic:.3,iri:.35,butterfly:1},{id:"obsidian",name:"\u9ED1\u66DC\u93E1\u6E56",desc:"\u63A5\u8FD1\u7D14\u9ED1\u7684\u93E1\u9762\u8207\u6975\u7D30\u9AD8\u5149\u3002",amp:.18,density:.55,glint:.35,distort:.18,reflect:.9,water:"#010208",high:"#B9CFEA",sparkle:.15,caustic:.05,iri:.15},{id:"aurora",name:"\u6DF1\u6D77\u6975\u5149",desc:"\u85CD\u8272\u6975\u5149\u5728\u6C34\u9762\u7DE9\u6162\u6D41\u52D5\u3002",amp:.32,density:.42,glint:.4,distort:.34,reflect:.7,water:"#03102A",high:"#73B8FF",sparkle:.3,caustic:.25,iri:.4,aurora:1},{id:"ink",name:"\u6C34\u58A8\u661F\u9727",desc:"\u9280\u85CD\u8272\u58A8\u9727\u5728\u6C34\u9AD4\u5167\u81EA\u7136\u6688\u67D3\u3002",amp:.25,density:.4,glint:.38,distort:.3,reflect:.66,water:"#060C1C",high:"#B9CFEA",sparkle:.35,caustic:.15,iri:.25,mist:1},{id:"rain",name:"\u6C38\u591C\u7D30\u96E8",desc:"\u7121\u6578\u7D30\u5C0F\u96E8\u6EF4\u8207\u4EA4\u758A\u6C34\u6CE2\u3002",amp:.22,density:.6,glint:.4,distort:.36,reflect:.74,water:"#040B19",high:"#C6E5FF",sparkle:.3,caustic:.25,iri:.3,rain:1}],G8=`
uniform mat4 textureMatrix;
varying vec4 vUvR;
varying vec3 vWorld;
void main(){
  vUvR = textureMatrix * vec4(position, 1.0);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,W8=`
${Jt}
${St}
#ifndef UNDER_STEPS
#define UNDER_STEPS 3
#endif
uniform sampler2D tDiffuse;
uniform sampler2D tSim;
uniform vec4 uSimRect;
uniform float uSimTexel;
uniform vec3 color;
uniform float uTime, uCalm, uFade, uMoon, uMusic;
uniform vec3 uMoonDir;
uniform float uUnder;
uniform float uAmp, uDensity, uGlint, uDistort, uReflect, uSparkle, uCaustic, uIri, uMetal, uAurora, uMist;
uniform vec3 uWaterColor, uHigh;
uniform vec4 uRipples[8];
uniform float uRippleNow;
varying vec4 vUvR;
varying vec3 vWorld;

vec3 rippleField(vec2 p){
  vec3 o = vec3(0.0);
  for (int i = 0; i < 8; i++){
    vec4 R = uRipples[i];
    if (R.w <= 0.0) continue;
    float age = uRippleNow - R.z;
    if (age < 0.0 || age > 7.0) continue;
    vec2 d = p - R.xy;
    float r = length(d) + 1e-4;
    float x = r - age * 1.35;
    float env = exp(-x * x * 0.9) * exp(-age * 0.45) * R.w / (1.0 + r * 0.35);
    float k = 7.5;
    o.xy += (d / r) * cos(x * k) * env * 0.11;
    o.z += smoothstep(0.75, 1.0, sin(x * k)) * env;
  }
  return o;
}

vec2 waves(vec2 p, float t, float dist){
  vec2 g = vec2(0.0);
  float f1 = 1.0 / (1.0 + dist * 0.010);
  float f2 = 1.0 / (1.0 + dist * 0.045);
  float f3 = 1.0 / (1.0 + dist * 0.12);
  p *= uDensity;
  vec2 d; float k, ph;
  d = normalize(vec2(1.0, 0.22));  k = 6.2831 / 4.1; ph = dot(d, p) * k - t * 0.55 * k; g += d * (0.010 * k * cos(ph)) * f1;
  d = normalize(vec2(-0.55, 1.0)); k = 6.2831 / 2.6; ph = dot(d, p) * k - t * 0.47 * k; g += d * (0.0072 * k * cos(ph)) * f1;
  d = normalize(vec2(0.35, -1.0)); k = 6.2831 / 1.55; ph = dot(d, p) * k - t * 0.40 * k; g += d * (0.0046 * k * cos(ph)) * f2;
  d = normalize(vec2(0.9, 0.62));  k = 6.2831 / 0.92; ph = dot(d, p) * k - t * 0.32 * k; g += d * (0.0030 * k * cos(ph)) * f2;
  d = normalize(vec2(-1.0, -0.25));k = 6.2831 / 0.61; ph = dot(d, p) * k - t * 0.27 * k; g += d * (0.0021 * k * cos(ph)) * f3;
  vec2 q = p * 3.2 + vec2(t * 0.22, -t * 0.17);
  float e = 0.08;
  float n0 = vnoise(q);
  g += vec2(vnoise(q + vec2(e, 0.0)) - n0, vnoise(q + vec2(0.0, e)) - n0) / e * 0.012 * f3;
  return g * uDensity;
}

void main(){
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float near = 1.0 / (1.0 + dist * 0.03);

  vec2 g = waves(vWorld.xz, uTime, dist) * uCalm * uAmp * (1.0 + uMusic * 0.9);
  // looking steeply down (tall phone frames) the swell would tear nearby reflections: keep that water glassy.
  // grazing views (the low opening shots) are untouched; ripples and touches below still disturb it fully.
  g *= mix(1.0, 0.22, smoothstep(0.22, 0.68, V.y));
  vec3 rf = rippleField(vWorld.xz);
  g += rf.xy;
  float crest = rf.z;

  if (uSimRect.w > 0.5){
    vec2 suv = (vWorld.xz - uSimRect.xy) / uSimRect.z + 0.5;
    float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
    if (inside > 0.5){
      float t = uSimTexel;
      float hC = texture2D(tSim, suv).r;
      float hL = texture2D(tSim, suv - vec2(t, 0.0)).r;
      float hR = texture2D(tSim, suv + vec2(t, 0.0)).r;
      float hD = texture2D(tSim, suv - vec2(0.0, t)).r;
      float hU = texture2D(tSim, suv + vec2(0.0, t)).r;
      float m = uSimRect.z * t;
      vec2 sg = vec2(hR - hL, hU - hD) / (2.0 * m) * 0.01;
      float fe = smoothstep(0.0, 0.07, min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y)));
      g += sg * fe * 2.2;
      crest += smoothstep(0.15, 0.9, hC) * fe * 0.9;
    }
  }

  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

  vec2 uv = vUvR.xy / vUvR.w;
  vec2 off = vec2(g.x * 0.16 * near, g.y * 0.55 / (1.0 + dist * 0.008)) * uDistort;
  off *= mix(0.3, 1.0, smoothstep(2.5, 14.0, dist));
  vec2 disp = off * (0.06 + 0.14 * uIri);
  vec3 refl;
  refl.r = texture2D(tDiffuse, uv + off - disp).r;
  refl.g = texture2D(tDiffuse, uv + off).g;
  refl.b = texture2D(tDiffuse, uv + off + disp).b;
  float luma = dot(refl, vec3(0.3, 0.45, 0.25));
  refl = mix(refl, cMLight * luma * 1.25, uMetal * 0.55);

  float cosT = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(max(1.0 - cosT, 0.0), 5.0);
  // looking straight down the mirror gives way to the deep water (and hides a coarse reflection on phones)
  float reflAmt = mix(mix(0.42, 0.2, smoothstep(0.35, 0.8, V.y)), 1.0, F) * uReflect;

  vec3 T = refract(-V, N, 1.0 / 1.333);
  vec3 under = vec3(0.0);
  for (int i = 1; i <= 3; i++){
    if (float(i) > uUnder) break;
    float depth = float(i) * 0.85;
    float tt = depth / max(-T.y, 0.18);
    vec2 p = vWorld.xz + T.xz * tt;
    vec2 cp = p * 1.15 + vec2(uTime * 0.07, uTime * 0.05);
    float w1 = vnoise(cp) * 6.0 + vnoise(cp * 2.1 + 4.0) * 2.5 + uTime * 0.45;
    float caus = pow(max(1.0 - abs(sin(w1)), 0.0), 8.0);
    float beam = smoothstep(0.55, 0.95, vnoise(p * 0.32 + vec2(uTime * 0.03, depth)));
    float ink = smoothstep(0.35, 0.85, vnoise(p * 0.45 + vec2(uTime * 0.015, -uTime * 0.01) + depth));
    float absorb = exp(-depth * 0.95);
    under += (uHigh * caus * uCaustic * 0.4 + cGlow * beam * 0.05 + cMIce * ink * uMist * 0.16) * absorb;
  }
  float moonPath = pow(max(dot(reflect(-V, N), uMoonDir), 0.0), 18.0);
  vec3 body = uWaterColor * 0.55 + under * (0.35 + 0.9 * moonPath) * uMoon;
  vec3 col = mix(body, refl * vec3(0.8, 0.86, 0.96), reflAmt);

  // ripples catch the glow of the sky and the moon: visible even on black water
  vec3 Re = reflect(-V, N);
  float envGlow = pow(max(dot(Re, uMoonDir), 0.0), 7.0) * 0.22 + exp(-abs(Re.y) * 9.0) * 0.05;
  col += mix(cIndigo, uHigh, 0.35) * envGlow * uMoon;
  float broken = smoothstep(0.35, 0.8, vnoise(vWorld.xz * 3.0 + uTime * 0.2));
  col += uHigh * crest * broken * 0.16 * (0.3 + 0.7 * near) * uMoon;

  vec3 R = reflect(-V, N);
  float m = max(dot(R, uMoonDir), 0.0);
  float lobe = pow(m, 220.0);
  float wide = pow(m, 26.0);
  vec2 sp = vWorld.xz * vec2(5.0, 1.6) + vec2(uTime * 0.35, -uTime * 0.6);
  float glit = smoothstep(0.74, 0.96, vnoise(sp)) * smoothstep(0.62, 0.95, vnoise(sp * 1.7 + 3.0));
  col += cCrystal * (lobe * 0.55 + glit * lobe * 6.0) * uGlint * uMoon * (1.0 + uMusic * 0.6);
  col += cSilk * wide * 0.045 * uMoon;

  vec2 cell = vWorld.xz * 2.2;
  vec2 id = floor(cell);
  float h = hash21(id);
  float star = step(0.93, h) * smoothstep(0.16, 0.0, length(fract(cell) - 0.5 - (hash22(id) - 0.5) * 0.6));
  float twk = 0.5 + 0.5 * sin(uTime * 2.5 + h * 50.0);
  col += mix(cAzIce, cAzGlow, h) * star * twk * (0.25 + crest * 2.0) * uSparkle * near * 0.9;

  if (uAurora > 0.001){
    float an = vnoise(vec2(vWorld.x * 0.035 + uTime * 0.025, vWorld.z * 0.012 - uTime * 0.01));
    float an2 = vnoise(vec2(vWorld.x * 0.09 - uTime * 0.04, vWorld.z * 0.03));
    float band = smoothstep(0.45, 0.85, an) * (0.5 + 0.5 * an2) * smoothstep(8.0, 30.0, dist) * smoothstep(400.0, 120.0, dist);
    col += mix(cAzSapphire, cAzIce, an2) * band * uAurora * 0.32;
  }

  float fog = 1.0 - exp(-dist * 0.0042);
  col = mix(col, cIndigo * 0.5 + cSea * 0.25, fog * 0.75);
  gl_FragColor = vec4(col * uFade, 1.0);
}
`,X8=`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`,q8=`
uniform sampler2D tPrev;
uniform vec2 uTexel;
uniform float uK, uDamp;
uniform vec4 uDrops[16];
uniform int uDropCount;
varying vec2 vUv;
void main(){
  vec4 s = texture2D(tPrev, vUv);
  float h = s.r, v = s.g;
  float avg = (texture2D(tPrev, vUv + vec2(uTexel.x, 0.0)).r + texture2D(tPrev, vUv - vec2(uTexel.x, 0.0)).r
             + texture2D(tPrev, vUv + vec2(0.0, uTexel.y)).r + texture2D(tPrev, vUv - vec2(0.0, uTexel.y)).r) * 0.25;
  v += (avg - h) * uK;
  v *= uDamp;
  h += v;
  float e = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float sponge = mix(0.9, 1.0, smoothstep(0.0, 0.06, e));
  h *= sponge; v *= sponge;
  for (int i = 0; i < 16; i++){
    if (i >= uDropCount) break;
    vec4 d = uDrops[i];
    float x = clamp(length(vUv - d.xy) / d.z, 0.0, 1.0);
    h += d.w * (0.5 + 0.5 * cos(3.14159 * x));
  }
  gl_FragColor = vec4(h, v, 0.0, 1.0);
}
`;function Z8(n,e){let t={type:o0,depthBuffer:!1,minFilter:M0,magFilter:M0,wrapS:K0,wrapT:K0},i=new qt(e,e,t),r=new qt(e,e,t),s=new Ye({uniforms:{tPrev:{value:null},uTexel:{value:new De(1/e,1/e)},uK:{value:.12*(e/384)*(e/384)},uDamp:{value:.993},uDrops:{value:Array.from({length:16},()=>new Ut)},uDropCount:{value:0}},vertexShader:X8,fragmentShader:q8,depthTest:!1,depthWrite:!1}),o=new ln,l=new Ae(new rt(2,2),s);l.frustumCulled=!1,o.add(l);let a=new Nn(-1,1,1,-1,0,1),c=[];function u(){let h=n.getRenderTarget(),f=n.getClearColor(new Ve),m=n.getClearAlpha();n.setClearColor(0,0);for(let E of[i,r])n.setRenderTarget(E),n.clear();n.setRenderTarget(h),n.setClearColor(f,m)}u();let d=0;return{get texture(){return i.texture},res:e,clear:u,drop(h,f,m,E){c.length<64&&c.push([h,f,m,E])},step(h){d=Math.min(d+h,2/60);let f=n.getRenderTarget();for(;d>=1/60;){d-=1/60;let m=Math.min(16,c.length);for(let g=0;g<m;g++)s.uniforms.uDrops.value[g].set(...c[g]);c.splice(0,m),s.uniforms.uDropCount.value=m,s.uniforms.tPrev.value=i.texture,n.setRenderTarget(r),n.render(o,a);let E=i;i=r,r=E}n.setRenderTarget(f)}}}function $u(n,e,t,i=384){let r=new rt(1400,1400),s=new Jr(r,{textureWidth:e,textureHeight:t,clipBias:.002,multisample:0,shader:{name:"WarmthLake",uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},vertexShader:G8,fragmentShader:W8}});s.rotation.x=-Math.PI/2,s.position.set(0,0,-300),s.renderOrder=-6;let o=Z8(n,i),l={cx:0,cz:-84,size:64},a=s.material.uniforms;Object.assign(a,Vt),Object.assign(a,{uTime:{value:0},uCalm:{value:1},uFade:{value:1},uMoon:{value:1},uMusic:{value:0},uMoonDir:{value:Ti},uRipples:{value:Array.from({length:8},()=>new Ut(0,0,-99,0))},uRippleNow:{value:0},tSim:{value:o.texture},uSimRect:{value:new Ut(l.cx,l.cz,l.size,0)},uSimTexel:{value:1/i},uUnder:{value:3},uAmp:{value:1},uDensity:{value:1},uGlint:{value:1},uDistort:{value:1},uReflect:{value:1},uSparkle:{value:.5},uCaustic:{value:.35},uIri:{value:.35},uMetal:{value:0},uAurora:{value:0},uMist:{value:0},uWaterColor:{value:new Ve("#040B19")},uHigh:{value:new Ve("#86B5F5")}});let c=["amp","density","glint","distort","reflect","sparkle","caustic","iri","metal","aurora","mist"],u={},d={};function h(m,E=!1){for(let g of c)d[g]=m[g]??0;if(d.water=new Ve(m.water||"#040B19"),d.high=new Ve(m.high||"#86B5F5"),d.rain=m.rain||0,d.petals=m.petals||0,d.butterfly=m.butterfly||0,E||!u.water){for(let g of c)u[g]=d[g];u.water=d.water.clone(),u.high=d.high.clone()}f(0)}function f(m){let E=m>0?1-Math.exp(-m*2.5):0;for(let g of c)u[g]+=(d[g]-u[g])*E;u.water.lerp(d.water,E),u.high.lerp(d.high,E),a.uAmp.value=.4+u.amp*2,a.uDensity.value=.5+u.density*1.4,a.uGlint.value=u.glint*2.2,a.uDistort.value=u.distort*2.5,a.uReflect.value=.5+u.reflect*.5,a.uSparkle.value=u.sparkle,a.uCaustic.value=u.caustic,a.uIri.value=u.iri,a.uMetal.value=u.metal,a.uAurora.value=u.aurora,a.uMist.value=u.mist,a.uWaterColor.value.copy(u.water),a.uHigh.value.copy(u.high)}return h(jr[0],!0),{mesh:s,uniforms:a,sim:l,setSize(m,E){s.getRenderTarget().setSize(Math.max(64,m|0),Math.max(64,E|0))},setUnderSteps(m){s.material.uniforms.uUnder.value=m},setMaterial:h,get behaviors(){return{rain:d.rain,petals:d.petals,butterfly:d.butterfly}},simEnabled(m){a.uSimRect.value.w=m?1:0},drop(m,E,g=.45,p=1.2){let x=(m-l.cx)/l.size+.5,M=(E-l.cz)/l.size+.5;return x<.01||x>.99||M<.01||M>.99?!1:(o.drop(x,M,g/l.size,p),!0)},clearSim(){o.clear()},update(m,E,g,p,x,M,y=0,w=!1){a.uTime.value=m,a.uRippleNow.value=E,a.uCalm.value=g,a.uFade.value=p,a.uMoon.value=x,a.uMusic.value=y,f(M),w&&(o.step(M),a.tSim.value=o.texture)}}}var e9=zs()?1024:2048,Y8=(n,e,t,i,r)=>{let s=1-r;return[s*s*s*n[0]+3*s*s*r*e[0]+3*s*r*r*t[0]+r*r*r*i[0],s*s*s*n[1]+3*s*s*r*e[1]+3*s*r*r*t[1]+r*r*r*i[1]]},X5=(n,e,t)=>[n[0]+(e[0]-n[0])*t,n[1]+(e[1]-n[1])*t],xr={start:[36,244],segs:[[[84,172],[236,82],[402,50]],[[446,42],[478,48],[482,74]],[[486,130],[452,206],[404,262]],[[330,278],[200,276],[110,266]],[[70,262],[46,258],[36,252]]],margin:[1.3,3.1],veins:9,depth:.9,center:[290,170],cell:[[96,232],[180,190],[266,150],[290,170],[258,204],[168,240]],origins:[[266,150],[290,170],[258,204],[168,240]]},W5={start:[36,256],segs:[[[104,236],[232,226],[338,246]],[[412,262],[446,330],[424,396]],[[402,458],[322,500],[240,488]],[[150,474],[80,400],[54,322]],[[44,292],[38,272],[36,256]]],margin:[.98,3.25],veins:8,depth:2.8,center:[250,380],cell:[[84,272],[170,276],[236,300],[222,334],[152,330],[94,300]],origins:[[170,276],[236,300],[222,334],[152,330],[100,305]]};function $8(n,e){let t=[0];for(let r=1;r<n.length;r++)t.push(t[r-1]+Math.hypot(n[r][0]-n[r-1][0],n[r][1]-n[r-1][1]));let i=e*t[t.length-1];for(let r=1;r<n.length;r++)if(i<=t[r])return X5(n[r-1],n[r],(i-t[r-1])/Math.max(1e-6,t[r]-t[r-1]));return n[n.length-1]}function Ku(n,e){let i=[],r=n.start;for(let[p,x,M]of n.segs){for(let y=0;y<64;y++)i.push(Y8(r,p,x,M,y/64));r=M}let s=i.length,o=i.map((p,x)=>{let M=i[(x-1+s)%s],y=i[(x+1)%s],w=-(y[1]-M[1]),b=y[0]-M[0],v=Math.hypot(w,b)||1;return w/=v,b/=v,w*(n.center[0]-p[0])+b*(n.center[1]-p[1])<0&&(w=-w,b=-b),[w,b]}),l=Math.round(n.margin[0]*64),a=Math.round(n.margin[1]*64),c=[0];for(let p=l+1;p<=a;p++)c.push(c[c.length-1]+Math.hypot(i[p][0]-i[p-1][0],i[p][1]-i[p-1][1]));let u=c[c.length-1],d=n.veins,h=[];for(let p=0;p<d;p++)h.push(u*Rt(p/(d-1)+(p>0&&p<d-1?(e()-.5)*.05:0),0,1));let f=i.map(p=>p.slice()),m=new Array(s).fill(-1);for(let p=l;p<=a;p++){let x=c[p-l],M=0;for(;M<d-2&&x>h[M+1];)M++;let y=Rt((x-h[M])/Math.max(1e-6,h[M+1]-h[M]),0,1),w=Math.sin(Math.PI*y),b=n.depth*w*w*(.85+.3*Math.sin(M*2.1));f[p]=[Ju(i[p][0]+o[p][0]*b),Ju(i[p][1]+o[p][1]*b)],m[p]=M+y}let E=new Path2D;f.forEach((p,x)=>x?E.lineTo(p[0],p[1]):E.moveTo(p[0],p[1])),E.closePath();let g=h.map(p=>{let x=l;for(;x<a&&c[x-l]<p;)x++;return{p:f[x],n:o[x]}});return{pts:f,inward:o,i0:l,i1:a,scal:m,path:E,endPts:g}}var Ju=n=>Math.round(n*100)/100;function K8(){let n=e9,e=n/512,t=document.createElement("canvas");t.width=t.height=n;let i=t.getContext("2d");i.scale(e,e),i.fillStyle="#000",i.fillRect(0,0,512,512);let r=xt(11),s=Ku(xr,r),o=Ku(W5,r),l=[[s,xr],[o,W5]];i.lineCap="round",i.lineJoin="round";let a=m=>{for(let E=m.i0;E<=m.i1;E++){let g=m.pts[E],p=m.inward[E],x=m.scal[E]-Math.floor(m.scal[E]),M=x>.2&&x<.8,y=1.5+r()*1.3,w=(r()-.5)*.5,b=-p[0]+w*p[1],v=-p[1]-w*p[0];i.lineWidth=.55+r()*.35,i.strokeStyle=M?"rgba(120,0,150,1)":"rgba(95,255,0,1)",i.beginPath(),i.moveTo(g[0]-b*.4,g[1]-v*.4),i.lineTo(g[0]+b*y,g[1]+v*y),i.stroke()}},c=(m,E,g,p,x,M=1)=>{for(let w=0;w<26;w++){let b=w/26,v=(w+1)/26,Q=A=>{let C=1-A;return[C*C*m[0]+2*C*A*E[0]+A*A*g[0],C*C*m[1]+2*C*A*E[1]+A*A*g[1]]},_=Q(b),T=Q(v);i.lineWidth=p+(x-p)*b,i.strokeStyle=`rgba(0,255,0,${M})`,i.beginPath(),i.moveTo(_[0],_[1]),i.lineTo(T[0],T[1]),i.stroke()}},u=(m,E,g)=>{i.lineWidth=E,i.strokeStyle=`rgba(0,255,0,${g})`,i.beginPath(),m.forEach((p,x)=>x?i.lineTo(p[0],p[1]):i.moveTo(p[0],p[1])),i.stroke()};for(let[m,E]of[[o,W5],[s,xr]]){i.globalCompositeOperation="source-over",i.fillStyle="rgb(255,0,0)",i.fill(m.path),i.globalCompositeOperation="lighter",a(m),i.save(),i.clip(m.path);let g=i.createRadialGradient(40,252,0,40,252,96);g.addColorStop(0,"rgba(0,150,0,1)"),g.addColorStop(1,"rgba(0,0,0,0)"),i.fillStyle=g,i.fillRect(0,160,140,200);for(let w=0;w<150;w++){let b=(r()-.5)*2.4,v=6+r()*30,Q=8+r()*22;i.lineWidth=.35+r()*.3,i.strokeStyle=`rgba(0,${60+r()*80|0},0,1)`,i.beginPath(),i.moveTo(40+Math.cos(b)*v,252+Math.sin(b)*v),i.lineTo(40+Math.cos(b)*(v+Q),252+Math.sin(b)*(v+Q)),i.stroke()}let p=E.cell;u(p.concat([p[0]]),1.25,.95),c([40,E===xr?248:260],X5([40,250],p[0],.5),p[0],1.7,1.25),c([40,E===xr?251:262],X5([40,256],p[p.length-1],.55),p[p.length-1],1.6,1.2),m.endPts.forEach((w,b)=>{let v=$8(E.origins,b/(m.endPts.length-1)),Q=X5(v,w.p,.5),_=(b-(m.endPts.length-1)/2)*1.6,T=[Q[0]-w.n[1]*_*.6,Q[1]+w.n[0]*_*.6];c(v,T,[w.p[0]-w.n[0]*.5,w.p[1]-w.n[1]*.5],1.25,.5)});let x=E===xr?[276,176,4.6,2.2,-.75]:[226,322,3.4,1.8,.9];i.fillStyle="rgba(0,200,0,1)",i.beginPath(),i.ellipse(x[0],x[1],x[2],x[3],x[4],0,Math.PI*2),i.fill();let M=m.pts.slice(m.i0,m.i1+1);u(M,11,.5);let y=M.map((w,b)=>{let v=m.inward[m.i0+b];return[w[0]+v[0]*12.5,w[1]+v[1]*12.5]});u(y,1.1,.75);for(let w=0;w<E.veins-1;w++){let b=-1,v=9;for(let I=m.i0;I<=m.i1;I++){let H=Math.abs(m.scal[I]-(w+.5));H<v&&(v=H,b=I)}if(b<0)continue;let Q=m.pts[b],_=m.inward[b],T=Q[0]+_[0]*8.6,A=Q[1]+_[1]*8.6,C=E===xr?2.2:3,se=i.createRadialGradient(T,A,0,T,A,C*1.8);if(se.addColorStop(0,"rgba(0,0,255,1)"),se.addColorStop(.45,"rgba(0,0,150,1)"),se.addColorStop(1,"rgba(0,0,0,0)"),i.fillStyle=se,i.save(),i.translate(T,A),i.rotate(Math.atan2(_[1],_[0])+Math.PI/2),i.scale(1.6,.8),i.translate(-T,-A),i.fillRect(T-C*2,A-C*2,C*4,C*4),i.restore(),E===xr&&w<3){let I=Q[0]+_[0]*(24+w*2),H=Q[1]+_[1]*(24+w*2),ie=i.createRadialGradient(I,H,0,I,H,4.2);ie.addColorStop(0,"rgba(0,0,170,1)"),ie.addColorStop(1,"rgba(0,0,0,0)"),i.fillStyle=ie,i.fillRect(I-5,H-5,10,10)}}for(let w=0;w<560;w++){let b=r()*Math.PI*2,v=80+Math.pow(r(),.42)*400,Q=36+Math.cos(b)*v,_=252+Math.sin(b)*v,T=r()<.04?1.4+r()*1.2:.35+r()*.7,A=i.createRadialGradient(Q,_,0,Q,_,T*2.2);A.addColorStop(0,`rgba(0,0,255,${.35+r()*.45})`),A.addColorStop(1,"rgba(0,0,0,0)"),i.fillStyle=A,i.fillRect(Q-T*2.2,_-T*2.2,T*4.4,T*4.4)}i.restore(),E===W5&&(i.save(),i.clip(o.path),c([40,262],[96,370],[190,460],1.3,.5,.9),c([40,264],[60,336],[104,410],.9,.4,.7),i.restore())}i.save(),i.clip(o.path);let d=s.pts.slice(192,276);i.lineWidth=4.5,i.strokeStyle="rgba(0,70,0,1)",i.beginPath(),d.forEach((m,E)=>E?i.lineTo(m[0],m[1]+1.6):i.moveTo(m[0],m[1]+1.6)),i.stroke(),i.lineWidth=.9,i.strokeStyle="rgba(0,170,0,1)",i.beginPath(),d.forEach((m,E)=>E?i.lineTo(m[0],m[1]):i.moveTo(m[0],m[1])),i.stroke(),i.restore();let h=[];for(let m=4;m<94;m++){let E=s.pts[m],g=s.inward[m];h.push([E[0]+g[0]*2.2,E[1]+g[1]*2.2])}i.save(),i.clip(s.path);for(let m=1;m<h.length;m++)i.lineWidth=2.1-1.4*(m/h.length),i.strokeStyle="rgba(0,255,0,1)",i.beginPath(),i.moveTo(h[m-1][0],h[m-1][1]),i.lineTo(h[m][0],h[m][1]),i.stroke();c([42,245],[150,150],[330,74],1.4,.55,.9),c([44,252],[210,268],[384,258],1.3,.5,.85),i.restore();let f=new Q0(t);return f.colorSpace=q0,f.anisotropy=8,f.generateMipmaps=!0,f.minFilter=X0,f}var J8=`
uniform float uFlap, uSide, uFlex, uHind, uTwist, uTime;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
void main(){
  vUv = uv;
  vec3 p = position;
  float reach = clamp(p.x / 0.9, 0.0, 1.0);
  // spanwise bend: the tips trail the stroke
  p.y += uFlex * reach * reach * 0.22;
  p.y += sin(p.z * 6.0 + uFlex * 3.0) * 0.01 * reach;
  // a gentle camber, so the membrane catches the moon unevenly
  p.y += 0.02 * (1.0 - min(p.z * p.z * 4.84, 1.0)) * reach;
  // the forewing tips lift slightly at the end of the arc
  float fwt = smoothstep(0.0, 0.12, position.z);
  p.y += 0.04 * reach * reach * reach * fwt;
  // chordwise twist: the trailing edge lags behind the leading edge
  float tw = uTwist * reach;
  p.y += p.z * tw;
  // the hindwing follows the forewing a beat late
  float hw = smoothstep(-0.03, -0.11, position.z);
  float a = uHind * hw;
  float ca = cos(a), sa = sin(a);
  p.xy = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
  // a faint flutter along the hind margin
  p.y += sin(uTime * 23.0 + p.x * 9.0) * 0.0035 * hw * reach;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  vec3 n = vec3(-uFlex * reach * 0.44 - 0.133 * reach * reach * fwt, 1.0, -tw + 0.1936 * reach * position.z);
  n.xy = vec2(n.x * ca - n.y * sa, n.x * sa + n.y * ca);
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,j8=`
${Jt}
${St}
${vr}
uniform sampler2D tWing;
uniform float uTime, uMat, uAlpha, uFlow, uFlowAmt, uBloom;
uniform vec3 uLight;
// \u7FFC\u7DE3\u9ED1 \xB7 \u7FFC\u6839\u85CD \xB7 \u6DF1\u9237\u85CD \xB7 \u5BF6\u77F3\u85CD \xB7 \u51B0\u6676\u85CD \xB7 \u900F\u5149\u85CD
uniform vec3 uC0, uC1, uC2, uC3, uC4, uC5;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
void main(){
  vec4 w = texture2D(tWing, vUv);
  float cov = w.r;
  float e = 2.2 / ${e9}.0;
  vec4 x1 = texture2D(tWing, vUv + vec2(e, 0.0)), x0 = texture2D(tWing, vUv - vec2(e, 0.0));
  vec4 y1 = texture2D(tWing, vUv + vec2(0.0, e)), y0 = texture2D(tWing, vUv - vec2(0.0, e));
  float rim = clamp(length(vec2(x1.r - x0.r, y1.r - y0.r)) * 1.3, 0.0, 1.0);
  if (cov < 0.004 && rim < 0.01) discard;
  float veins = w.g, scales = w.b;
  // the veins stand slightly proud of the membrane
  float vedge = clamp(length(vec2(x1.g - x0.g, y1.g - y0.g)) * 1.1, 0.0, 1.0);

  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float NV = dot(N, V);
  if (NV < 0.0) { N = -N; NV = -NV; }
  float ndv = min(NV, 1.0);
  float NL = dot(N, uLight);
  float front = max(NL, 0.0);
  float back = max(-NL, 0.0);
  vec3 H = normalize(uLight + V);
  float nh = max(dot(N, H), 0.0);

  // radial coordinate from the wing root: velvet root \u2192 sapphire \u2192 icy tips
  vec2 rq = vUv - vec2(0.0703, 0.5078);
  vec2 q = rq * vec2(1.0, 1.08);
  float d = clamp(length(q) / 0.9, 0.0, 1.0);
  // layered blues: midnight velvet root, deep cobalt, a sapphire field, then icy, translucent tips
  vec3 c = mix(uC0, uC1, smoothstep(0.0, 0.1, d));
  c = mix(c, uC2, smoothstep(0.07, 0.3, d));
  c = mix(c, uC3, smoothstep(0.27, 0.54, d));
  c = mix(c, mix(uC3, uC4, 0.45), smoothstep(0.6, 0.94, d));
  c *= mix(0.55, 1.0, smoothstep(0.0, 0.3, d));
  // structural colour (not a fixed texture): face-on sapphire, edge-on ice blue
  vec3 film = thinFilm(ndv, 0.8 + d * 0.55);
  c = mix(c, c * (0.55 + 1.0 * film), 0.4 * smoothstep(0.08, 0.4, ndv));
  float field = smoothstep(0.2, 0.5, d) * (1.0 - smoothstep(0.78, 0.96, d));
  c = mix(c, uC3 * 1.22 + uC4 * 0.1, pow(ndv, 4.0) * 0.28 * field * (1.0 - veins));
  c = mix(c, uC4 * 0.9, pow(1.0 - ndv, 2.2) * 0.42 * (1.0 - veins));
  c *= mix(0.78, 1.0, smoothstep(0.05, 0.45, ndv));
  // the first opening: colour blooms outward from the root, out of the dark
  float bl = 1.0 - smoothstep(uBloom * 1.3 - 0.16, uBloom * 1.3 + 0.02, d);
  c *= mix(0.16, 1.0, bl);

  // tiny overlapping scales laid in rows that fan out from the root (faded before they can shimmer)
  float rr = length(rq) * 300.0;
  float ang = atan(rq.y, max(rq.x, 1e-4)) * 190.0;
  float row = floor(rr);
  vec2 sp = vec2(fract(ang + 0.5 * mod(row, 2.0)), fract(rr));
  float scl = smoothstep(0.55, 0.12, length((sp - vec2(0.5, 0.42)) * vec2(1.0, 1.3)));
  float sVis = 1.0 - smoothstep(0.3, 0.75, fwidth(rr) + fwidth(ang));
  float mottle = vnoise(vUv * 38.0) * 0.6 + vnoise(vUv * 110.0) * 0.4;
  c *= 0.86 + 0.22 * mottle;
  c *= 1.0 + (scl - 0.45) * 0.3 * sVis;
  float gal = vnoise(vUv * 14.0 + uTime * 0.05) * vnoise(vUv * 31.0 - uTime * 0.03);
  c += uC4 * smoothstep(0.25, 0.6, gal) * 0.1;
  // fine midnight veins; lit from behind they read like stained glass
  c = mix(c, uC0 * 0.6 + uC1 * 0.55, veins * 0.9);

  float thin = mix(0.8, 1.7, d);
  // backlit, the wing sinks into midnight blue; only the thin tips let a little light through
  vec3 trans = mix(uC1, uC2, 0.6) * 0.75 + uC5 * smoothstep(0.68, 1.0, d) * 0.22;
  vec3 lit = c * (0.34 + 0.6 * front) + trans * back * thin * (1.0 - veins * 0.85);
  lit += cAzGlow * pow(nh, 36.0) * 0.42 * (1.0 - veins);
  lit += mix(uC4, uC5, 0.5) * vedge * (0.12 + 0.3 * front) * 0.6;
  lit += uC4 * rim * 0.5;
  // moonlight running outward along the veins
  float flow = smoothstep(0.14, 0.0, abs(d - (uFlow * 1.2 - 0.1)));
  lit += mix(uC4, uC5, 0.6) * (veins * 0.9 + vedge * 0.6) * flow * uFlowAmt * 1.4;
  float tw = 0.5 + 0.5 * sin(uTime * 4.0 + vUv.x * 60.0 + vUv.y * 41.0);
  lit += mix(uC4, uC5, 0.5) * scales * (0.3 + 0.65 * tw) * mix(0.3, 1.0, bl);
  // single scales that catch the moon and glint like cut sapphire
  vec2 gc = floor(vUv * 420.0);
  float gh = hash21(gc);
  float gVis = 1.0 - smoothstep(0.6, 1.4, fwidth(vUv.x * 420.0) + fwidth(vUv.y * 420.0));
  float glint = step(0.986, gh) * pow(nh, 12.0) * (0.45 + 0.55 * sin(uTime * 2.6 + gh * 90.0)) * gVis;
  lit += mix(uC5, cCrystal, 0.4) * glint * (1.0 - veins) * 0.9 * bl;

  float alpha = cov * mix(0.95, 0.5, smoothstep(0.6, 1.0, d));
  alpha = max(alpha, rim * 0.65);

  // materialise from light: a dissolve front that burns in azure
  float n = 0.5 + 0.34 * snoise(vec3(vUv * 6.0, 1.7)) + 0.12 * snoise(vec3(vUv * 17.0, 4.1));
  n = mix(n, d, 0.66);
  float front2 = uMat * 1.25 - 0.12;
  float vis = smoothstep(front2 - 0.02, front2 - 0.1, n);
  float edge = smoothstep(0.06, 0.0, abs(n - front2 + 0.06)) * step(0.001, uMat) * (1.0 - step(0.999, uMat));
  lit = lit * vis + mix(uC4, uC5, 0.4) * edge * 1.5 * cov;
  alpha = alpha * vis + edge * cov;
  gl_FragColor = vec4(lit, clamp(alpha * uAlpha, 0.0, 1.0));
}
`,Z2=`
varying vec3 vN;
varying vec3 vW;
varying vec3 vO;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vO = position;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,Y2=`
${Jt}
${St}
uniform float uAlpha, uEye, uOScale, uRings;
uniform vec3 uLight;
varying vec3 vN;
varying vec3 vW;
varying vec3 vO;
void main(){
  vec3 o = vO * uOScale;
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float ndv = abs(dot(N, V));
  float f = pow(max(1.0 - ndv, 0.0), 2.0);
  if (uEye > 0.5) {
    // compound eye: dark glass with one sharp point of moonlight
    vec3 H = normalize(uLight + V);
    float sp = pow(max(dot(N, H), 0.0), 80.0);
    float facet = vnoise(o.xy * 40.0 + o.z * 17.0);
    vec3 col = cAzNight * 0.8 + cAzDeep * (0.4 + 0.35 * facet) * (0.4 + f) + cCrystal * sp * 0.85 + cAzIce * f * 0.22;
    gl_FragColor = vec4(col, uAlpha);
    return;
  }
  // velvet: fine hairs catch the moon at the silhouette
  float hair = vnoise(o.xy * 46.0 + o.z * 19.0) * 0.6 + vnoise(o.yz * 83.0) * 0.4;
  float fur = f * (0.5 + 0.9 * hair);
  vec3 col = cAzDeep * 0.85 + cAzCobalt * 0.32 + cAzSapphire * fur * 0.55 + cSilver * pow(f, 1.6) * 0.55 * (0.55 + 0.6 * hair);
  col *= 0.8 + 0.25 * max(dot(N, uLight), 0.0);
  // the abdomen's segments: fine darker rings with a sheen on each
  float seg = abs(cos(vO.z * 330.0));
  col *= 1.0 - uRings * (0.34 * smoothstep(0.84, 1.0, seg) - 0.08 * smoothstep(0.2, 0.0, seg));
  gl_FragColor = vec4(col, (0.9 + f * 0.1) * uAlpha);
}
`,em=`
attribute float aT;
varying float vT;
void main(){
  vT = aT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,tm=`
${Jt}
uniform float uAlpha;
varying float vT;
void main(){
  float a = pow(max(1.0 - vT, 0.0), 1.6) * smoothstep(0.0, 0.04, vT);
  vec3 col = mix(mix(cAzIce, cAzGlow, 0.3), cAzSapphire, vT * 0.8);
  gl_FragColor = vec4(col * a * uAlpha * 1.15, 1.0);
}
`,Ai=42,nm=(n,e,t,i,r)=>He(n,e,r)*(1-He(t,i,r)),ju=null;function q5(){let n=ju||(ju=K8()),e=new ot,t=.3,i=new rt(1,1,32,32);i.translate(.5-36/512,-(.5-252/512),0),i.rotateX(Math.PI/2);let r=V=>new Ve(V),s={uTime:{value:0},uMat:{value:1},uAlpha:{value:1},uFlow:{value:1},uFlowAmt:{value:0},uBloom:{value:1},uC0:{value:r("#030919")},uC1:{value:r("#081A42")},uC2:{value:r("#1646A8")},uC3:{value:r("#2474DF")},uC4:{value:r("#64AFF5")},uC5:{value:r("#B9DDFF")}},o=V=>{let G=new Ye({uniforms:{...Vt,...s,tWing:{value:n},uFlap:{value:0},uSide:{value:V},uFlex:{value:0},uHind:{value:0},uTwist:{value:0},uLight:{value:Ti}},vertexShader:J8,fragmentShader:j8,transparent:!0,depthWrite:!1,side:mt}),j=new ot,le=new Ae(i,G);return le.scale.set(V*t,t,t),le.frustumCulled=!1,j.add(le),e.add(j),{pivot:j,mesh:le,mat:G}},l=o(1),a=o(-1),c={...Vt,uAlpha:{value:1},uEye:{value:0},uLight:{value:Ti},uOScale:{value:1},uRings:{value:0}},u=new Ye({uniforms:c,vertexShader:Z2,fragmentShader:Y2,transparent:!0,depthWrite:!1}),d=new Ye({uniforms:{...c,uEye:{value:1}},vertexShader:Z2,fragmentShader:Y2,transparent:!0,depthWrite:!1}),h=new Kt(1,20,14),f=(V,G,j,le,Y,Ne,Ue)=>{let ye=new Ae(h,V);return ye.scale.set(G,j,le),ye.position.set(Y,Ne,Ue),e.add(ye),ye};f(u,.0142,.0132,.027,0,.002,.03);let m=[[1e-4,0],[.0068,.0018],[.0096,.007],[.0103,.017],[.01,.029],[.0092,.043],[.0079,.057],[.006,.069],[.0036,.0765],[1e-4,.0795]].map(([V,G])=>new De(V,G)),E=new gn(m,28);E.rotateX(-Math.PI/2),E.translate(0,-.0012,.009);let g=new Ye({uniforms:{...c,uOScale:{value:95},uRings:{value:1}},vertexShader:Z2,fragmentShader:Y2,transparent:!0,depthWrite:!1}),p=new Ae(E,g);p.scale.set(1,.93,1),e.add(p),f(u,.0104,.0102,.0106,0,.003,.061),f(d,.0056,.0056,.0056,.0077,.0036,.0645),f(d,.0056,.0056,.0056,-.0077,.0036,.0645);for(let V of[-1,1]){let G=f(u,.0016,.0016,.0058,V*.0022,-.003,.0715);G.rotation.x=.5}let x=new ot;x.position.set(0,.008,.068),e.add(x);let M=new ct,y=[],w=[];for(let V of[-1,1]){let G=Ne=>[V*(.0045+Ne*.038),Ne*.028+Math.sin(Ne*2.6)*.008,Ne*.08];for(let Ne=0;Ne<14;Ne++)y.push(...G(Ne/14),...G((Ne+1)/14));let j=new R(...G(1)),le=new R(...G(.92)),Y=new Ae(h,u);Y.scale.set(.0026,.0026,.0064),Y.position.copy(j),x.add(Y),Y.lookAt(j.clone().add(j.clone().sub(le)).add(x.position)),w.push(j.x,j.y,j.z)}M.setAttribute("position",new st(y,3));let b=new Vi({color:Vt.cMSilver.value,transparent:!0,opacity:.7,blending:Lt,depthWrite:!1});x.add(new Yn(M,b));let v=new ct;v.setAttribute("position",new st(w,3));let Q=new Rs({color:Vt.cAzGlow.value,size:2.4,sizeAttenuation:!1,transparent:!0,opacity:.8,blending:Lt,depthWrite:!1}),_=new d0(v,Q);x.add(_);let T=[[.045,.012,.027],[.031,0,-.004],[.017,-.012,-.03]],A=new Float32Array(72);function C(V){let G=0;for(let j of[-1,1])for(let[le,Y,Ne]of T){let Ue=[j*.006,-.011,le],ye=[j*(.012+.013*V),-.016-.005*V,le+Y*(.4+.6*V)-.012*(1-V)],U=[j*(.014+.017*V),-.02-.021*V,le+Ne*(.3+.7*V)-.03*(1-V)];for(let fe of[Ue,ye,ye,U])A[G++]=fe[0],A[G++]=fe[1],A[G++]=fe[2]}}C(1);let se=new ct;se.setAttribute("position",new ut(A,3).setUsage(T0));let I=new Vi({color:Vt.cAzCobalt.value,transparent:!0,opacity:.8,depthWrite:!1});e.add(new Yn(se,I));let H=[0,1].map(()=>{let V=new ct,G=new Float32Array(Ai*2*3),j=new Float32Array(Ai*2);for(let ye=0;ye<Ai;ye++)j[ye*2]=j[ye*2+1]=ye/(Ai-1);let le=[];for(let ye=0;ye<Ai-1;ye++){let U=ye*2;le.push(U,U+1,U+2,U+1,U+3,U+2)}V.setIndex(le),V.setAttribute("position",new ut(G,3).setUsage(T0)),V.setAttribute("aT",new ut(j,1));let Y=new Ye({uniforms:{...Vt,uAlpha:{value:1}},vertexShader:em,fragmentShader:tm,transparent:!0,depthWrite:!1,side:mt,blending:Lt}),Ne=new Ae(V,Y);Ne.frustumCulled=!1;let Ue=Array.from({length:Ai},()=>new R);return{mesh:Ne,geo:V,pos:G,hist:Ue,mat:Y,init:!1}}),ie=new ot;ie.add(e,H[0].mesh,H[1].mesh);let k=0,X=[0,0,0],ne=[0,0,0],pe=new R,xe=new R,Fe=new R,ze=new R,Pe=[new R,new R],ue=new R,me=new R,W=0,O=-1,P=0,B=0,oe=0,J=0,ce=!1,L=1,ee=0,re=-1,N=null,te=null;function he(V,G,j,le){for((!V.init||V.hist[0].distanceToSquared(G)>.35*.35)&&(V.hist.forEach(Y=>Y.copy(G)),V.init=!0,V.acc=0),V.acc=(V.acc||0)+le;V.acc>.011;){V.acc-=.011;for(let Y=Ai-1;Y>1;Y--)V.hist[Y].copy(V.hist[Y-1]);V.hist[1].copy(V.hist[0])}V.hist[0].copy(G);for(let Y=0;Y<Ai;Y++){let Ne=V.hist[Math.max(0,Y-1)],Ue=V.hist[Math.min(Ai-1,Y+1)];ue.subVectors(Ne,Ue),me.subVectors(j.position,V.hist[Y]),ue.cross(me).normalize();let ye=.0022*(1-Y/Ai)+5e-4,U=V.hist[Y];V.pos.set([U.x+ue.x*ye,U.y+ue.y*ye,U.z+ue.z*ye,U.x-ue.x*ye,U.y-ue.y*ye,U.z-ue.z*ye],Y*6)}V.geo.attributes.position.needsUpdate=!0}return{object:ie,group:e,tips:Pe,position:pe,reset(){H.forEach(V=>V.init=!1),O=-1},setFlow(V,G=-1){ee=V,re=G},setPath(V){N=V,O=-1,H.forEach(G=>G.init=!1)},setEmerge(V){te=V},setColors(V){V.forEach((G,j)=>{s["uC"+j]&&s["uC"+j].value.set(G)})},setLight(V){l.mat.uniforms.uLight.value=V,a.mat.uniforms.uLight.value=V,c.uLight.value=V},setCloseup(V){ce=!!V,H.forEach(G=>G.mesh.visible=!ce),_.visible=!ce},update(V,G,j,le,Y=1){N?(N(0,X),N(.08,ne)):(Si(V,X),Si(V+.08,ne)),pe.set(X[0],X[1],X[2]),xe.set(ne[0]-X[0],ne[1]-X[1],ne[2]-X[2]).divideScalar(.08);let Ne=xe.length(),Ue=te??I0.emerge(V),ye=V>2.9;if(ie.visible=ye&&Y>.001,!ie.visible)return;e.position.copy(pe);let U=pe.clone(),fe=xe.clone();fe.y*=.35,fe.length()>.12?U.add(fe.normalize()):U.z-=1,e.up.set(0,1,0),e.lookAt(U);let be=Ne>.1?Rt((xe.x*Fe.z-xe.z*Fe.x)*.5,-1,1):0;W+=(be*.6-W)*Math.min(1,j*3),Fe.copy(xe),e.rotateZ(-W),e.rotateX(-Rt(xe.y*.12,-.35,.35));let de=N?1:He(3.9,4.6,V),D=1.05+1.45*de*(.75+.25*Math.sin(G*.9));k+=j*Math.PI*2*D;let S=.55+.45*He(-.2,.6,Math.sin(G*.55)),$=.55+.72*S*Math.sin(k);$=p0.lerp(1.42,$,N?He(.1,.9,Ue):He(3.3,4.4,V)),(O<0||Math.abs(V-O)>.5)&&(P=$,B=0,oe=$,J=0),O=V,B+=(220*($-P)-22*B)*j,P+=B*j,J+=(150*(P-oe)-17*J)*j,oe+=J*j;let ke=Rt(W*.2,-.12,.12);l.pivot.rotation.z=P+ke,a.pivot.rotation.z=-(P-ke),x.rotation.x=.06*Math.sin(G*1.9)-.05*B*.02-.1*de*S,x.rotation.y=.035*Math.sin(G*1.3+1.1)-W*.08;let Le=Rt(1.25-Ne*.55,0,1)*.6+(pe.y<.6?.6:0);L+=(Rt(Le,0,1)-L)*Math.min(1,j*3),C(L),se.attributes.position.needsUpdate=!0;let z=-B*.035,q=Rt(oe-P,-.26,.26),ve=Rt(B*.016,-.18,.18);for(let ge of[l,a]){let Z=ge.mat.uniforms;Z.uFlex.value=z,Z.uHind.value=q,Z.uTwist.value=ve}s.uTime.value=G,s.uMat.value=Ue,s.uFlow.value=ee>0&&re>=0?re:He(3.15,4.35,V),s.uFlowAmt.value=Math.max(N?0:nm(3.1,3.4,4.2,4.7,V),ee),s.uBloom.value=N?He(.15,.85,Ue):V<2.9?1:He(3.3,4.6,V),s.uAlpha.value=Y*(.35+.65*Ue),c.uAlpha.value=Y*Ue,g.uniforms.uAlpha.value=Y*Ue,d.uniforms.uAlpha.value=Y*Ue,b.opacity=.7*Y*Ue,I.opacity=.8*Y*Ue,Q.opacity=.8*Y*Ue,e.updateMatrixWorld(!0);let K=.3;ze.set(.86*Math.cos(P),.86*Math.sin(P),.33).multiplyScalar(K),Pe[0].copy(ze).applyMatrix4(e.matrixWorld),ze.set(-.86*Math.cos(P),.86*Math.sin(P),.33).multiplyScalar(K),Pe[1].copy(ze).applyMatrix4(e.matrixWorld);let Te=Y*He(4.7,5.4,V)*(ce?0:1);H.forEach((ge,Z)=>{he(ge,Pe[Z],le,j),ge.mat.uniforms.uAlpha.value=Te,ge.mesh.visible=Te>.001})}}}var im=`
vec3 petalPoint(float u, float v, float b, float az, float L, float W, float whorl, float seed){
  v = clamp(v, 0.0, 1.0);
  float outer = 1.0 - whorl;
  float phi0 = mix(0.10, mix(0.55, 0.92, outer), b);
  float k = mix(-0.42, mix(1.45, 2.3, outer), pow(b, 1.2));
  float len = L * mix(0.52, 1.0, b);
  float hw = W * mix(0.36, 1.0, b) * pow(max(sin(3.14159 * pow(v, 0.8)), 0.0), 0.9) * (1.0 - 0.18 * v);
  float r, y;
  if (abs(k) < 1e-3){ r = len * v * sin(phi0); y = len * v * cos(phi0); }
  else { r = len * (cos(phi0) - cos(phi0 + k * v)) / k; y = len * (sin(phi0 + k * v) - sin(phi0)) / k; }
  float th = phi0 + k * v;
  vec3 radial = vec3(cos(az), 0.0, sin(az));
  vec3 side = vec3(-sin(az), 0.0, cos(az));
  vec3 nrm = -cos(th) * radial + sin(th) * vec3(0.0, 1.0, 0.0);
  float x = (u - 0.5) * 2.0;
  float cup = mix(0.5, 0.26, b) * hw * x * x;
  float ruffle = 0.018 * L * sin(v * 24.0 + seed * 20.0) * pow(abs(x), 3.0) * b;
  float twist = (seed - 0.5) * 0.5 * v * b;
  vec3 s2 = normalize(side + nrm * twist);
  return radial * r + vec3(0.0, y, 0.0) + s2 * (x * hw) + nrm * (cup + ruffle);
}
`,$2=`
vec3 petalShade(vec2 uv, vec3 N, vec3 V, float bloom, float seed, float time){
  float aNdV = min(abs(dot(N, V)), 1.0);
  float fres = pow(max(1.0 - aNdV, 0.0), 2.2);
  float u = clamp(uv.x, 0.0, 1.0), v = clamp(uv.y, 0.0, 1.0);
  float across = abs(u - 0.5) * 2.0;
  float veinLines = pow(abs(cos((u - 0.5) * 3.14159 * 9.0 + sin(v * 7.0 + seed * 6.0) * 0.35)), 30.0);
  float mr = (u - 0.5) * 26.0; float midrib = exp(-mr * mr);
  float veins = (veinLines * 0.55 + midrib) * smoothstep(0.02, 0.3, v) * (1.0 - v * 0.55);
  vec3 col = mix(cAzDeep * 1.3, cAzCobalt, smoothstep(0.0, 0.55, v));
  col = mix(col, cAzSapphire, smoothstep(0.35, 0.85, v) * 0.7);
  col = mix(col, cAzIce, smoothstep(0.55, 1.0, max(v * 0.9, across)) * 0.55);
  col = mix(col, cSilver, smoothstep(0.88, 1.0, across) * 0.35);
  // luminous heart of the flower, a whisper of warmth
  col += mix(cGlow, cPearl, 0.55) * exp(-v * 8.0) * 0.55;
  // moonlight passing through the petal
  float trans = pow(max(dot(-V, normalize(vec3(0.0, 0.16, -1.0))), 0.0), 3.0);
  col *= 0.75 + trans * 0.9;
  vec3 film = thinFilm(aNdV, 0.7 + seed * 0.6);
  col = mix(col, col * film * 1.7, 0.28);
  col += mix(cAzIce, cSilver, 0.5) * fres * 0.6;
  col += cAzGlow * veins * 0.3;
  // dew drops that catch the moon
  vec2 cell = vec2(u * 4.0, v * 11.0);
  vec2 id = floor(cell);
  float h = hash21(id + seed * 17.0);
  vec2 c = vec2(0.25 + 0.5 * hash21(id + 3.1), 0.25 + 0.5 * hash21(id + 7.7));
  float dd = length((fract(cell) - c) * vec2(1.0, 0.55));
  float drop = step(0.84, h) * smoothstep(0.17, 0.05, dd);
  float glint = step(0.84, h) * smoothstep(0.05, 0.0, length(fract(cell) - c - vec2(0.04, 0.05)));
  float tw = 0.6 + 0.4 * sin(time * 3.0 + h * 40.0);
  col += cCrystal * (drop * 0.6 + glint * 3.0 * tw) * smoothstep(0.1, 0.4, v) * bloom;
  float a = 0.30 + 0.48 * fres + veins * 0.25;
  return col * a;
}
`,K2=`
uniform float uIntro, uTime, uForce;
float bloomOf(vec4 f){
  float b = clamp((uIntro - f.x) / 1.5, 0.0, 1.0);
  b = 1.0 - pow(max(1.0 - b, 0.0), 2.4);
  b = max(b, uForce);
  return b * (1.0 - f.w * 0.88);
}
float riseOf(vec4 f){
  return max(smoothstep(f.x - 1.5, f.x - 0.15, uIntro), uForce);
}
vec3 swayOf(vec4 f){
  float s = f.y * 12.0;
  return vec3(sin(uTime * 0.7 + s) * 0.05 + sin(uTime * 1.3 + s * 0.4) * 0.02, 0.0,
              cos(uTime * 0.6 + s * 0.7) * 0.04);
}
`,rm=`
${im}
${K2}
attribute vec3 aBase;
attribute vec4 aPetal;
attribute vec4 aFlower;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vBloom;
varying float vSeed;
varying float vVis;
void main(){
  float b = bloomOf(aFlower);
  float rise = riseOf(aFlower);
  float sc = aFlower.z;
  float u = uv.x, v = uv.y;
  vec3 p  = petalPoint(u, v, b, aPetal.x, aPetal.y, aPetal.z, aPetal.w, aFlower.y);
  vec3 pu = petalPoint(u + 0.02, v, b, aPetal.x, aPetal.y, aPetal.z, aPetal.w, aFlower.y);
  vec3 pv = petalPoint(u, min(v + 0.02, 1.0), b, aPetal.x, aPetal.y, aPetal.z, aPetal.w, aFlower.y);
  vec3 n = cross(pu - p, pv - p); n = dot(n, n) > 1e-12 ? normalize(n) : vec3(0.0, 1.0, 0.0);
  vec3 sway = swayOf(aFlower);
  p += sway * p.y;
  vec3 base = aBase;
  base.y = mix(-0.42, aBase.y, rise);
  vec3 wp = base + p * sc;
  vUv = uv;
  vN = n;
  vW = wp;
  vBloom = b;
  vSeed = aFlower.y;
  vVis = rise * smoothstep(-0.3, -0.05, base.y + p.y * sc);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,sm=`
${Jt}
${St}
${vr}
${$2}
uniform float uTime, uAlpha;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vBloom;
varying float vSeed;
varying float vVis;
void main(){
  if (vVis < 0.003) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 col = petalShade(vUv, normalize(vN), V, vBloom, vSeed, uTime);
  float e = smoothstep(1.0, 0.8, abs(vUv.x - 0.5) * 2.0);
  col *= 0.75 + 0.25 * e;
  gl_FragColor = vec4(col * vVis * uAlpha * (0.55 + 0.45 * vBloom), 1.0);
}
`,om=`
${K2}
attribute vec3 aBase;
attribute vec4 aFlower;
attribute vec2 aKind; // x: 0 heart / 1 anther, y: index
uniform float uScale;
varying float vA;
varying float vKind;
void main(){
  float b = bloomOf(aFlower);
  float rise = riseOf(aFlower);
  float sc = aFlower.z;
  vec3 base = aBase; base.y = mix(-0.42, aBase.y, rise);
  vec3 sway = swayOf(aFlower);
  vec3 p;
  float size;
  if (aKind.x < 0.5){
    p = vec3(0.0, 0.05, 0.0);
    size = 0.42 * sc * (0.35 + 0.65 * b);
    vA = (0.25 + 0.75 * b) * rise;
  } else {
    float az = aKind.y * 1.0472 + aFlower.y * 6.2831;
    p = vec3(cos(az) * 0.095 * b, 0.07 + 0.13 * b, sin(az) * 0.095 * b);
    size = 0.045 * sc;
    vA = b * rise;
  }
  p += sway * p.y;
  vec3 wp = base + p * sc;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(size * uScale / max(0.1, -mv.z), 1.0, 160.0);
  vKind = aKind.x;
}
`,am=`
${Jt}
uniform float uAlpha;
varying float vA;
varying float vKind;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  vec3 col;
  float a;
  if (vKind < 0.5){
    a = exp(-r * 4.5) * 0.32 + exp(-r * 30.0) * 0.35;
    col = mix(cAzIce, cPearl, 0.4);
  } else {
    a = exp(-r * 6.0) * 0.45 + exp(-r * 30.0) * 0.9;
    col = mix(cPearl, cAzGlow, 0.35);
  }
  gl_FragColor = vec4(col * a * vA * uAlpha, 1.0);
}
`,lm=`
${K2}
attribute vec3 aBase;
attribute vec4 aFlower;
attribute vec3 aSeg; // x: 0 stem / 1 filament, y: index, z: end 0/1
varying float vA;
varying float vEnd;
varying float vKind;
void main(){
  float b = bloomOf(aFlower);
  float rise = riseOf(aFlower);
  float sc = aFlower.z;
  vec3 base = aBase; base.y = mix(-0.42, aBase.y, rise);
  vec3 sway = swayOf(aFlower);
  vec3 wp;
  if (aSeg.x < 0.5){
    vec3 bottom = vec3(aBase.x + sin(aFlower.y * 40.0) * 0.06, -0.55, aBase.z + cos(aFlower.y * 40.0) * 0.06);
    wp = mix(bottom, base, aSeg.z);
    vA = 0.5 * rise;
  } else {
    float az = aSeg.y * 1.0472 + aFlower.y * 6.2831;
    vec3 tip = vec3(cos(az) * 0.095 * b, 0.07 + 0.13 * b, sin(az) * 0.095 * b);
    vec3 p = mix(vec3(0.0, 0.03, 0.0), tip, aSeg.z);
    p += sway * p.y;
    wp = base + p * sc;
    vA = 0.7 * b * rise;
  }
  vEnd = aSeg.z;
  vKind = aSeg.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,cm=`
${Jt}
uniform float uAlpha;
varying float vA;
varying float vEnd;
varying float vKind;
void main(){
  vec3 col = vKind < 0.5 ? mix(cIndigo, cGlow, vEnd) * (0.15 + 0.6 * vEnd) : mix(cGlow, cPearl, vEnd) * 0.9;
  gl_FragColor = vec4(col * vA * uAlpha, 1.0);
}
`;function um(n){let e=xt(23),t=[],i=0;for(;t.length<n&&i<4e4;){i++;let o=14.5-Math.pow(e(),1.3)*112,a=5.5+Math.max(0,8-o)/100*13,c=(e()*2-1)*a*(.35+.65*Math.sqrt(e()));if(Math.abs(c)<1.05&&o>-62||o>12.5&&Math.abs(c)<3)continue;let u=!0;for(let d of t){let h=d.x-c,f=d.z-o;if(h*h+f*f<1.6*1.6){u=!1;break}}u&&t.push({x:c,z:o,y:.16+e()*.26,s:.8+e()*.45,seed:e(),bud:e()<.14?1:0,rot:e()*Math.PI*2})}let r=[0,0,0],s=[];for(let o=5.4;o<=10.5;o+=.05)Si(o,r),s.push([o,r[0],r[2]]);for(let o of t){let l=1e9,a=7;for(let[u,d,h]of s){let f=Math.hypot(o.x-d,o.z-h);f<l&&(l=f,a=u)}let c;o.z>-8?c=l<5?a-.55+l*.1+e()*.3:6.1+l*.08+e()*.7:c=8.9+(-8-o.z)*.1+Math.abs(o.x)*.04+e()*.7,o.bloom=Math.max(5.4,c)}return t}function t9(n){let e=um(n),t=e.length,i=new ot,r={...Vt,uIntro:{value:0},uTime:{value:0},uForce:{value:0},uAlpha:{value:1},uScale:{value:800}},s=new rt(1,1,6,18),o=new Yo;o.index=s.index,o.setAttribute("position",s.attributes.position),o.setAttribute("uv",s.attributes.uv);let l=t*6,a=new Float32Array(l*3),c=new Float32Array(l*4),u=new Float32Array(l*4),d=0;for(let I of e)for(let H=0;H<6;H++){let ie=H<3?0:1,k=I.rot+H%3*(Math.PI*2/3)+ie*(Math.PI/3);a.set([I.x,I.y,I.z],d*3),c.set([k,ie?.3:.34,ie?.075:.082,ie],d*4),u.set([I.bloom,I.seed,I.s,I.bud],d*4),d++}o.setAttribute("aBase",new N0(a,3)),o.setAttribute("aPetal",new N0(c,4)),o.setAttribute("aFlower",new N0(u,4)),o.instanceCount=l;let h=new Ye({uniforms:r,vertexShader:rm,fragmentShader:sm,transparent:!0,depthWrite:!1,side:mt,blending:Lt}),f=new Ae(o,h);f.frustumCulled=!1,i.add(f);let m=t*7,E=new Float32Array(m*3),g=new Float32Array(m*4),p=new Float32Array(m*2),x=new Float32Array(m*3);d=0;for(let I of e)for(let H=0;H<7;H++)E.set([I.x,I.y,I.z],d*3),x.set([I.x,I.y,I.z],d*3),g.set([I.bloom,I.seed,I.s,I.bud],d*4),p.set(H===0?[0,0]:[1,H-1],d*2),d++;let M=new ct;M.setAttribute("position",new ut(x,3)),M.setAttribute("aBase",new ut(E,3)),M.setAttribute("aFlower",new ut(g,4)),M.setAttribute("aKind",new ut(p,2));let y=new Ye({uniforms:r,vertexShader:om,fragmentShader:am,transparent:!0,depthWrite:!1,blending:Lt}),w=new d0(M,y);w.frustumCulled=!1,i.add(w);let b=t*7*2,v=new Float32Array(b*3),Q=new Float32Array(b*4),_=new Float32Array(b*3),T=new Float32Array(b*3);d=0;for(let I of e)for(let H=0;H<7;H++)for(let ie=0;ie<2;ie++)v.set([I.x,I.y,I.z],d*3),T.set([I.x,I.y,I.z],d*3),Q.set([I.bloom,I.seed,I.s,I.bud],d*4),_.set(H===0?[0,0,ie]:[1,H-1,ie],d*3),d++;let A=new ct;A.setAttribute("position",new ut(T,3)),A.setAttribute("aBase",new ut(v,3)),A.setAttribute("aFlower",new ut(Q,4)),A.setAttribute("aSeg",new ut(_,3));let C=new Ye({uniforms:r,vertexShader:lm,fragmentShader:cm,transparent:!0,depthWrite:!1,blending:Lt}),se=new Yn(A,C);return se.frustumCulled=!1,i.add(se),{group:i,flowers:e,uniforms:r,setCount(I){let H=Math.min(t,I);o.instanceCount=H*6,M.setDrawRange(0,H*7),A.setDrawRange(0,H*14)},update(I,H,ie,k){r.uIntro.value=I,r.uTime.value=H,r.uForce.value=ie,r.uScale.value=k}}}function n9(n,e){let t=Math.min(1,Math.max(0,(e-n.bloom)/1.5));return t=1-Math.pow(1-t,2.4),t*(1-n.bud*.88)}var s9=`
#define TAU 6.2831853
uniform float uTime, uPhase, uReveal, uGate, uER, uAlpha, uRestHide;
uniform vec3 uE, uEX, uEY, uEZ;

const vec3 FA[5] = vec3[5](vec3(-11.0, 3.0, -10.0), vec3(10.0, 3.6, -12.0), vec3(-8.0, 5.6, -14.0), vec3(7.0, 6.4, -15.5), vec3(-4.0, 2.8, -13.0));
const vec3 FB[5] = vec3[5](vec3(11.0, 6.0, -29.0), vec3(-10.0, 7.4, -27.0), vec3(9.0, 4.0, -26.0), vec3(-8.0, 3.4, -24.0), vec3(5.0, 8.6, -25.0));
const vec2 FR[5] = vec2[5](vec2(2.6, 1.2), vec2(2.2, 1.4), vec2(1.8, 1.7), vec2(2.4, 1.1), vec2(1.5, 2.0));
const float FW[5] = float[5](0.95, 0.78, 0.6, 0.7, 0.5);
const vec4 EB[5] = vec4[5](vec4(-0.62, 1.16, 1.07, 0.36), vec4(-0.58, 1.2, 1.21, 0.09), vec4(-0.64, 1.14, 1.0, 0.02), vec4(-0.6, 1.18, 1.14, 0.015), vec4(0.9, 0.3, 1.13, 0.012));
const float ET[5] = float[5](1.0, 1.0, 1.0, 1.0, 2.0);

vec3 freeCenter(float s, int k, float t){
  vec3 A = FA[k], B = FB[k];
  vec3 axis = normalize(B - A);
  vec3 n1 = normalize(cross(axis, vec3(0.0, 1.0, 0.0)));
  vec3 n2 = cross(n1, axis);
  float ph = float(k) * 1.2566;
  float a = s * TAU * FR[k].y + t * 0.42 + ph;
  float rad = FR[k].x * (0.75 + 0.35 * sin(s * TAU * 0.8 + t * 0.33 + ph * 1.7)) * (0.35 + 0.65 * sin(3.14159 * s));
  vec3 c = mix(A, B, s) + vec3(0.0, sin(s * 3.14159) * 1.2, 0.0);
  vec3 p = c + rad * (cos(a) * n2 + sin(a) * n1);
  p += vec3(sin(s * 9.0 + t * 0.8 + ph), sin(s * 7.0 - t * 0.6 + ph) * 1.3, cos(s * 8.0 + t * 0.7 + ph)) * 0.32;
  return p;
}
void freeState(float s, int k, float t, out vec3 p, out vec3 w, out float width){
  p = freeCenter(s, k, t);
  vec3 p2 = freeCenter(s + 0.004, k, t);
  vec3 T = normalize(p2 - p + 1e-5);
  vec3 N = normalize(cross(T, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0));
  vec3 Bn = cross(T, N);
  float tw = s * TAU * 1.3 + t * 0.9 + float(k) * 1.1;
  w = cos(tw) * N + sin(tw) * Bn;
  width = FW[k] * pow(sin(3.14159 * s), 0.45);
}
void emblemState(float s, int k, float t, out vec3 p, out vec3 w, out float width){
  vec4 e = EB[k];
  float beta = e.x, alpha = e.y, rr = e.z, ww = e.w;
  if (k == 0){ alpha = mix(alpha, 0.0, uGate); rr = mix(rr, 1.0, uGate); ww = mix(ww, 0.15, uGate); }
  if (k == 1){ alpha = mix(alpha, 0.26, uGate); rr = mix(rr, 1.08, uGate); ww = mix(ww, 0.08, uGate); beta = mix(beta, 0.0, uGate); }
  vec3 U = cos(beta) * uEX + sin(beta) * uEY;
  vec3 W0 = -sin(beta) * uEX + cos(beta) * uEY;
  vec3 V = cos(alpha) * W0 + sin(alpha) * uEZ;
  vec3 Nn = normalize(cross(U, V));
  float th = s * TAU + t * (0.05 + 0.02 * float(k));
  vec3 radial = cos(th) * U + sin(th) * V;
  p = uE + uER * rr * radial;
  float m = s * 3.14159 * ET[k] + float(k) * 0.7 + t * 0.1;
  w = cos(m) * radial + sin(m) * Nn;
  width = uER * ww;
}
void gateState(float s, int k, float t, out vec3 p, out vec3 w, out float width){
  if (k < 2){ emblemState(s, k, t, p, w, width); return; }
  if (k < 4){
    float side = (k == 2) ? -1.0 : 1.0;
    vec3 top = uE + uEY * uER * 0.97;
    p = top + uEX * side * (uER * 0.15 + s * s * 15.0 + s * 2.0)
            + uEY * (-s * uER * 1.25 + sin(s * 3.14159) * 1.8)
            - uEZ * (s * 4.0);
    p += vec3(sin(s * 6.0 + t * 0.9 + float(k)) * 0.45, sin(s * 5.0 + t * 0.7) * 0.5, cos(s * 7.0 + t * 0.8)) * s;
    float tw = s * 9.0 + t * 0.8;
    w = normalize(cos(tw) * uEZ + sin(tw) * uEY);
    width = 0.25 + 1.1 * sin(3.14159 * min(1.0, s * 1.4));
    return;
  }
  p = uE + uEY * uER * 0.1 + vec3(sin(s * 5.0 + t) * 0.9 * s, s * s * 26.0 + s * 3.0, -s * 150.0);
  float tw = s * 14.0 + t;
  w = normalize(vec3(cos(tw), sin(tw) * 0.4, 0.0));
  width = 0.3 + s * 3.0;
}
void restState(float s, int k, float t, out vec3 p, out vec3 w, out float width){
  float fk = float(k);
  float ph = fk * 1.7;
  float side = mod(fk, 2.0) < 0.5 ? -1.0 : 1.0;
  p.x = mix(-330.0, 330.0, s) * side + sin(s * 4.0 + t * 0.06 + ph) * 22.0;
  p.y = 118.0 + fk * 26.0 + sin(s * 4.2 + t * 0.09 + ph) * 26.0 + sin(s * 9.0 - t * 0.14 + ph) * 7.0;
  p.z = -360.0 - fk * 22.0 + cos(s * 3.0 + t * 0.08 + ph) * 40.0;
  float tw = s * 13.0 + t * 0.11 + ph;
  w = normalize(vec3(sin(tw * 0.5) * 0.3, cos(tw), sin(tw) * 0.8));
  width = (9.0 + 6.0 * sin(s * 3.0 + ph)) * pow(sin(3.14159 * s), 0.7);
}
void silkAt(float s, int k, float t, out vec3 p, out vec3 w, out float width){
  vec3 pA, wA, pB, wB; float dA, dB, local;
  float P = uPhase;
  if (P < 1.0){ freeState(s, k, t, pA, wA, dA); emblemState(s, k, t, pB, wB, dB); local = P; }
  else if (P < 2.0){ emblemState(s, k, t, pA, wA, dA); gateState(s, k, t, pB, wB, dB); local = P - 1.0; }
  else { gateState(s, k, t, pA, wA, dA); restState(s, k, t, pB, wB, dB); local = P - 2.0; }
  float m = smoothstep(0.0, 1.0, clamp(local * 1.55 - s * 0.45 - float(k) * 0.02, 0.0, 1.0));
  p = mix(pA, pB, m);
  vec3 d = pB - pA;
  float L = length(d);
  if (L > 1e-3){
    vec3 side = normalize(cross(d, vec3(0.0, 1.0, 0.0)) + vec3(0.0, 0.0, 1e-4));
    float arc = sin(3.14159 * m);
    p += (side * 0.12 + vec3(0.0, 0.08, 0.0)) * L * arc;
  }
  w = mix(wA, wB, m);
  float wl = length(w);
  w = wl > 1e-3 ? w / wl : wB;
  width = mix(dA, dB, m);
}
`,hm=`
${s9}
attribute float aS;
attribute float aU;
attribute float aRib;
attribute float aRnd;
varying float vS;
varying float vU;
varying float vA;
varying float vRnd;
varying float vRib;
varying float vFront;
void main(){
  int k = int(aRib + 0.5);
  float s = aS;
  vec3 p, w; float width;
  silkAt(s, k, uTime, p, w, width);
  float u = aU;
  // a few threads ripple like music waveforms
  if (fract(aRnd * 7.31) < 0.12) u += 0.12 * sin(s * 90.0 + uTime * 3.0 + aRnd * 20.0) * (1.0 - abs(aU));
  vec3 wp = p + w * width * 0.5 * u;
  float reveal = uReveal * 1.14;
  vA = smoothstep(s - 0.12, s, reveal) * uAlpha * (1.0 - uRestHide * step(0.5, mod(float(k), 2.0)));
  float fr = (reveal - s) * 22.0; vFront = exp(-fr * fr) * step(uReveal, 0.999);
  vS = s; vU = aU; vRnd = aRnd; vRib = aRib;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,dm=`
${Jt}
uniform float uTime, uRest;
varying float vS;
varying float vU;
varying float vA;
varying float vRnd;
varying float vRib;
varying float vFront;
void main(){
  if (vA < 0.002) discard;
  float edge = smoothstep(0.78, 1.0, abs(vU));
  float flow = 0.5 + 0.5 * sin(vS * 6.2831 * 3.0 - uTime * 0.6 + vRnd * 5.0) * sin(vS * 6.2831 * 1.3 + uTime * 0.25 + vRib);
  vec3 col = mix(cSilk, cSilver, 0.3 + 0.45 * flow + edge * 0.3);
  col = mix(col, mix(cGlow, cPearl, 0.35), 0.18 * sin(vS * 9.0 + vRib * 2.0 + uTime * 0.2) + 0.18);
  float spark = pow(max(0.0, sin(vS * 90.0 - uTime * 1.7 + vRnd * 60.0)), 90.0);
  col += cCrystal * spark * 2.4;
  col += cCrystal * vFront * 2.2;
  float a = (0.085 + 0.13 * edge) * (0.6 + 0.8 * vRnd) * vA * mix(1.0, 0.34, uRest);
  gl_FragColor = vec4(col * a, 1.0);
}
`,fm=`
${s9}
attribute float aS;
attribute float aU;
attribute float aRib;
varying float vS;
varying float vU;
varying float vA;
varying vec3 vT;
varying vec3 vW;
void main(){
  int k = int(aRib + 0.5);
  float s = aS;
  vec3 p, w, p2, w2; float width, width2;
  silkAt(s, k, uTime, p, w, width);
  silkAt(min(s + 0.006, 1.0), k, uTime, p2, w2, width2);
  vec3 wp = p + w * width * 0.5 * aU;
  vT = normalize(p2 - p + 1e-5);
  vW = wp;
  vS = s; vU = aU;
  vA = smoothstep(s - 0.12, s, uReveal * 1.14) * uAlpha * (1.0 - uRestHide * step(0.5, mod(float(k), 2.0)));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,pm=`
${Jt}
uniform sampler2D tSilk;
uniform vec3 uMoonDir;
uniform float uTime, uRest;
varying float vS;
varying float vU;
varying float vA;
varying vec3 vT;
varying vec3 vW;
void main(){
  if (vA < 0.002) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 H = normalize(uMoonDir + V);
  float th = dot(normalize(vT), H);
  float sinTH = sqrt(max(0.0, 1.0 - th * th));
  float spec = pow(sinTH, 120.0);
  float sheen = pow(sinTH, 10.0);
  vec4 tx = texture2D(tSilk, vec2(vS * 7.0 - uTime * 0.025, vU * 0.5 + 0.5));
  float edgeFade = smoothstep(1.0, 0.7, abs(vU));
  vec3 col = cIndigo * 0.55 + cSilk * sheen * 0.6 + cCrystal * spec * 1.3
           + cSilver * tx.r * 0.45 + cGlow * tx.g * 0.5 + cCrystal * tx.b * 1.4;
  float a = (0.022 + 0.05 * sheen + 0.12 * spec + 0.035 * (tx.r + tx.g) + 0.08 * tx.b) * vA * edgeFade * mix(1.0, 0.3, uRest);
  gl_FragColor = vec4(col * a, 1.0);
}
`;function mm(){let t=document.createElement("canvas");t.width=2048,t.height=128;let i=t.getContext("2d");i.fillStyle="#000",i.fillRect(0,0,2048,128),i.globalCompositeOperation="lighter";let r=xt(31);i.strokeStyle="rgba(255,0,0,0.75)",i.lineWidth=1.1;for(let o of[34,86]){let l=10;for(i.beginPath(),i.moveTo(l,o);l<2028;){let a=6+r()*12,c=6+r()*14,u=r()<.25?c*1.8:c;i.bezierCurveTo(l+a*.2,o-u,l+a*.8,o-u,l+a,o),i.bezierCurveTo(l+a*1.1,o+c*.4,l+a*.5,o+c*.5,l+a*.9,o),l+=a+(r()<.12?14+r()*18:0),r()<.08&&i.moveTo(l,o)}i.stroke()}for(let o=0;o<3;o++){i.strokeStyle=`rgba(0,255,0,${.35+o*.15})`,i.lineWidth=1,i.beginPath();let l=20+o*44;for(let a=0;a<=2048;a+=3){let c=.5+.5*Math.sin(a*.004+o),u=l+Math.sin(a*(.05+o*.02))*9*c+Math.sin(a*.13+o)*3*c;a===0?i.moveTo(a,u):i.lineTo(a,u)}i.stroke()}for(let o=0;o<900;o++){let l=r()*2048,a=r()*128,c=r()<.05?2:.8;i.fillStyle=`rgba(0,0,255,${.4+r()*.6})`,i.beginPath(),i.arc(l,a,c,0,Math.PI*2),i.fill()}let s=new Q0(t);return s.colorSpace=q0,s.wrapS=an,s.anisotropy=4,s}var vm=[56,48,22,22,18],yr=260;function o9(){let n=xt(5),e=new ot,t={...Vt,uTime:{value:0},uPhase:{value:0},uReveal:{value:0},uGate:{value:0},uER:{value:3},uAlpha:{value:1},uRest:{value:0},uRestHide:{value:0},uE:{value:new R},uEX:{value:new R(1,0,0)},uEY:{value:new R(0,1,0)},uEZ:{value:new R(0,0,1)},uMoonDir:{value:Ti},tSilk:{value:mm()}},i=[],r=[],s=[],o=[],l=[],a=0;vm.forEach((y,w)=>{for(let b=0;b<y;b++){let v=y===1?0:b/(y-1)*2-1,Q=n();for(let _=0;_<yr;_++)i.push(_/(yr-1)),r.push(v),s.push(w),o.push(Q),_<yr-1&&l.push(a+_,a+_+1);a+=yr}});let c=new ct;c.setAttribute("position",new st(new Float32Array(i.length*3),3)),c.setAttribute("aS",new st(i,1)),c.setAttribute("aU",new st(r,1)),c.setAttribute("aRib",new st(s,1)),c.setAttribute("aRnd",new st(o,1)),c.setIndex(l);let u=new Ye({uniforms:t,vertexShader:hm,fragmentShader:dm,transparent:!0,depthWrite:!1,blending:Lt}),d=new Yn(c,u);d.frustumCulled=!1,e.add(d);let h=[],f=[],m=[],E=[],g=[-1,-.33,.33,1];a=0;for(let y=0;y<5;y++){for(let w=0;w<yr;w++)for(let b of g)h.push(w/(yr-1)),f.push(b),m.push(y);for(let w=0;w<yr-1;w++)for(let b=0;b<g.length-1;b++){let v=a+w*g.length+b,Q=v+1,_=v+g.length,T=_+1;E.push(v,_,Q,Q,_,T)}a+=yr*g.length}let p=new ct;p.setAttribute("position",new st(new Float32Array(h.length*3),3)),p.setAttribute("aS",new st(h,1)),p.setAttribute("aU",new st(f,1)),p.setAttribute("aRib",new st(m,1)),p.setIndex(E);let x=new Ye({uniforms:t,vertexShader:fm,fragmentShader:pm,transparent:!0,depthWrite:!1,side:mt,blending:Lt}),M=new Ae(p,x);return M.frustumCulled=!1,e.add(M),{group:e,uniforms:t,update(y,w,b,v,Q){t.uTime.value=y,t.uPhase.value=w,t.uReveal.value=b,t.uGate.value=v.gate,t.uER.value=v.radius,t.uE.value.copy(v.center),t.uEX.value.copy(v.ex),t.uEY.value.copy(v.ey),t.uEZ.value.copy(v.ez),t.uAlpha.value=Q,t.uRest.value=Math.max(0,Math.min(1,w-2)),t.uRestHide.value=Math.max(0,Math.min(1,(w-2.4)/.6)),e.visible=b>.001&&Q>.001}}}var gm=[[-11,3,-10],[10,3.6,-12],[-8,5.6,-14],[7,6.4,-15.5],[-4,2.8,-13]],xm=[[11,6,-29],[-10,7.4,-27],[9,4,-26],[-8,3.4,-24],[5,8.6,-25]],i9=[[2.6,1.2],[2.2,1.4],[1.8,1.7],[2.4,1.1],[1.5,2]],J2=new R,j2=new R,r9=new R,ym=new R(0,1,0);function a9(n,e,t,i){let r=gm[e],s=xm[e];J2.set(s[0]-r[0],s[1]-r[1],s[2]-r[2]).normalize(),j2.crossVectors(J2,ym).normalize(),r9.crossVectors(j2,J2);let o=e*1.2566,l=Math.PI*2,a=n*l*i9[e][1]+t*.42+o,c=i9[e][0]*(.75+.35*Math.sin(n*l*.8+t*.33+o*1.7))*(.35+.65*Math.sin(Math.PI*n));return i.set(r[0]+(s[0]-r[0])*n,r[1]+(s[1]-r[1])*n+Math.sin(n*Math.PI)*1.2,r[2]+(s[2]-r[2])*n),i.addScaledVector(r9,c*Math.cos(a)).addScaledVector(j2,c*Math.sin(a)),i.x+=Math.sin(n*9+t*.8+o)*.32,i.y+=Math.sin(n*7-t*.6+o)*1.3*.32,i.z+=Math.cos(n*8+t*.7+o)*.32,i}var Gs=`
uniform vec3 uE, uEX, uEY, uEZ;
uniform float uER;
`,Qm=`
${Gs}
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
void main(){
  vec3 wp = uE + position * uER;
  vN = normalize(position);
  vL = position;
  vW = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,Em=`
${Jt}
${St}
${Gs}
uniform float uVis, uReveal, uTime;
varying vec3 vN;
varying vec3 vW;
varying vec3 vL;
void main(){
  vec3 V = normalize(cameraPosition - vW);
  float ndv = min(abs(dot(normalize(vN), V)), 1.0);
  float rim = pow(max(1.0 - ndv, 0.0), 6.0);
  float inner = pow(max(1.0 - ndv, 0.0), 1.6);
  // draw-on from the crown, both directions
  float ang = atan(dot(vL, uEX), dot(vL, uEY) + 1e-5);
  float rev = smoothstep(abs(ang) / 3.14159 - 0.04, abs(ang) / 3.14159, uReveal);
  // faint inner caustic arcs
  float arcs = pow(abs(sin(dot(vL, normalize(vec3(0.3, 0.8, 0.5))) * 9.0 + uTime * 0.3)), 30.0) * 0.12;
  vec3 col = cNight * 0.6 + cGlow * inner * 0.22 + cCrystal * rim * 1.4 + cSilver * arcs * inner;
  float a = (0.07 + inner * 0.12 + rim * 0.7) * rev * uVis;
  gl_FragColor = vec4(col, a);
}
`,Mm=`
${Gs}
uniform vec2 uTilt;   // beta (in-plane rotation), alpha (tilt toward viewer)
uniform float uRadius, uWobble, uTime;
attribute float aTh;
varying float vTh;
varying vec3 vW;
void main(){
  float beta = uTilt.x, alpha = uTilt.y;
  vec3 U = cos(beta) * uEX + sin(beta) * uEY;
  vec3 W0 = -sin(beta) * uEX + cos(beta) * uEY;
  vec3 V = cos(alpha) * W0 + sin(alpha) * uEZ;
  float th = aTh;
  float r = uER * uRadius * (1.0 + uWobble * sin(th * 3.0 + uTime * 0.7) * 0.01);
  vec3 wp = uE + r * (cos(th) * U + sin(th) * V);
  vTh = th;
  vW = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,bm=`
${Jt}
${Gs}
uniform float uReveal, uAlpha, uTime, uStart;
varying float vTh;
varying vec3 vW;
void main(){
  // reveal symmetric from the crown (th = pi/2 is the top for untilted rings)
  float d = abs(mod(vTh - uStart + 3.14159, 6.28318) - 3.14159) / 3.14159;
  float rev = smoothstep(d - 0.03, d, uReveal);
  float glint = pow(max(0.0, sin(vTh * 2.0 - uTime * 0.8)), 24.0);
  // depth cue: the far side of a tilted orbit is dimmer
  float front = 0.55 + 0.45 * clamp(dot(vW - uE, uEZ) / uER, -1.0, 1.0);
  vec3 col = mix(cGlow, cCrystal, 0.5 + 0.5 * glint);
  gl_FragColor = vec4(col * uAlpha * rev * front * (0.8 + glint * 1.6), 1.0);
}
`,wm=`
${Gs}
attribute vec4 aOrb; // beta, alpha, radius, speed
attribute vec2 aPh;  // phase, size
uniform float uTime, uScale;
varying float vA;
void main(){
  vec3 U = cos(aOrb.x) * uEX + sin(aOrb.x) * uEY;
  vec3 W0 = -sin(aOrb.x) * uEX + cos(aOrb.x) * uEY;
  vec3 V = cos(aOrb.y) * W0 + sin(aOrb.y) * uEZ;
  float th = aPh.x + uTime * aOrb.w;
  vec3 wp = uE + uER * aOrb.z * (cos(th) * U + sin(th) * V);
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  float front = 0.45 + 0.55 * clamp(dot(wp - uE, uEZ) / (uER * aOrb.z), -1.0, 1.0);
  vA = front;
  gl_PointSize = clamp(aPh.y * uScale / max(0.1, -mv.z), 1.0, 40.0);
}
`,_m=`
${Jt}
uniform float uAlpha;
varying float vA;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = exp(-r * 5.0) * 0.6 + exp(-r * 28.0) * 1.4;
  gl_FragColor = vec4(cCrystal * a * vA * uAlpha, 1.0);
}
`,Sm=`
${Gs}
varying vec2 vP;
varying vec3 vW;
void main(){
  vP = position.xy;
  vec3 wp = uE + (position.x * uEX + position.y * uEY) * uER * 0.985;
  vW = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,Tm=`
${Jt}
${St}
uniform float uVis, uTime;
varying vec2 vP;
varying vec3 vW;
void main(){
  float r = length(vP);
  float rings = pow(0.5 + 0.5 * sin(r * 34.0 - uTime * 2.4), 10.0);
  float sheen = vnoise(vP * 2.5 + uTime * 0.15);
  float edge = smoothstep(0.82, 1.0, r);
  float body = (0.012 + rings * 0.03 * smoothstep(0.2, 0.9, r) + sheen * 0.015);
  vec3 col = cGlow * body + cCrystal * edge * edge * 0.22;
  gl_FragColor = vec4(col * uVis * smoothstep(1.0, 0.97, r), 1.0);
}
`,l9=[{tilt:[0,0],r:1,kind:"ring"},{tilt:[0,0],r:1.045,kind:"ring2"},{tilt:[.42,1.36],r:1.42,kind:"orbit"},{tilt:[-.62,1.42],r:1.7,kind:"orbit"},{tilt:[1.1,1.3],r:1.95,kind:"orbit"}];function c9(){let n=new ot,e={uE:{value:new R},uEX:{value:new R(1,0,0)},uEY:{value:new R(0,1,0)},uEZ:{value:new R(0,0,1)},uER:{value:3}},t={value:0},i=new Ye({uniforms:{...Vt,...e,uVis:{value:0},uReveal:{value:0},uTime:t},vertexShader:Qm,fragmentShader:Em,transparent:!0,depthWrite:!1}),r=new Ae(new Kt(1,96,64),i);r.frustumCulled=!1,r.renderOrder=2,n.add(r);let s=512,o=new Float32Array(s+1);for(let x=0;x<=s;x++)o[x]=x/s*Math.PI*2;let l=new ct;l.setAttribute("position",new ut(new Float32Array((s+1)*3),3)),l.setAttribute("aTh",new ut(o,1));let a=l9.map(x=>{let M=new Ye({uniforms:{...Vt,...e,uTime:t,uTilt:{value:new De(x.tilt[0],x.tilt[1])},uRadius:{value:x.r},uWobble:{value:x.kind==="orbit"?0:1},uReveal:{value:0},uAlpha:{value:0},uStart:{value:Math.PI/2}},vertexShader:Mm,fragmentShader:bm,transparent:!0,depthWrite:!1,blending:Lt}),y=new As(l,M);return y.frustumCulled=!1,n.add(y),{o:x,m:M,line:y}}),c=90,u=new Float32Array(c*4),d=new Float32Array(c*2),h=0;l9.filter(x=>x.kind==="orbit").forEach((x,M)=>{for(let y=0;y<30;y++){let w=y===0;u.set([x.tilt[0],x.tilt[1],x.r,(.16+M*.05)*(M%2?-1:1)],h*4),d.set([w?0:-y*.035-(y>12?1.8+M:0),w?.16:.05+(1-y/30)*.05],h*2),h++}});let f=new ct;f.setAttribute("position",new ut(new Float32Array(c*3),3)),f.setAttribute("aOrb",new ut(u,4)),f.setAttribute("aPh",new ut(d,2));let m=new Ye({uniforms:{...Vt,...e,uTime:t,uScale:{value:800},uAlpha:{value:0}},vertexShader:wm,fragmentShader:_m,transparent:!0,depthWrite:!1,blending:Lt}),E=new d0(f,m);E.frustumCulled=!1,n.add(E);let g=new Ye({uniforms:{...Vt,...e,uTime:t,uVis:{value:0}},vertexShader:Sm,fragmentShader:Tm,transparent:!0,depthWrite:!1,side:mt,blending:Lt}),p=new Ae(new yi(1,128),g);return p.frustumCulled=!1,n.add(p),{group:n,frame:e,update(x,M,y){t.value=x,e.uE.value.copy(M.center),e.uEX.value.copy(M.ex),e.uEY.value.copy(M.ey),e.uEZ.value.copy(M.ez),e.uER.value=M.radius,i.uniforms.uVis.value=y.sphere,i.uniforms.uReveal.value=y.reveal,r.visible=y.sphere>.001;for(let w of a){let b=w.o.kind==="orbit",v=b?y.orbits*.3:y.ring*(w.o.kind==="ring"?.9:0);w.m.uniforms.uAlpha.value=v,w.m.uniforms.uReveal.value=b?y.orbitReveal:y.reveal,w.line.visible=v>.001}m.uniforms.uAlpha.value=y.orbits,m.uniforms.uScale.value=y.scale,E.visible=y.orbits>.001,g.uniforms.uVis.value=y.portal,p.visible=y.portal>.001}}}var Am=`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,Rm=`
${Jt}
uniform sampler2D tText;
uniform vec4 uReveal; // wordmark, chinese, tagline, english
uniform float uAlpha, uSweep;
varying vec2 vUv;
void main(){
  vec4 t = texture2D(tText, vUv);
  float y = 1.0 - vUv.y;
  float line = y < 0.38 ? uReveal.x : y < 0.62 ? uReveal.y : y < 0.82 ? uReveal.z : uReveal.w;
  float m = smoothstep(vUv.x - 0.08, vUv.x, line * 1.1);
  float sx = (vUv.x - uSweep) * 6.0;
  float sweep = exp(-sx * sx) * 0.8;
  vec3 col = mix(cGlow, cCrystal, 0.6 + sweep * 0.4) * (0.8 + sweep);
  gl_FragColor = vec4(col * t.a * m * uAlpha, 1.0);
}
`;function u9(){let n=document.createElement("canvas");n.width=2048,n.height=900;let e=new Q0(n);e.colorSpace=q0;let t=new Ye({uniforms:{...Vt,tText:{value:e},uReveal:{value:new Ut},uAlpha:{value:0},uSweep:{value:-1}},vertexShader:Am,fragmentShader:Rm,transparent:!0,depthWrite:!1,blending:Lt,side:mt}),i=7.6,r=i*(900/2048),s=new Ae(new rt(i,r),t);s.layers.set(1),s.frustumCulled=!1;let o=new Mt().makeBasis(V2,G2,G5);s.quaternion.setFromRotationMatrix(o),s.position.copy(V5).addScaledVector(G2,-(z2*1.32+r*.5));async function l(){let a=n.getContext("2d");try{await Promise.all([document.fonts.load("400 220px WarmthLatin"),document.fonts.load("300 120px WarmthSerif","\u9918\u6EAB\u842C\u7269\u6C89\u7720\u5FAE\u5149\u4ECD\u5728"),document.fonts.load("400 40px WarmthSans")])}catch{}a.clearRect(0,0,n.width,n.height),a.fillStyle="#fff",a.textAlign="center",a.textBaseline="middle";let c=(u,d,h,f,m)=>{a.font=f;let E=[...u],g=E.map(M=>a.measureText(M).width),p=g.reduce((M,y)=>M+y,0)+m*(E.length-1),x=d-p/2;E.forEach((M,y)=>{a.fillText(M,x+g[y]/2,h),x+=g[y]+m})};c("WARMTH",1024,190,"400 230px WarmthLatin, Georgia, serif",92),c("\u9918\u6EAB",1024,440,"300 120px WarmthSerif, serif",90),c("\u842C\u7269\u6C89\u7720\uFF0C\u5FAE\u5149\u4ECD\u5728\u3002",1024,625,"300 54px WarmthSerif, serif",26),c("WHERE DREAMS LEAVE THEIR LIGHT",1024,790,"400 34px WarmthSans, sans-serif",18),e.needsUpdate=!0}return l(),{mesh:s,redraw:l,update(a,c,u){t.uniforms.uReveal.value.set(a[0],a[1],a[2],a[3]),t.uniforms.uAlpha.value=c,t.uniforms.uSweep.value=u,s.visible=c>.001}}}var Cm=`
attribute vec4 aSeed;
uniform float uTime, uScale, uFade;
varying float vA;
varying float vSoft;
void main(){
  vec3 p = position;
  float t = uTime * (0.08 + aSeed.x * 0.12);
  p.x += sin(t + aSeed.y * 20.0) * 0.9 + sin(t * 2.3 + aSeed.z * 9.0) * 0.25;
  p.y += sin(t * 1.3 + aSeed.z * 30.0) * 0.6 + uTime * 0.02 * aSeed.w;
  p.z += cos(t * 0.9 + aSeed.x * 17.0) * 0.9;
  p.y = mod(p.y, 14.0) + 0.05;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float d = -mv.z;
  gl_Position = projectionMatrix * mv;
  float near = smoothstep(4.5, 0.6, d);
  float size = (0.025 + aSeed.w * 0.035) * uScale / max(0.2, d);
  size = mix(size, 14.0 + aSeed.w * 34.0, near);
  gl_PointSize = clamp(size, 1.0, 64.0);
  float tw = 0.55 + 0.45 * sin(uTime * (0.8 + aSeed.x * 2.0) + aSeed.y * 40.0);
  vA = tw * uFade * mix(1.0, 0.16, near) * smoothstep(80.0, 20.0, d) * smoothstep(0.15, 0.6, d);
  vSoft = near;
}
`,Pm=`
${Jt}
varying float vA;
varying float vSoft;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float sharp = exp(-r * 6.0) * 0.6 + exp(-r * 30.0) * 1.2;
  float bokeh = smoothstep(1.0, 0.75, r) * (0.55 + 0.45 * smoothstep(0.5, 0.95, r));
  float a = mix(sharp, bokeh * 0.5, vSoft);
  gl_FragColor = vec4(mix(cGlow, cCrystal, 0.45) * a * vA, 1.0);
}
`;function h9(n){let e=xt(91),t=new Float32Array(n*3),i=new Float32Array(n*4);for(let l=0;l<n;l++){let a=l<n*.12,c=a?26-e()*90:32-e()*150,u=(e()*2-1)*(a?3.5:24),d=a?.3+e()*3.5:.2+e()*13;t.set([u,d,c],l*3),i.set([e(),e(),e(),e()],l*4)}let r=new ct;r.setAttribute("position",new ut(t,3)),r.setAttribute("aSeed",new ut(i,4));let s=new Ye({uniforms:{...Vt,uTime:{value:0},uScale:{value:800},uFade:{value:1}},vertexShader:Cm,fragmentShader:Pm,transparent:!0,depthWrite:!1,blending:Lt}),o=new d0(r,s);return o.frustumCulled=!1,{object:o,setCount(l){r.setDrawRange(0,Math.min(n,l))},update(l,a,c){s.uniforms.uTime.value=l,s.uniforms.uScale.value=a,s.uniforms.uFade.value=c}}}var Lm=`
attribute float aAlpha;
attribute float aSize;
attribute float aTint;
uniform float uScale;
varying float vA;
varying float vTint;
void main(){
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 1.0, 48.0);
  vA = aAlpha;
  vTint = aTint;
}
`,Im=`
${Jt}
varying float vA;
varying float vTint;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r = dot(p, p);
  if (r > 1.0) discard;
  float a = exp(-r * 5.0) * 0.5 + exp(-r * 26.0) * 1.5;
  vec3 col = mix(mix(cGlow, cCrystal, 0.65), mix(cAzIce, cAzGlow, 0.45), vTint);
  gl_FragColor = vec4(col * a * vA, 1.0);
}
`;function d9(n=2400){let e=new Float32Array(n*3),t=new Float32Array(n*3),i=new Float32Array(n),r=new Float32Array(n),s=new Float32Array(n),o=new Uint8Array(n),l=new Uint8Array(n),a=new Float32Array(n),c=new Float32Array(n*3),u=new Float32Array(n),d=new Float32Array(n),h=new Float32Array(n),f=new ct,m=new ut(e,3).setUsage(T0),E=new ut(u,1).setUsage(T0),g=new ut(d,1).setUsage(T0);f.setAttribute("position",m),f.setAttribute("aAlpha",E),f.setAttribute("aSize",g);let p=new ut(h,1).setUsage(T0);f.setAttribute("aTint",p);let x=new Ye({uniforms:{...Vt,uScale:{value:800}},vertexShader:Lm,fragmentShader:Im,transparent:!0,depthWrite:!1,blending:Lt}),M=new d0(f,x);M.frustumCulled=!1;let y=0,w=xt(3),b=new R;function v(Q,_,T,A,C,se,I,H,ie=0,k,X=0){let ne=y;h[ne]=X,y=(y+1)%n,e[ne*3]=Q,e[ne*3+1]=_,e[ne*3+2]=T,t[ne*3]=A,t[ne*3+1]=C,t[ne*3+2]=se,i[ne]=I,r[ne]=I,s[ne]=H,o[ne]=ie,ie===1&&k&&(c[ne*3]=k.x,c[ne*3+1]=k.y,c[ne*3+2]=k.z),ie===2&&(l[ne]=w()*5|0,a[ne]=w()*.7+.1)}return{object:M,rand:w,emit:v,clear(){i.fill(0),u.fill(0),E.needsUpdate=!0},update(Q,_,T){x.uniforms.uScale.value=T;for(let A=0;A<n;A++){if(i[A]<=0){u[A]=0;continue}if(i[A]-=Q,i[A]<=0){u[A]=0;continue}let C=A*3;if(o[A]===1){let I=c[C]-e[C],H=c[C+1]-e[C+1],ie=c[C+2]-e[C+2];t[C]+=I*9*Q,t[C+1]+=H*9*Q,t[C+2]+=ie*9*Q;let k=Math.exp(-3.2*Q);t[C]*=k,t[C+1]*=k,t[C+2]*=k,I*I+H*H+ie*ie<.004&&(i[A]=Math.min(i[A],.08))}else if(o[A]===2){a9(a[A],l[A],_,b);let I=b.x-e[C],H=b.y-e[C+1],ie=b.z-e[C+2],k=r[A]-i[A],X=He(.2,1.2,k)*2.4;t[C]+=I*X*Q,t[C+1]+=H*X*Q,t[C+2]+=ie*X*Q;let ne=Math.exp(-1.3*Q);t[C]*=ne,t[C+1]*=ne,t[C+2]*=ne,I*I+H*H+ie*ie<.25&&(i[A]=Math.min(i[A],.15))}else{t[C]+=Math.sin(_*1.3+A)*.02*Q,t[C+1]-=.04*Q;let I=Math.exp(-.6*Q);t[C]*=I,t[C+1]*=I,t[C+2]*=I}e[C]+=t[C]*Q,e[C+1]+=t[C+1]*Q,e[C+2]+=t[C+2]*Q;let se=Math.max(0,i[A]/r[A]);u[A]=Math.min(1,(1-se)*6)*Math.pow(se,.6)*(.7+.3*Math.sin(_*9+A)),d[A]=s[A]}m.needsUpdate=!0,E.needsUpdate=!0,g.needsUpdate=!0,p.needsUpdate=!0}}}var Fm=`
attribute float aFade;
attribute float aSeed;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vFade;
varying float vSeed;
void main(){
  vUv = uv;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vW = wp.xyz;
  vFade = aFade;
  vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,Dm=`
${Jt}
${St}
${vr}
${$2}
uniform float uTime;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying float vFade;
varying float vSeed;
void main(){
  if (vFade < 0.003) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 col = petalShade(vUv, normalize(vN), V, 1.0, vSeed, uTime);
  // dissolve: noise threshold with a silver burning edge
  float n = vnoise(vUv * vec2(9.0, 24.0) + vSeed * 13.0);
  float edge = smoothstep(0.12, 0.0, abs(n - vFade));
  float vis = step(n, vFade);
  gl_FragColor = vec4((col * vis + cCrystal * edge * 1.6 * step(vFade, 0.98)) * min(1.0, vFade * 3.0), 1.0);
}
`;function Nm(){let n=new rt(1,1,5,14),e=n.attributes.position,t=n.attributes.uv,i=.3,r=.075;for(let s=0;s<e.count;s++){let o=t.getX(s),l=t.getY(s),a=r*Math.pow(Math.sin(Math.PI*Math.pow(l,.8)),.9)*(1-.18*l),c=(o-.5)*2,u=1.2,d=0,h=i*(Math.cos(d)-Math.cos(d+u*l))/u,f=i*(Math.sin(d+u*l)-Math.sin(d))/u,m=.32*a*c*c;e.setXYZ(s,c*a,f-m*.3,-h+m)}return n.computeVertexNormals(),n.translate(0,-.1,.05),n}function f9(n=180){let e=Nm(),t=new Float32Array(n),i=new Float32Array(n),r=xt(77);for(let m=0;m<n;m++)i[m]=r();e.setAttribute("aFade",new N0(t,1).setUsage(T0)),e.setAttribute("aSeed",new N0(i,1));let s=new Ye({uniforms:{...Vt,uTime:{value:0}},vertexShader:Fm,fragmentShader:Dm,transparent:!0,depthWrite:!1,side:mt,blending:Lt}),o=new s0(e,s,n);o.frustumCulled=!1,o.instanceMatrix.setUsage(T0);let l=Array.from({length:n},()=>({on:!1,p:new R,v:new R,axis:new R(1,0,0),ang:0,spin:1,age:0,life:3,dis:1.5,scale:1,kind:0,orbit:null,emitAcc:0})),a=new Mt,c=new n0,u=new R,d=new R,h=0;function f(m){let E=l[h];return h=(h+1)%n,E.on=!0,E.p.copy(m.p),E.v.copy(m.v||d.set(0,0,0)),E.axis.set(r()-.5,r()-.5,r()-.5).normalize(),E.ang=r()*6.28,E.spin=(r()-.5)*3.2,E.age=0,E.life=m.life??3,E.dis=m.dis??E.life*.55,E.scale=m.scale??.8+r()*.5,E.kind=m.kind??0,E.orbit=m.orbit||null,E.emitAcc=0,E.floating=!1,E}return{object:o,spawn:f,rand:r,clear(){l.forEach(m=>m.on=!1)},update(m,E,g,p,x){s.uniforms.uTime.value=E;for(let M=0;M<n;M++){let y=l[M];if(!y.on){t[M]=0,a.makeScale(0,0,0),o.setMatrixAt(M,a);continue}if(y.age+=m,y.age>y.life){y.on=!1,t[M]=0;continue}if(y.kind===1&&g){let v=y.orbit;v.th+=v.w*m;let Q=g.center,_=g.radius*v.r;y.p.copy(Q).addScaledVector(g.ex,Math.cos(v.th)*_).addScaledVector(g.ey,Math.sin(v.th)*_*v.flat+v.dy).addScaledVector(g.ez,Math.sin(v.th)*_*v.depth),g.gate>.01&&y.p.addScaledVector(d.copy(y.p).sub(Q),g.gate*2.5)}else y.kind===2&&y.floating?(y.p.x+=y.v.x*m,y.p.z+=y.v.z*m,y.p.y=.025+Math.sin(E*1.4+M)*.006,y.v.multiplyScalar(Math.exp(-.5*m))):(y.v.y+=(y.kind===2?-.05:.15)*m,y.v.x+=Math.sin(E*.9+M)*.25*m,y.v.z+=Math.cos(E*.7+M*1.3)*.25*m,y.v.multiplyScalar(Math.exp(-.35*m)),y.kind===2&&(y.v.y=Math.max(y.v.y,-.32)),y.p.addScaledVector(y.v,m),y.kind===2&&y.p.y<.03&&(y.floating=!0,y.spin*=.08,y.axis.set(1,0,0),y.ang=-Math.PI/2,y.life=Math.min(y.life,y.age+5.5),y.dis=2.4,x&&x(y.p)));y.ang+=y.spin*m;let w=Math.min(1,y.age/.35),b=1-He(y.life-y.dis,y.life,y.age);if(t[M]=w*b,c.setFromAxisAngle(y.axis,y.ang),u.setScalar(y.scale),a.compose(y.p,c,u),o.setMatrixAt(M,a),p&&y.kind===0&&y.age>y.life-y.dis)for(y.emitAcc+=m*26;y.emitAcc>1;)y.emitAcc-=1,p.emit(y.p.x+(r()-.5)*.15,y.p.y+(r()-.5)*.15,y.p.z+(r()-.5)*.15,(r()-.5)*.6,.6+r()*.8,(r()-.5)*.6,1.6+r()*1.6,.03+r()*.035,2)}o.instanceMatrix.needsUpdate=!0,e.attributes.aFade.needsUpdate=!0}}}var hi={END:3.78,DISSOLVE:3.5},p9=(n,e,t,i,r)=>He(n,e,r)*(1-He(t,i,r)),Hm=`
attribute vec4 aP;
uniform float uScale, uTime, uA;
varying float vKind, vA, vRot;
varying vec2 vScr;
void main(){
  vec3 p = position;
  p += vec3(sin(uTime * 0.6 + aP.w * 20.0), cos(uTime * 0.5 + aP.w * 13.0), sin(uTime * 0.4 + aP.w * 7.0)) * 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(0.3, -mv.z);
  gl_PointSize = clamp(aP.y * uScale / d, 1.0, aP.x > 1.5 ? 150.0 : 96.0);
  vKind = aP.x;
  vRot = aP.z + uTime * (aP.x > 0.5 && aP.x < 1.5 ? 0.7 : 0.0);
  vScr = gl_Position.xy / max(gl_Position.w, 1e-3);
  vA = uA * smoothstep(0.6, 3.0, d) * smoothstep(240.0, 110.0, d);
}
`,Um=`
${Jt}
varying float vKind, vA, vRot;
varying vec2 vScr;
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  q.y = -q.y;
  float a;
  vec3 col;
  if (vKind < 0.5) {
    // stardust
    float r = dot(q, q);
    a = exp(-r * 7.0) * 0.9 + exp(-r * 40.0);
    col = mix(cAzGlow, cCrystal, 0.4);
  } else if (vKind < 1.5) {
    // a crystal petal: a slim ellipse with a bright, refracting rim
    float c = cos(vRot), s = sin(vRot);
    vec2 e = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * vec2(1.0, 2.4);
    float r = length(e);
    a = smoothstep(1.0, 0.82, r) * (0.18 + 0.82 * smoothstep(0.5, 0.96, r));
    col = mix(cAzIce, cAzGlow, 0.55) + cCrystal * smoothstep(0.86, 0.98, r) * 0.6;
  } else {
    // a thread of silk, drawn out along the flight
    vec2 dir = normalize(vScr + vec2(1e-4));
    vec2 e = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
    a = exp(-e.y * e.y * 110.0) * smoothstep(1.0, 0.15, abs(e.x)) * 0.8;
    col = mix(cSilver, cAzGlow, 0.5);
  }
  if (a * vA < 0.004) discard;
  gl_FragColor = vec4(col * a * vA, 1.0);
}
`;function m9(){let n=xt(303),e=1700,t=new Float32Array(e*3),i=new Float32Array(e*4),r=new R(0,2.2,-64),o=Kr.clone().add(new R(0,-1,6)).clone().sub(r),l=o.length();o.normalize();let a=new R(1,0,0),c=new R().crossVectors(o,a).normalize();for(let v=0;v<e;v++){let Q=Math.pow(n(),.8),_=n()<.74?0:n()<.55?1:2,T=(_===2?2.5:1.6)+Math.pow(n(),.7)*(_===1?11:15),A=n()*Math.PI*2,C=r.clone().addScaledVector(o,Q*l).addScaledVector(a,Math.cos(A)*T).addScaledVector(c,Math.sin(A)*T);t.set([C.x,C.y,C.z],v*3);let se=_===0?.05+Math.pow(n(),3)*.16:_===1?.32+n()*.55:1.2+n()*2.2;i.set([_,se,n()*Math.PI*2,n()],v*4)}let u=new ct;u.setAttribute("position",new ut(t,3)),u.setAttribute("aP",new ut(i,4));let d=new Ye({uniforms:{...Vt,uScale:{value:600},uTime:{value:0},uA:{value:0}},vertexShader:Hm,fragmentShader:Um,transparent:!0,depthWrite:!1,blending:Lt}),h=new d0(u,d);h.frustumCulled=!1,h.visible=!1,h.renderOrder=4;let f=new R,m=new R,E=new R,g=Kr.clone().add(new R(0,-1.2,9)),p=new R,x=new R,M=new R,y=new R;function w(v,Q,_){let T=Ke(.85,hi.END,v),A=Math.pow(T,2.25);return Q.lerpVectors(f,g,A),Q.y+=Math.sin(Math.PI*T)*2.2,p.copy(m).sub(f).normalize(),x.copy(Kr).sub(Q).normalize(),p.lerp(x,Ke(.35,2.3,v)).normalize(),_.copy(Q).addScaledVector(p,60),A}function b(v,Q){let _=Ke(.45,1.3,v),T=[E.x,tt(.04,1.15,_),E.z-.7*Ke(.6,1.3,v)];w(v,M,y);let A=y.sub(M).normalize(),C=tt(6,11,Ke(1.4,3.4,v)),se=[M.x+A.x*C+Math.sin(v*2.1)*.55,M.y+A.y*C-.65+Math.sin(v*1.7)*.25,M.z+A.z*C],I=Ke(1.15,2.1,v);for(let H=0;H<3;H++)Q[H]=tt(T[H],se[H],I);return Q}return{points:h,cam:w,fly:b,begin(v,Q,_){f.copy(v.position),v.getWorldDirection(p),m.copy(f).addScaledVector(p,60),E.set(Q,0,_),h.visible=!0},end(){h.visible=!1,d.uniforms.uA.value=0},update(v,Q,_){d.uniforms.uTime.value=Q,d.uniforms.uScale.value=_,d.uniforms.uA.value=p9(1.5,2.3,hi.END-.12,hi.END,v)},open:v=>Ke(1.45,3.35,v),lens:v=>v<hi.END?Ke(2.1,3.55,v):0,white:v=>p9(3.3,3.68,3.86,4.8,v)*.34,emerge:v=>He(.35,.95,v),alpha:v=>1-He(hi.DISSOLVE,hi.DISSOLVE+.22,v),fov:v=>v<hi.END?12*Ke(2,3.7,v):0,clampPs:v=>Rt(v,0,10)}}var Ws={ultra:{label:"\u6975\u81F4",dpr:2,refl:.7,samples:4,bloom:!0,flowers:140,motes:1600,under:3,sim:512,craters:3,taps:7},high:{label:"\u9AD8",dpr:1.6,refl:.55,samples:4,bloom:!0,flowers:110,motes:1150,under:3,sim:384,craters:3,taps:7},medium:{label:"\u4E2D",dpr:1.25,refl:.42,samples:2,bloom:!0,flowers:72,motes:760,under:2,sim:256,craters:2,taps:5},low:{label:"\u4F4E",dpr:1,refl:.3,samples:0,bloom:!0,flowers:46,motes:420,under:1,sim:192,craters:2,taps:4},lite:{label:"\u7701\u96FB",dpr:.85,refl:.22,samples:0,bloom:!1,flowers:28,motes:240,under:1,sim:160,craters:1,taps:3}},Bm=n=>e=>n?{...e,samples:0,dpr:Math.min(e.dpr,1.35),refl:Math.min(e.refl,.36),sim:Math.min(e.sim,256)}:e,km={uniforms:{tDiffuse:{value:null},uFade:{value:1},uTime:{value:0},uVig:{value:1},uGrain:{value:.02},uFlash:{value:0},uRes:{value:new De(1,1)},uRipple:{value:new R(.5,.5,-1)},uDim:{value:0},uPass:{value:0},uWhite:{value:0},uTaps:{value:7}},vertexShader:`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,fragmentShader:`
    uniform sampler2D tDiffuse;
    uniform float uFade, uTime, uVig, uGrain, uFlash, uDim, uPass, uWhite, uTaps;
    uniform vec2 uRes;
    uniform vec3 uRipple;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (uRipple.z > 0.0 && uRipple.z < 1.0){
        vec2 asp = vec2(uRes.x / uRes.y, 1.0);
        vec2 d = (uv - uRipple.xy) * asp;
        float r = length(d);
        float x = r - uRipple.z * 1.9;
        float w = exp(-x * x * 70.0) * (1.0 - uRipple.z);
        uv -= (d / max(r, 1e-4)) / asp * w * 0.022;
      }
      if (uPass > 0.0){
        // the space bends toward the portal
        vec2 c0 = uv - 0.5;
        uv = 0.5 + c0 * (1.0 - uPass * 0.5 * dot(c0, c0));
      }
      vec2 cc = uv - 0.5;
      float e = dot(cc, cc);
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (uPass > 0.0){
        // light streams past: a few taps toward the centre, with a little dispersion at the rim
        vec3 acc = c; float ws = 1.0;
        for (int i = 1; i < 8; i++){
          if (float(i) > uTaps) break;
          float k = float(i) / uTaps;
          vec2 su = mix(uv, vec2(0.5), k * uPass * 0.11);
          float w = 1.0 - k * 0.55;
          acc += texture2D(tDiffuse, su).rgb * w; ws += w;
        }
        c = mix(c, acc / ws, min(1.0, uPass * 1.2) * smoothstep(0.0, 0.06, e));
        float d2 = uPass * 0.0022 * smoothstep(0.03, 0.3, e);
        c.r = mix(c.r, texture2D(tDiffuse, uv - cc * d2 * 2.0).r, 0.5);
        c.b = mix(c.b, texture2D(tDiffuse, uv + cc * d2 * 2.0).b, 0.5);
      }
      float ca = smoothstep(0.12, 0.5, e) * 0.0016;
      c.r = texture2D(tDiffuse, uv - cc * ca * 2.0).r;
      c.b = texture2D(tDiffuse, uv + cc * ca * 2.0).b;
      float vig = smoothstep(1.05, 0.18, length(cc * vec2(1.0, 1.12)));
      c *= mix(1.0, vig, uVig * 0.85);
      c = mix(c, c * vec3(0.78, 0.84, 1.0), 0.1);
      c += vec3(0.72, 0.82, 1.0) * uFlash * 0.16;
      c *= 1.0 - uDim;
      // a restrained wash of moonlight, never blown out
      c = mix(c, vec3(0.74, 0.84, 0.98) * (0.9 + 0.1 * smoothstep(0.4, 0.0, e)), uWhite);
      float g = h(uv * uRes + fract(uTime * 7.13) * 91.0) - 0.5;
      c += g * uGrain * (0.6 + 0.4 * (1.0 - dot(c, vec3(0.33))));
      gl_FragColor = vec4(max(c, 0.0) * uFade, 1.0);
    }
  `},Om={uniforms:{tDiffuse:{value:null}},vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",fragmentShader:`uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      bvec3 bad = bvec3(isnan(c.r) || isinf(c.r) || c.r != c.r, isnan(c.g) || isinf(c.g) || c.g != c.g, isnan(c.b) || isinf(c.b) || c.b != c.b);
      vec3 o = any(bad) ? vec3(0.0) : clamp(c.rgb, 0.0, 40.0);
      gl_FragColor = vec4(o, 1.0); }`};function v9(n,e={}){let t=new hr({canvas:n,antialias:!1,alpha:!1,powerPreference:"high-performance",stencil:!1});t.setClearColor(66056,1),t.toneMapping=ai,t.toneMappingExposure=1,t.outputColorSpace=h0;let i=new ln,r=new D0(42,1,.05,2e3),s=Ws[e.quality]?e.quality:"high",o=Bm(!!e.touch),l=o(Ws[s]),a=1,c=1,u=1,d=Zu(t),h=Yu(),f=$u(t,512,512,l.sim),m=q5(),E=t9(Ws.ultra.flowers),g=o9(),p=c9(),x=u9(),M=h9(Ws.ultra.motes),y=d9(2600),w=f9(220),b=m9(),v={on:!1,reborn:-1,flowAt:0},Q=new R,_=42;i.add(d.group,h.group,f.mesh,E.group,g.group,p.group,x.mesh,m.object,M.object,y.object,w.object,b.points),f.mesh.getReflectionCamera(r).layers.enable(1);let T=new qt(4,4,{type:o0,samples:l.samples}),A=new fr(t,T),C=new pr(i,r),se=new On(Om),I=new wi(new De(256,256),.42,.5,.9),H=new mr,ie=new On(km);A.addPass(C),A.addPass(se),A.addPass(I),A.addPass(H),A.addPass(ie);let k=[];k.push([qi.x,qi.z,3,1],[qi.x,qi.z,3.45,.45]),k.push([-.65,8.3,7.12,.75],[-.6,8,7.32,.35]),E.flowers.slice(0,40).filter(J=>J.bloom<10&&Math.abs(J.x)<6).slice(0,24).forEach(J=>k.push([J.x,J.z,J.bloom-.85,.32]));for(let J=16.9;J<20.8;J+=.8)k.push([-2.71,-40,J,.55],[2.71,-40,J+.4,.55]);k.push([0,-60,19.7,.9]),k.sort((J,ce)=>J[2]-ce[2]);let ne=[];function pe(J){let ce=[];for(let ee of k)J-ee[2]>=0&&J-ee[2]<7&&ce.push(ee);for(let ee of ne)J-ee[2]>=0&&J-ee[2]<7&&ce.push(ee);ce.sort((ee,re)=>re[2]-ee[2]);let L=f.uniforms.uRipples.value;for(let ee=0;ee<8;ee++){let re=ce[ee];re?L[ee].set(re[0],re[1],re[2],re[3]):L[ee].set(0,0,-99,0)}}let xe={center:new R,radius:3,ex:new R,ey:new R,ez:new R,gate:0},Fe={birth:0,petal:0,rest:0,rain:0,orbitSpawned:!1,dipDone:!1,wake:0,R:xt(42)},ze=[0,0,0],Pe=new R,ue={x:0,y:0,tx:0,ty:0},me=!1;function W(J,ce,L,ee,re=.6){let N=Fe.R;for(let te=0;te<ee;te++){let he=N()*Math.PI*2,V=.15+N()*.5;y.emit(J+Math.cos(he)*.05,ce+.02,L+Math.sin(he)*.05,Math.cos(he)*V,re*(.4+N()),Math.sin(he)*V,1.1+N()*1.4,.014+N()*.02,0,null,1)}}function O(J,ce){let L=Fe.R;if(J>2.5&&J<3.45)for(Fe.birth+=ce*210;Fe.birth>1;){Fe.birth-=1;let re=L()*Math.PI*2,N=L()*Math.PI-Math.PI/2,te=.5+L()*1.3;y.emit(qi.x+Math.cos(re)*Math.cos(N)*te,Math.max(.02,.25+Math.sin(N)*te*.6),qi.z+Math.sin(re)*Math.cos(N)*te,0,0,0,.9+L()*.5,.02+L()*.025,1,Pe.set(qi.x,.22,qi.z),L()<.5?1:0)}if(!Fe.dipDone&&J>=7.12&&J<8&&(Fe.dipDone=!0,W(-.65,.02,8.3,26,.7)),J>3.7&&J<1e9){let re=ce*(J<20?24:9);for(let N of m.tips){let te=re+L()-.5;for(;te-- >0;)y.emit(N.x,N.y,N.z,(L()-.5)*.12,-.05-L()*.1,(L()-.5)*.12,1+L()*1.3,.012+L()*.02,0,null,1)}}let ee=I0.petalsDrift(J);if(ee>0){Fe.petal+=ce*60*ee;let re=E.flowers,N=0;for(;Fe.petal>1&&N++<40;){Fe.petal-=1;let te=re[L()*re.length|0];te.z<-14||te.z>14||n9(te,J)<.5||w.spawn({p:Pe.set(te.x+(L()-.5)*.2,te.y+.18*te.s,te.z+(L()-.5)*.2),v:new R((L()-.5)*.4,.55+L()*.7,(L()-.5)*.4),life:2.1+L()*1,scale:.75+L()*.4,kind:0})}}if(!Fe.orbitSpawned&&J>12.4&&J<15){Fe.orbitSpawned=!0;for(let re=0;re<24;re++)w.spawn({p:xe.center,life:Math.max(1,18.8-J+L()*.6),dis:1.3,scale:.42+L()*.38,kind:1,orbit:{th:L()*Math.PI*2,w:(L()<.5?-1:1)*(.12+L()*.22),r:1.25+L()*.95,flat:.5+L()*.5,depth:.25+L()*.35,dy:(L()-.5)*.9}})}if(J>19.4){let re=f.behaviors;for(Fe.rest+=ce*(re.petals?1.6:.55);Fe.rest>1;)Fe.rest-=1,w.spawn({p:Pe.set(-8+L()*16,1.4+L()*3.6,-55-L()*16),v:new R(.12+L()*.2,-.1-L()*.14,(L()-.5)*.1),life:30,dis:2.5,scale:.7+L()*.5,kind:2});if(me&&re.rain)for(Fe.rain+=ce*34;Fe.rain>1;)Fe.rain-=1,f.drop(-12+L()*24,-54-L()*40,.12+L()*.1,.25+L()*.45);if(me&&re.butterfly){let N=Si(J,ze);if(N[1]<.45){for(Fe.wake+=ce*22;Fe.wake>1;)Fe.wake-=1,f.drop(N[0],N[2],.3,.7);L()<ce*30&&W(N[0],.03,N[2],1,.4)}}}}function P(J){me&&f.drop(J.x,J.z,.22,.65),W(J.x,.03,J.z,4,.25)}function B(){return c*u/(2*Math.tan(p0.degToRad(r.fov)/2))}let oe={renderer:t,scene:i,camera:r,composer:A,frame:xe,water:f,get quality(){return s},setQuality(J){if(Ws[J]){s=J,l=o(Ws[J]),I.enabled=l.bloom,E.setCount(l.flowers),M.setCount(l.motes),f.setUnderSteps(l.under),h.setDetail(l.craters),ie.uniforms.uTaps.value=l.taps;for(let ce of[A.renderTarget1,A.renderTarget2])ce.samples!==l.samples&&(ce.samples=l.samples,ce.dispose());oe.resize(a,c)}},resize(J,ce){a=Math.max(1,J),c=Math.max(1,ce),u=Math.min(window.devicePixelRatio||1,l.dpr),t.setPixelRatio(u),t.setSize(a,c,!1),A.setPixelRatio(u),A.setSize(a,c),f.setSize(a*u*l.refl,c*u*l.refl),r.aspect=a/c,r.fov=_=Vs(r.aspect),r.updateProjectionMatrix(),ie.uniforms.uRes.value.set(a*u,c*u)},pointer(J,ce){ue.tx=J,ue.ty=ce},async warmup(){let J=[];i.traverse(ce=>{ce!==i&&!ce.visible&&(J.push(ce),ce.visible=!0)});try{t.setRenderTarget(A.readBuffer),t.compileAsync&&t.extensions.has("KHR_parallel_shader_compile")?await Promise.race([t.compileAsync(i,r),new Promise(ce=>setTimeout(ce,5e3))]):t.compile(i,r)}catch{}t.setRenderTarget(null);try{A.render()}catch{}J.forEach(ce=>ce.visible=!1)},startPassage(J,ce){b.begin(r,J,ce),v.on=!0,v.reborn=-1,m.setPath((L,ee)=>b.fly(v.ps+L,ee)),m.setEmerge(0)},endPassage(){v.on&&(v.on=!1,b.end(),m.setPath(null),m.setFlow(0),m.setEmerge(0),v.reborn=0,r.fov=_,r.updateProjectionMatrix())},butterflyScreen(){return oe.project(m.position)},setWaterPreset(J,ce){f.setMaterial(J,ce),W2.on=!!J.butterfly},enableSim(J){me=J,f.simEnabled(J),J||f.clearSim()},addRipple(J,ce,L,ee){ne.push([J,ce,L,ee]),ne.length>8&&ne.shift()},lakePoint(J,ce){let ee=new R(J*2-1,-(ce*2-1),.5).unproject(r).sub(r.position).normalize();if(ee.y>-.004)return new R(r.position.x+ee.x*80,0,r.position.z+ee.z*80);let re=-r.position.y/ee.y;return r.position.clone().addScaledVector(ee,Math.min(re,120))},touch(J,ce,{strength:L=1.3,radius:ee=.42,dust:re=5}={}){if(!me)return null;let N=oe.lakePoint(J,ce);return f.drop(N.x,N.z,ee,L)?(re&&W(N.x,.03,N.z,re,.5),N):null},beat(J=1){if(!me)return;let ce=Fe.R;f.drop(-3+ce()*6,-64-ce()*30,.5,.9*J)},project(J){let ce=J.clone().project(r);return{x:(ce.x*.5+.5)*a,y:(-ce.y*.5+.5)*c,behind:ce.z>1}},emblemScreen(){let J=oe.project(xe.center),ce=oe.project(xe.center.clone().addScaledVector(xe.ey,-xe.radius)),L=oe.project(xe.center.clone().addScaledVector(xe.ey,xe.radius));return{x:J.x,y:J.y,bottom:ce.y,top:L.y,r:Math.abs(ce.y-J.y)}},resetSim(){y.clear(),w.clear(),m.reset(),Fe.birth=Fe.petal=Fe.rest=Fe.rain=Fe.wake=0,Fe.orbitSpawned=!1,Fe.dipDone=!1,Fe.R=xt(42)},fastForward(J,ce){oe.resetSim();let L=1/30;for(let ee=Math.max(0,J-12);ee<J;ee+=L)oe.simulate(ee,ce(ee),L)},simulate(J,ce,L){X2(J,xe),m.update(J,ce,L,r,1),O(J,L),y.update(L,ce,B()),w.update(L,ce,xe,y,P)},redrawBrand(){x.redraw()},update(J,ce,L,ee={}){let re=a/c;qu(J,r,re,ee.desk||0);let N=He(19.8,21.8,J);if(ue.x+=(ue.tx-ue.x)*Math.min(1,L*2.2),ue.y+=(ue.ty-ue.y)*Math.min(1,L*2.2),N>0){let Ne=ee.reduceMotion?.2:1;r.position.x+=(Math.sin(ce*.11)*.35+ue.x*.45)*N*Ne,r.position.y+=(Math.sin(ce*.07)*.12-ue.y*.18)*N*Ne,r.rotateY(-ue.x*.025*N*Ne),r.rotateX(-ue.y*.018*N*Ne)}let te=ee.passage??-1;v.ps=Math.max(0,te);let he=v.on&&te>=0&&te<hi.END;he&&(b.cam(te,r.position,Q),r.up.set(0,1,0),r.lookAt(Q),r.rotateZ(Math.sin(te*1.25)*.035*He(.9,2.2,te)),r.fov=_+b.fov(te),r.updateProjectionMatrix()),r.updateMatrixWorld();let V=ee.music||0,G=I0.fade(J)*(ee.fade??1),j=I0.moon(J);X2(J,xe),d.update(J,ce,r,u,1,j),h.update(j*(1+(he?.25*b.open(te):0)),ce,u,{pulse:V,ring:1,mist:1,open:he?b.open(te):0}),v.on&&b.update(te,ce,B()),pe(J),f.update(ce,J,.8+.3*He(2,7,J),1,j,L,V,me),E.update(J,ce,He(20.4,22,J),B()),g.update(ce,I0.silkPhase(J),I0.silkReveal(J),xe,1),p.update(ce,xe,{sphere:I0.sphere(J),reveal:I0.emblemReveal(J),orbitReveal:He(13,15.4,J),orbits:I0.orbits(J),ring:I0.ring(J),portal:I0.portal(J),scale:B()});let le=I0.brand(J)*(1-I0.gate(J));if(x.update([He(13,14.3,J),He(14.3,14.9,J),He(15.3,16,J),He(15.6,16.2,J)],le*.9,-.3+(J-13)*.7),M.update(ce,B(),He(.3,3,J)),!ee.skipSim){let Ne=1;if(v.on){m.setEmerge(b.emerge(te));let Ue=He(1.8,2.4,te)*(1-He(3.3,3.5,te));m.setFlow(Ue*1.1,te*.85%1.2),Ne=b.alpha(te)}else v.reborn>=0&&(v.reborn+=L,m.setEmerge(He(.8,2.6,v.reborn)),v.reborn>2.8&&(m.setEmerge(null),v.reborn=-1));m.update(J,ce,L,r,Ne),O(J,L),y.update(L,ce,B()),w.update(L,ce,xe,y,P)}let Y=ie.uniforms;if(Y.uFade.value=G,Y.uTime.value=ce,Y.uFlash.value=I0.flash(J),Y.uDim.value=ee.dim??0,Y.uPass.value=te>=0?b.lens(te):0,Y.uWhite.value=te>=0?b.white(te):0,ee.ripple?Y.uRipple.value.copy(ee.ripple):Y.uRipple.value.z=-1,ee.closeup){m.setCloseup(!0);let Ne=m.group.matrixWorld,Ue=ee.closeup===2?new R(.1,-.2,.5):ee.closeup===3?new R(.02,.62,.05):new R(.3,.34,-.38);r.position.copy(Ue.applyMatrix4(Ne)),r.up.set(0,1,0),r.lookAt(new R(0,.03,.02).applyMatrix4(Ne)),r.updateMatrixWorld()}},render(){A.render()},butterflyPos(J){return Si(J,ze)}};return oe.setQuality(s),oe}
function hn(n,e=!1){let t=n[0].index!==null,i=new Set(Object.keys(n[0].attributes)),r=new Set(Object.keys(n[0].morphAttributes)),s={},o={},l=n[0].morphTargetsRelative,a=new ct;a.morphTargetsRelative=l;let c=0;for(let u=0;u<n.length;++u){let d=n[u],h=0,f=0;if(t!==(d.index!==null))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."),null;for(let m in d.attributes){if(!i.has(m))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+'. All geometries must have compatible attributes; make sure "'+m+'" attribute exists among all geometries, or in none of them.'),null;s[m]===void 0&&(s[m]=[]),s[m].push(d.attributes[m]),h++}if(h!==i.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". Make sure all geometries have the same number of attributes."),null;if(l!==d.morphTargetsRelative)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". .morphTargetsRelative must be consistent throughout all geometries."),null;for(let m in d.morphAttributes){if(!r.has(m))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+".  .morphAttributes must be consistent throughout all geometries."),null;if(d.morphAttributes[m].length!==n[0].morphAttributes[m].length)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+'. All geometries must have the same number of morph targets for the "'+m+'" morph attribute.'),null;o[m]===void 0&&(o[m]=[]),o[m].push(d.morphAttributes[m]),f++}if(f!==r.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". Make sure all geometries have the same number of morph attributes."),null;if(e){let m;if(t)m=d.index.count;else if(d.attributes.position!==void 0)m=d.attributes.position.count;else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+u+". The geometry must have either an index or a position attribute"),null;a.addGroup(c,m,u),c+=m}}if(t){let u=0,d=[];for(let h=0;h<n.length;++h){let f=n[h].index;for(let m=0;m<f.count;++m)d.push(f.getX(m)+u);u+=n[h].attributes.position.count}a.setIndex(d)}for(let u in s){let d=b9(s[u]);if(!d)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+u+" attribute."),null;a.setAttribute(u,d)}for(let u in o){let d=o[u][0].length;if(d!==0){a.morphAttributes=a.morphAttributes||{},a.morphAttributes[u]=[];for(let h=0;h<d;++h){let f=[];for(let E=0;E<o[u].length;++E)f.push(o[u][E][h]);let m=b9(f);if(!m)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+u+" morphAttribute."),null;a.morphAttributes[u].push(m)}}}return a}function b9(n){let e,t,i,r=-1,s=0;for(let c=0;c<n.length;++c){let u=n[c];if(e===void 0&&(e=u.array.constructor),e!==u.array.constructor)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."),null;if(t===void 0&&(t=u.itemSize),t!==u.itemSize)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."),null;if(i===void 0&&(i=u.normalized),i!==u.normalized)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."),null;if(r===-1&&(r=u.gpuType),r!==u.gpuType)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."),null;s+=u.count*t}let o=new e(s),l=new ut(o,t,i),a=0;for(let c=0;c<n.length;++c){let u=n[c];if(u.isInterleavedBufferAttribute){let d=a/t;for(let h=0,f=u.count;h<f;h++)for(let m=0;m<t;m++){let E=u.getComponent(h,m);l.setComponent(h+d,m,E)}}else o.set(u.array,a);a+=u.count*t}return r!==void 0&&(l.gpuType=r),l}var ya=new R;function Jn(n,e,t,i,r,s){let o=2*Math.PI*r/4,l=Math.max(s-2*r,0),a=Math.PI/4;ya.copy(e),ya[i]=0,ya.normalize();let c=.5*o/(o+l),u=1-ya.angleTo(n)/a;return Math.sign(ya[t])===1?u*c:l/(o+l)+c+c*(1-u)}var k0=class n extends Zt{constructor(e=1,t=1,i=1,r=2,s=.1){let o=r*2+1;if(s=Math.min(e/2,t/2,i/2,s),super(1,1,1,o,o,o),this.type="RoundedBoxGeometry",this.parameters={width:e,height:t,depth:i,segments:r,radius:s},o===1)return;let l=this.toNonIndexed();this.index=null,this.attributes.position=l.attributes.position,this.attributes.normal=l.attributes.normal,this.attributes.uv=l.attributes.uv;let a=new R,c=new R,u=new R(e,t,i).divideScalar(2).subScalar(s),d=this.attributes.position.array,h=this.attributes.normal.array,f=this.attributes.uv.array,m=d.length/6,E=new R,g=.5/o;for(let p=0,x=0;p<d.length;p+=3,x+=2)switch(a.fromArray(d,p),c.copy(a),c.x-=Math.sign(c.x)*g,c.y-=Math.sign(c.y)*g,c.z-=Math.sign(c.z)*g,c.normalize(),d[p+0]=u.x*Math.sign(a.x)+c.x*s,d[p+1]=u.y*Math.sign(a.y)+c.y*s,d[p+2]=u.z*Math.sign(a.z)+c.z*s,h[p+0]=c.x,h[p+1]=c.y,h[p+2]=c.z,Math.floor(p/m)){case 0:E.set(1,0,0),f[x+0]=Jn(E,c,"z","y",s,i),f[x+1]=1-Jn(E,c,"y","z",s,t);break;case 1:E.set(-1,0,0),f[x+0]=1-Jn(E,c,"z","y",s,i),f[x+1]=1-Jn(E,c,"y","z",s,t);break;case 2:E.set(0,1,0),f[x+0]=1-Jn(E,c,"x","z",s,e),f[x+1]=Jn(E,c,"z","x",s,i);break;case 3:E.set(0,-1,0),f[x+0]=1-Jn(E,c,"x","z",s,e),f[x+1]=1-Jn(E,c,"z","x",s,i);break;case 4:E.set(0,0,1),f[x+0]=1-Jn(E,c,"x","y",s,e),f[x+1]=1-Jn(E,c,"y","x",s,t);break;case 5:E.set(0,0,-1),f[x+0]=Jn(E,c,"x","y",s,e),f[x+1]=1-Jn(E,c,"y","x",s,t);break}}static fromJSON(e){return new n(e.width,e.height,e.depth,e.segments,e.radius)}};
return {A0,Ae,Bn,D0,De,Ei,En,Fs,Gi,Gr,H0,He,Hn,In,J0,Jr,K0,Ke,Kt,L0,Lt,M0,Mn,Ms,Mt,N0,Nn,On,Q0,Qi,R,Rt,St,T0,U5,Ur,Ut,Ve,Vi,Vr,Vs,W0,Wo,X0,Xr,Ye,Yn,Zn,Zt,ai,an,b0,bn,cn,ct,d0,f0,fr,gn,gr,h0,hi,hn,hr,i0,j0,jr,jt,k0,kr,l0,ln,mr,mt,n0,o0,oi,ot,p0,pr,q0,q5,qo,qt,rt,s0,si,st,tt,ut,v9,w0,wi,xn,xt,yi,yt,zr,zs};
};
