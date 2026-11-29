const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./RibbonLine.glsl-BWMOBSCb.js","./VertexColor.glsl-BFjjKR-Y.js","./index-CRVjHbvR.js","./index-BqPuxgaN.css","./projectPointToVector-KoOkNTeV.js","./computeTranslationToOriginAndRotation-hc44Azfu.js","./BufferView-PvwGQwql.js","./Indices-BiJFqnTm.js","./lineSegment-CLV-wYM5.js","./projectVectorToVector-Cd1kmcg_.js","./orientedBoundingBox-CGtxa6p6.js","./quat-PW3qvQNE.js","./getEmissions.glsl-i8hqliW_.js","./NoParameters-ZDc3QXO4.js","./VertexElementDescriptor-DVcI4qMB.js","./InterleavedLayout-B_AJSOm4.js","./types-Ct5BpG05.js","./VertexAttributeLocations-DJ17ZS2e.js","./AlphaCutoff-CJZts_CI.js","./HUDIntersectorResult-oj35D6Rc.js","./RenderingContext-CZdXEcWr.js","./ProgramCache-CHltTbeU.js","./VertexArrayObject-Dg5R4XbI.js","./VertexBuffer-BiPjlXfF.js","./frustumPlanes-DsNvGIPq.js","./GLTextureMaterial-CEp05w96.js","./doublePrecisionUtils-Dgo1QQI5.js","./GeometryUtil-DunPrg-L.js","./vec3f32-CQLLad-g.js","./Octree-8jq_hu-9.js"])))=>i.map(i=>d[i]);
import{$A as e,$w as t,$y as n,Av as r,Bs as i,Cs as a,Cv as o,EN as s,HE as c,IE as l,Iv as u,Jm as d,LA as f,Lv as p,M_ as m,Mh as h,Nv as g,OT as _,PT as v,Qi as y,Rh as b,Tj as x,Ts as S,UM as C,Ui as w,Uk as T,Um as E,Vv as ee,Vw as te,Vx as ne,W_ as re,Wm as D,Xx as ie,_C as ae,_T as oe,_w as se,af as ce,aw as le,dN as ue,dv as O,eS as de,ej as fe,fv as pe,ha as k,hv as me,iT as he,if as ge,ks as _e,kv as A,lv as ve,nj as ye,nw as be,pC as j,pS as xe,pa as Se,qi as Ce,rv as we,uS as Te,uv as Ee,va as De,vv as Oe,ws as ke,wv as M,xv as Ae,ya as je,zh as Me,zv as N}from"./index-CRVjHbvR.js";import{A as Ne,C as Pe,R as Fe,j as Ie,m as Le}from"./BufferView-PvwGQwql.js";import{a as Re,f as ze,o as Be,r as Ve,t as He,u as Ue}from"./lineSegment-CLV-wYM5.js";import{$ as We,A as Ge,Bt as Ke,Ct as qe,D as Je,Dn as Ye,Dt as Xe,E as Ze,Et as Qe,F as $e,G as et,H as tt,I as nt,It as rt,J as it,L as at,Lt as ot,M as st,Mt as ct,O as lt,Ot as ut,Qt as dt,R as ft,Rt as pt,Sn as mt,Tt as ht,U as gt,V as _t,W as vt,X as yt,Y as bt,Yt as xt,Z as St,Zt as Ct,_ as wt,_n as Tt,at as Et,ct as Dt,d as Ot,dn as kt,en as At,et as jt,f as Mt,ft as Nt,g as Pt,gn as Ft,h as It,hn as Lt,l as Rt,ln as zt,m as Bt,mn as Vt,nn as Ht,p as Ut,pn as Wt,q as Gt,tn as Kt,tt as qt,u as Jt,vn as Yt,wt as Xt,x as Zt,z as Qt,zt as $t}from"./VertexColor.glsl-BFjjKR-Y.js";import{C as en,D as tn,E as nn,_ as rn,g as P,i as an,j as on,l as sn,m as F,o as I,p as L,s as cn,v as ln,w as un,x as dn}from"./getEmissions.glsl-i8hqliW_.js";import"./NoParameters-ZDc3QXO4.js";import{a as fn,i as pn,n as mn,s as hn}from"./InterleavedLayout-B_AJSOm4.js";import"./AlphaCutoff-CJZts_CI.js";import{t as gn}from"./ManagedTexture-Dn5SFG4c.js";import{a as _n,i as vn}from"./doublePrecisionUtils-Dgo1QQI5.js";import{i as yn,o as bn,r as xn}from"./RenderingContext-CZdXEcWr.js";import{b as Sn,c as Cn,g as wn,v as Tn,y as En}from"./frustumPlanes-DsNvGIPq.js";import{C as Dn,O as On,_ as kn,g as An,v as jn,w as Mn,y as Nn}from"./GeometryUtil-DunPrg-L.js";import{E as Pn,_ as Fn,a as In,c as Ln,f as Rn,h as zn,i as Bn,l as Vn,n as Hn,r as Un,s as Wn,t as Gn,w as Kn}from"./GLTextureMaterial-CEp05w96.js";import{t as qn}from"./TextureBackedBufferLayout-DoRFST-M.js";var Jn=class extends Et{constructor(){super(...arguments),this.renderOccluded=1,this.testsTransparentRenderOrder=0,this.shadingEnabled=!1,this.isDecoration=!1,this.worldSized=!1}},Yn=class extends et{constructor(){super(...arguments),this.primitiveVertexCount=1}updateConfiguration(e){super.updateConfiguration(e),this._configuration.pbrMode=this.parameters.shadingEnabled?2:0,this._configuration.draped=e.slot===18,this._configuration.shadingEnabled=this.parameters.shadingEnabled,this._configuration.worldSized=this.parameters.worldSized,this._configuration.emissionSource=+!!this.emissions,this._configuration.hasVVSize=this.parameters.hasVVSize,this._configuration.hasVVColor=this.parameters.hasVVColor,this._configuration.hasVVOpacity=this.parameters.hasVVOpacity,this._configuration.hasOccludees=e.hasOccludees,this._configuration.occluder=this.parameters.renderOccluded===8,on(e.output)&&this.parameters.shadingEnabled?(this._configuration.receiveShadows=e.shadowMap.enabled,this._configuration.hasShadowHighlights=Kn(this._configuration,e),this._configuration.receiveAmbientOcclusion=e.ssao!=null,this._configuration.receiveGlobalIllumination=e.globalIlluminationEnabled):this._configuration.receiveShadows=this._configuration.hasShadowHighlights=this._configuration.receiveAmbientOcclusion=this._configuration.receiveGlobalIllumination=!1}computeAttachmentOrigin(e,t,n){return Gt(e,t,n,this._isClosed(n))}_isClosed(e){return(this.parameters.isClosed??!1)&&e>2}};function Xn(e,t,n,r,i,a){Sn(i,0,1/0,V);for(let r of[0,1,2])if(!wn(r,Math.min(e[r],t[r])-n,Math.max(e[r],t[r])+n,V))return null;if(!y(r.frustum[4],V)||!y(r.frustum[5],V))return null;let s=er(e,t,r,R,z,a);if(s===0)return null;p(B,i.origin,e);let c=O(B,a),l=O(i.direction,a),u=nr(i.direction,a);if(Math.abs(l)>u){let e=-c/l;return e<V.c0||e>V.c1?null:(M(B,B,i.direction,e),ir(O(B,R),O(B,z),s,n*n)?e:null)}if(Math.abs(c)>nr(B,a))return null;let d=O(B,R),f=O(B,z),m=O(i.direction,R),h=O(i.direction,z);return o(V.ray.origin,d,f,0),o(V.ray.direction,m,h,0),!wn(0,-n,s+n,V)||!wn(1,-n,n,V)?null:Zn(V,s,n)}function Zn(e,t,n){let r=Tn(e,B);if(ir(r[0],r[1],t,n*n))return e.c0;o(lr.center,r[0]<0?0:t,0,0),lr.radius=n;let i=e.ray.direction;if(!lr.intersectRay(Ce(r,i),ur))return null;let a=Math.abs(i[0])>Math.abs(i[1])?0:1,s=e.c0+(ur[a]-r[a])/i[a];return s<=e.c1?s:null}function Qn(e,t,n,r,i){let a=tr(e,t,n,dr);if(!Cn(i.broadPhaseFrustum,a,null)||er(e,t,r,R,z,ar)===0)return!1;let[o,s,c,l]=pr;return rr(o,e,R,z,-n,-n),rr(s,t,R,z,n,-n),rr(c,t,R,z,n,n),rr(l,e,R,z,-n,n),at(i,pr,r,hr)?(M(o,e,z,-n),M(s,t,z,-n),M(c,t,z,n),M(l,e,z,n),at(i,pr,r,hr)?!0:$n(e,-n,R,z,r,i)||$n(t,n,R,z,r,i)):!1}function $n(e,t,n,r,i,a){let o=Math.abs(t);if(!Cn(a.broadPhaseFrustum,tr(e,e,o,dr),null))return!1;mr.length=0,A(mr.pushNew(),e),rr(mr.pushNew(),e,n,r,0,o);for(let[i,a]of fr)rr(mr.pushNew(),e,n,r,i*t,a*o);return at(a,mr,i,hr)}function er(e,t,n,r,i,a){p(r,t,e);let s=u(r);if(s===0)return 0;N(r,r,1/s);let c=n.viewMatrix;Oe(or,e,c),se(sr,c),pe(cr,r,sr);let l=n.projectionMatrix,d=l[11]*or[2]+l[15],f=l[11]*cr[2],m=l[0]*(cr[0]*d-or[0]*f),h=l[5]*(cr[1]*d-or[1]*f),g=n.fullViewport,_=h*g[3]/(l[0]*g[2]),v=-m*g[2]/(l[5]*g[3]),y=Math.hypot(_,v);if(y===0)return 0;let b=_/y,x=v/y;return o(i,b,x,0),le(sr,sr),pe(i,i,sr),Ee(a,r,i),ve(a)===0?0:(Ae(a,a),Ee(i,a,r),s)}function tr(e,t,n,r){return re(Math.min(e[0],t[0])-n,Math.min(e[1],t[1])-n,Math.min(e[2],t[2])-n,Math.max(e[0],t[0])+n,Math.max(e[1],t[1])+n,Math.max(e[2],t[2])+n,r)}function nr(e,t){return 16*2**-52*(Math.abs(e[0]*t[0])+Math.abs(e[1]*t[1])+Math.abs(e[2]*t[2]))}function rr(e,t,n,r,i,a){M(e,t,n,i),M(e,e,r,a)}function ir(e,t,n,r){let i=e<0?e:e>n?e-n:0;return i*i+t*t<=r}var R=j(),z=j(),ar=j(),B=j(),or=j(),sr=be(),cr=j(),V=En(),lr=new w,ur=j(),dr=m(),fr=Array.from({length:3},(e,t)=>{let n=(t+1)*Math.PI/3;return t===2?[0,-1]:[Math.sin(n),Math.cos(n)]}),pr=[j(),j(),j(),j()],mr=new ye({allocator:e=>e??j()}),hr=new ye({allocator:e=>e??j()});function gr(e,t){let{vertex:n}=e;n.uniforms.add(new I(`intrinsicWidth`,e=>e.width));let{hasScreenSizePerspective:r,spherical:i}=t;r?(e.include(ut,t),Xe(n),qe(n,t),n.uniforms.add(new Qe(`inverseViewMatrix`,(e,t)=>de(_r,ne(_r,t.camera.viewMatrix,e.origin)))),n.code.add(L`
      float applyLineSizeScreenSizePerspective(float size, vec3 pos) {
        vec3 worldPos = (inverseViewMatrix * vec4(pos, 1)).xyz;
        vec3 groundUp = ${i?L`normalize(worldPos + localOrigin)`:L`vec3(0.0, 0.0, 1.0)`};
        float absCosAngle = abs(dot(groundUp, normalize(worldPos - cameraPosition)));

        return screenSizePerspectiveScaleFloat(size, absCosAngle, length(pos), screenSizePerspective);
      }
    `)):n.code.add(L`float applyLineSizeScreenSizePerspective(float size, vec3 pos) {
return size;
}`),t.hasVVSize?(n.uniforms.add(new cn(`vvSizeMinSize`,e=>e.vvSize.minSize),new cn(`vvSizeMaxSize`,e=>e.vvSize.maxSize),new cn(`vvSizeOffset`,e=>e.vvSize.offset),new cn(`vvSizeFactor`,e=>e.vvSize.factor),new cn(`vvSizeFallback`,e=>e.vvSize.fallback)),n.code.add(L`
    float getSize(${F(r,`vec3 pos`)}) {
      float value = ${n.inputs.get(`sizeFeatureAttribute`)};
      float size = isnan(value)
        ? vvSizeFallback.x
        : intrinsicWidth * clamp(vvSizeOffset + value * vvSizeFactor, vvSizeMinSize, vvSizeMaxSize).x;

      return ${F(r,`applyLineSizeScreenSizePerspective(size, pos)`,`size`)};
    }
    `)):n.code.add(L`
    float getSize(${F(r,`vec3 pos`)}) {
      float fullSize = intrinsicWidth * ${n.inputs.get(`size`)};
      return ${F(r,`applyLineSizeScreenSizePerspective(fullSize, pos)`,`fullSize`)};
    }
    `),t.hasVVOpacity?(n.constants.add(`vvOpacityNumber`,`int`,8),n.uniforms.add(new Nt(`vvOpacityValues`,8,e=>e.vvOpacity.values),new Nt(`vvOpacityOpacities`,8,e=>e.vvOpacity.opacityValues),new I(`vvOpacityFallback`,e=>e.vvOpacity.fallback,{supportsNaN:!0})),n.code.add(L`
    float interpolateOpacity(float value) {
      if (value <= vvOpacityValues[0]) {
        return vvOpacityOpacities[0];
      }

      for (int i = 1; i < vvOpacityNumber; ++i) {
        if (vvOpacityValues[i] >= value) {
          float f = (value - vvOpacityValues[i-1]) / (vvOpacityValues[i] - vvOpacityValues[i-1]);
          return mix(vvOpacityOpacities[i-1], vvOpacityOpacities[i], f);
        }
      }

      return vvOpacityOpacities[vvOpacityNumber - 1];
    }

    vec4 applyOpacity(vec4 color) {
      float value = ${n.inputs.get(`opacityFeatureAttribute`)};
      if (isnan(value)) {
        // If there is a color vv then it will already have taken care of applying the fallback
        return ${F(t.hasVVColor,`color`,`vec4(color.rgb, vvOpacityFallback)`)};
      }

      return vec4(color.rgb, interpolateOpacity(value));
    }
    `)):n.code.add(L`vec4 applyOpacity(vec4 color) {
return color;
}`),t.hasVVColor?(e.include(jt,t),n.code.add(L`
    vec4 getColor() {
      vec4 color = interpolateVVColor(${n.inputs.get(`colorFeatureAttribute`)});

      // if we encounter NaN in the color it means the color is in the fallback case where the symbol color
      // is not defined and there is no valid color visual variable override. In this case just return a fully
      // transparent color
      if (isnan(color.r)) {
        return vec4(0);
      }

      return applyOpacity(color);
    }
    `)):n.code.add(L`
    vec4 getColor() {
      return applyOpacity(${n.inputs.get(`color`)});
    }
    `)}var _r=we();function vr(e){e.include(Pn),e.fragment.uniforms.add(new Qe(`inverseViewMatrix`,(e,t)=>{let n=ne(yr,t.camera.viewMatrix,e.localOrigin);return ie(n,n)})).code.add(L`vec4 reconstructLocalPosition(vec2 coord, float linearDepth) {
vec4 cameraSpace = vec4(reconstructPosition(coord, linearDepth), 1.0);
return inverseViewMatrix * cameraSpace;
}`)}var yr=we();function br(e,t){e.include(In,t),e.include(vr),e.fragment.include(Ye),e.fragment.code.add(L`float readFragmentShadow(float additionalAmbientScale) {
vec3 pos = reconstructLocalPosition(gl_FragCoord.xy, linearizeDepth(gl_FragCoord.z)).xyz;
return readShadow(additionalAmbientScale, pos);
}`)}function xr(e,t){let{vertex:n,fragment:r}=e;e.include(br,t),r.include(Vn,t),r.include(Fn,t),Ln(r),qe(r,t),n.main.add(`forwardLinearDepthToReadShadow();`),r.uniforms.add(zn,Wn,n.uniforms.get(`localOrigin`)).code.add(L`vec4 evaluateSceneLightingFragment(vec3 vpos, vec3 normal, vec4 albedo) {
vec3 posWorld = vpos + localOrigin;
float additionalAmbientScale = additionalDirectedAmbientLight(posWorld);
float shadow = readFragmentShadow(additionalAmbientScale);
float ssao = evaluateAmbientOcclusionInverse();
vec3 additionalLight = ssao * mainLightIntensity * additionalAmbientScale * ambientBoostFactor * lightingGlobalFactor;
vec3 viewDirection = normalize(vpos - cameraPosition);
return vec4(
evaluateSceneLighting(normal, albedo.rgb, shadow, 1.0 - ssao, additionalLight, viewDirection, normal),
albedo.a);
}`)}function Sr(e){e.vertex.code.add(`#define noPerspectiveWrite(x, w) (x * w)`)}function Cr(e){e.fragment.code.add(`#define noPerspectiveRead(x) (x * gl_FragCoord.w)`)}function wr(e){return e.pattern.map(t=>Math.round(t*e.pixelRatio))}function Tr(e){if(e==null)return 1;let t=wr(e);return Math.floor(t.reduce((e,t)=>e+t,0))}function Er(e){return e==null?a:e.length===4?e:i(Dr,e[0],e[1],e[2],1)}var Dr=ke();function Or(e,t){if(!t.stippleEnabled){e.fragment.code.add(L`float getStippleAlpha(float lineWidth) { return 1.0; }
void discardByStippleAlpha(float stippleAlpha, float threshold) {}
vec4 blendStipple(vec4 color, float stippleAlpha) { return color; }`);return}let n=!(t.draped&&t.stipplePreferContinuous),{vertex:r,fragment:i}=e;t.draped||(qe(r,t),r.uniforms.add(new mt(`worldToScreenPerDistanceRatio`,({camera:e})=>1/e.screenPixelSizePerDistance)).code.add(L`float computeWorldToScreenRatio(vec3 segmentCenter) {
float segmentDistanceToCamera = length(segmentCenter - cameraPosition);
return worldToScreenPerDistanceRatio / segmentDistanceToCamera;
}`)),e.varyings.add(`vStippleDistance`,`float`),e.varyings.add(`vStippleLimitsAndCaps`,`vec4`),e.varyings.add(`vStipplePatternStretch`,`float`),r.code.add(L`
    float discretizeStippleDistanceToScreenRatio(float stippleDistanceToScreenRatio) {
      float step = ${L.float(Ar)};

      float discreteStippleDistanceToScreenRatio = log(stippleDistanceToScreenRatio);
      discreteStippleDistanceToScreenRatio = ceil(discreteStippleDistanceToScreenRatio / step) * step;
      discreteStippleDistanceToScreenRatio = exp(discreteStippleDistanceToScreenRatio);
      return discreteStippleDistanceToScreenRatio;
    }
  `),ht(r),r.code.add(L`
    vec2 computeStippleDistanceLimits(float startPseudoScreen, float segmentLengthPseudoScreen, float segmentLengthScreen, float patternLength) {

      // First check if the segment is long enough to support fully screen space patterns.
      // Force sparse mode for segments that are very large in screen space even if it is not allowed,
      // to avoid imprecision from calculating with large floats.
      if (segmentLengthPseudoScreen >= ${n?`patternLength`:`1e4`}) {
        // Round the screen length to get an integer number of pattern repetitions (minimum 1).
        float repetitions = segmentLengthScreen / (patternLength * pixelRatio);
        float flooredRepetitions = max(1.0, floor(repetitions + 0.5));
        float segmentLengthScreenRounded = flooredRepetitions * patternLength;

        float stretch = repetitions / flooredRepetitions;

        // We need to impose a lower bound on the stretch factor to prevent the dots from merging together when there is only 1 repetition.
        // 0.75 is the lowest possible stretch value for flooredRepetitions > 1, so it makes sense as lower bound.
        vStipplePatternStretch = max(0.75, stretch);

        return vec2(0.0, segmentLengthScreenRounded);
      }
      return vec2(startPseudoScreen, startPseudoScreen + segmentLengthPseudoScreen);
    }
  `),i.uniforms.add(new an(`stipplePatternTexture`,e=>e.stippleTexture),new I(`stipplePatternPixelSizeInv`,e=>1/kr(e))),t.stippleOffColorEnabled&&i.uniforms.add(new zt(`stippleOffColor`,e=>Er(e.stippleOffColor))),e.include(Cr);let a=t.worldSized&&t.imagePattern,{usePerspectiveCorrectStipple:o}=t;o&&e.varyings.add(`vStipplePerspective`,`vec4`),a?(e.varyings.add(`vStippleV`,`float`),e.fragment.include(Bn),i.code.add(L`vec4 getStippleColor(out bool isClamped) {
vec2 aaCorrectedLimits = vStippleLimitsAndCaps.xy + vec2(1.0, -1.0) / gl_FragCoord.w;
isClamped = (vStippleLimitsAndCaps.z <= 0.0 && vStippleDistance < aaCorrectedLimits.x) ||
(vStippleLimitsAndCaps.w <= 0.0 && vStippleDistance > aaCorrectedLimits.y);
float u = vStippleDistance * stipplePatternPixelSizeInv;
float v = vStippleV == -1.0 ? 0.5 : vStippleV;
return texture(stipplePatternTexture, vec2(u, v));
}
vec4 getStippleColor() {
bool ignored;
return getStippleColor(ignored);
}
float getStippleSDF() {
vec4 color = getStippleColor();
return color.a == 0.0 ? -0.5 : 0.5;
}
float getStippleAlpha(float lineWidth) {
return getStippleColor().a;
}
vec4 blendStipple(vec4 color, float stippleAlpha) {
vec4 stippleColor = getStippleColor();
int mixMode  = 1;
vec3 col = mixExternalColor(color.rgb, vec3(1.0), stippleColor.rgb, mixMode);
float opacity = mixExternalOpacity(color.a, 1.0, stippleColor.a, mixMode);
return vec4(col, opacity);
}`)):i.code.add(L`
    float getStippleSDF(out bool isClamped) {
      ${F(t.worldSized,L`
          float unclampedStippleDistance = noPerspectiveRead(vStippleDistance);
          float stippleDistancePerPixel = length(vec2(dFdx(unclampedStippleDistance), dFdy(unclampedStippleDistance)));
        `,L`float stippleDistancePerPixel = 1.0;`)}

      bool clampStart = vStippleLimitsAndCaps.z <= 0.0;
      bool clampEnd = vStippleLimitsAndCaps.w <= 0.0;
      float stippleDistance = vStippleDistance;
      if (clampStart) {
        stippleDistance = max(stippleDistance, vStippleLimitsAndCaps.x);
      }
      if (clampEnd) {
        stippleDistance = min(stippleDistance, vStippleLimitsAndCaps.y);
      }
      stippleDistance = noPerspectiveRead(stippleDistance);
      float lineSizeInv = noPerspectiveRead(vLineSizeInv);

      ${F(o,L`
          // Convert screen-space progress to progress along the 3D segment using the endpoints' inverse clip-W values.
          // This keeps dash lengths constant in world units, so farther dashes appear shorter on screen.
          vec4 stipplePerspective = noPerspectiveRead(vStipplePerspective);
          float segmentLength = stipplePerspective.y - stipplePerspective.x;
          float segmentFactor = segmentLength > 0.0 ? (stippleDistance - stipplePerspective.x) / segmentLength : 0.0;
          float interpolatedInverseW = mix(stipplePerspective.z, stipplePerspective.w, segmentFactor);
          float perspectiveFactor = segmentFactor * stipplePerspective.w / interpolatedInverseW;
          stippleDistance = mix(stipplePerspective.x, stipplePerspective.y, perspectiveFactor);
        `)}

        vec2 aaCorrectedLimits = vStippleLimitsAndCaps.xy + vec2(1.0, -1.0) * stippleDistancePerPixel / gl_FragCoord.w;
      isClamped = (clampStart && vStippleDistance < aaCorrectedLimits.x) ||
          (clampEnd && vStippleDistance > aaCorrectedLimits.y);

      float u = stippleDistance * stipplePatternPixelSizeInv * lineSizeInv;
      u = fract(u);

      float sdf = texture(stipplePatternTexture, vec2(u, 0.5)).r;

      return sdf;
    }

    float getStippleSDF() {
      bool ignored;
      return getStippleSDF(ignored);
    }

    float getStippleAlpha(float lineWidth) {
      bool isClamped;
      float stippleSDF = getStippleSDF(isClamped);
      float antiAliasedResult = clamp(stippleSDF * lineWidth + 0.5, 0.0, 1.0);
      return isClamped ? floor(antiAliasedResult + 0.5) : antiAliasedResult;
    }

    vec4 blendStipple(vec4 color, float stippleAlpha) {
      return ${t.stippleOffColorEnabled?`mix(color, stippleOffColor, stippleAlpha)`:`vec4(color.rgb, color.a * stippleAlpha)`};
    }
  `),i.code.add(L`
    float getStippleCapDistance() {
      return (getStippleSDF() * 2.0 - 1.0) * vStipplePatternStretch;
    }

    void discardByStippleAlpha(float stippleAlpha, float threshold) {
     ${F(!t.stippleOffColorEnabled,`if (stippleAlpha < threshold) { discard; }`)}
    }
  `)}function kr(e){let t=e.stipplePattern;return On(t)?t.length:t?Tr(t)/t.pixelRatio:1}var Ar=.4,jr=.5,Mr=_e(jr/2,jr/2,1-jr/2,1-jr/2);function Nr(e){return e===`cross`||e===`x`}function Pr(e,t=128,n=t*jr,r=0){let{data:i,parameters:a}=Fr(e,t,n,r);return new gn(i,a)}function Fr(e,t=128,n=t*jr,r=0){return{data:Ir(e,t,n,r),parameters:{mipmap:!1,wrap:{s:33071,t:33071},width:t,height:t,noUnpackFlip:!0,dataType:Me.FLOAT,pixelFormat:6403,internalFormat:b.R16F,reloadable:!0}}}function Ir(e,t=128,n=t*jr,r=0){switch(e){case`circle`:return Lr(t,n);case`square`:return Rr(t,n);case`cross`:return Br(t,n,r);case`x`:return Vr(t,n,r);case`kite`:return zr(t,n);case`triangle`:return Hr(t,n);case`arrow`:return Ur(t,n);default:return Lr(t,n)}}function Lr(e,t){let n=e/2-.5;return Jr(e,Kr(n,n,t/2))}function Rr(e,t){return Wr(e,t,!1)}function zr(e,t){return Wr(e,t,!0)}function Br(e,t,n=0){return Gr(e,t,!1,n)}function Vr(e,t,n=0){return Gr(e,t,!0,n)}function Hr(e,t){return Jr(e,qr(e/2,t,t/2))}function Ur(e,t){let n=t,r=t/2,i=e/2,a=.8*n,o=Kr(i,(e-t)/2-a,Math.sqrt(a*a+r*r)),s=qr(i,n,r);return Jr(e,(e,t)=>Math.max(s(e,t),-o(e,t)))}function Wr(e,t,n){return n&&(t/=Math.SQRT2),Jr(e,(r,i)=>{let a=r-.5*e+.25,o=-i+.5*e-.75;if(n){let e=(a+o)/Math.SQRT2;o=(o-a)/Math.SQRT2,a=e}return Math.max(Math.abs(a),Math.abs(o))-.5*t})}function Gr(e,t,n,r=0){t-=r,n&&(t*=Math.SQRT2);let i=.5*t;return Jr(e,(t,a)=>{let o=t-.5*e,s=-a+.5*e-1;if(n){let e=(o+s)/Math.SQRT2;s=(s-o)/Math.SQRT2,o=e}let c;return o=Math.abs(o),s=Math.abs(s),c=o>s?o>i?Math.sqrt((o-i)*(o-i)+s*s):s:s>i?Math.sqrt(o*o+(s-i)*(s-i)):o,c-=r/2,c})}function Kr(e,t,n){return(r,i)=>{let a=r-e,o=i-t;return Math.sqrt(a*a+o*o)-n}}function qr(e,t,n){let r=Math.sqrt(t*t+n*n);return(i,a)=>{let o=Math.abs(i-e)-n,s=a-e+t/2+.75,c=(t*o+n*s)/r,l=-s;return Math.max(c,l)}}function Jr(e,t){let n=new Float32Array(e*e);for(let r=0;r<e;r++)for(let i=0;i<e;i++){let a=i+e*r;n[a]=t(i,r)/e}return n}var Yr=.25;function Xr(e,t){let n=e.vertex,r=t.hasScreenSizePerspective,i=t.worldSized,a=i&&!t.draped;ht(n),n.constants.add(`markerSizePerLineWidth`,`float`,10),n.uniforms.add(new I(`markerScale`,({markerScale:e})=>e)),i&&n.uniforms.add(new mt(`groundMetersToScreenRatio`,e=>1/(e.screenToPlanarDistanceRatio*e.planarDistanceToGroundRatio))),n.code.add(L`float getScreenMarkerSize(float lineWidth) {
return markerScale * markerSizePerLineWidth * lineWidth;
}`),n.code.add(F(a,L`
        float getLineWidth(vec3 pos) {
          float size = getSize(${F(r,`pos`)});
          float metersPerScreenPixel = max(-pos.z, nearFar[0]) * metersPerRenderUnit * screenPixelSizePerDistance;
          return max(size / metersPerScreenPixel, 1.0) * pixelRatio;
        }
    `,L`
        float getLineWidth(${F(t.lineWidthRequiresPosition,`vec3 pos`)}) {
          float size = max(getSize(${F(r,`pos`)}), 1.0);
          return ${F(i,`size * pixelRatio * groundMetersToScreenRatio`,`size * pixelRatio`)};
        }
    `)),a?n.uniforms.add(Wt,Lt,Yt):n.uniforms.add(Ft),n.code.add(F(a,L`
        float getWorldMarkerSize(vec3 pos) {
          return markerScale * markerSizePerLineWidth * getSize(${F(r,`pos`)}) * 0.5 / metersPerRenderUnit;
        }
      `,L`
        float getWorldMarkerSize(vec3 pos) {
          float distanceToCamera = length(pos);
          float screenToWorldRatio = renderPixelSizePerDistance * distanceToCamera * 0.5;
          return getScreenMarkerSize(getLineWidth(${F(r,`pos`)})) * screenToWorldRatio;
        }
      `)),n.constants.add(`maxSegmentLengthFraction`,`float`,.45),n.code.add(F(a,L`bool areWorldMarkersHidden(vec3 pos, vec3 other) {
return getWorldMarkerSize(pos) > maxSegmentLengthFraction * length(pos - other);
}`,L`
        bool areWorldMarkersHidden(vec3 pos, vec3 other) {
          vec3 midPoint = mix(pos, other, 0.5);
          float distanceToCamera = length(midPoint);
          float screenToWorldRatio = renderPixelSizePerDistance * distanceToCamera * 0.5;
          float worldMarkerSize = getScreenMarkerSize(getLineWidth(${F(r,`pos`)})) * screenToWorldRatio;
          float segmentLen = length(pos - other);
          return worldMarkerSize > maxSegmentLengthFraction * segmentLen;
        }
      `))}var Zr=e(1),Qr=e(1);function $r(e,n){let{animation:r}=n,{varyings:i,vertex:a,fragment:o}=e;i.add(`vTimeStamp`,`float`),i.add(`vFirstTime`,`float`),i.add(`vLastTime`,`float`),i.add(`vTransitionType`,`float`),a.main.add(L`vTimeStamp = animatedAlphaTimeStamps.x;
vFirstTime = animatedAlphaTimeStamps.y;
vLastTime = animatedAlphaTimeStamps.z;
vTransitionType = animatedAlphaTimeStamps.w;`),r===3&&o.constants.add(`decayRate`,`float`,2.3),o.code.add(L`
    float getTrailOpacity(float x) {
      if (x < 0.0) {
        return 0.0;
      }

      ${ei(r)}
    }`),o.uniforms.add(new I(`timeElapsed`,e=>e.timeElapsed),new I(`trailLength`,e=>e.trailLength),new I(`speed`,e=>e.animationSpeed),new kt(`startEndTime`,e=>t(ti,e.startTime,e.endTime))),o.constants.add(`fadeInTime`,`float`,Qr),o.constants.add(`fadeOutTime`,`float`,Zr),o.constants.add(`incomingTransition`,`int`,0),o.constants.add(`outgoingTransition`,`int`,2),o.code.add(L`float fadeIn(float x) {
return smoothstep(0.0, fadeInTime, x);
}
float fadeOut(float x) {
return isinf(fadeOutTime) ? 1.0 : smoothstep(fadeOutTime, 0.0, x);
}
void updateAlphaIf(inout float alpha, bool condition, float newAlpha) {
alpha = condition ? min(alpha, newAlpha) : alpha;
}
float animatedAlpha() {
float startTime = startEndTime[0];
float endTime = startEndTime[1];
float totalTime = vLastTime - vFirstTime;
float actualFadeOutTime = min(fadeOutTime * speed, trailLength);
float longStreamlineThreshold = (fadeInTime + 1.0) * speed + actualFadeOutTime;
bool longStreamline = totalTime > longStreamlineThreshold;
float totalTimeWithFadeOut = longStreamline && actualFadeOutTime != trailLength ? totalTime : totalTime + actualFadeOutTime;
float fadeOutStartTime = longStreamline ? totalTime - actualFadeOutTime : totalTime;
float originTime =  -vFirstTime;
float actualEndTime = int(vTransitionType) == outgoingTransition ? min(endTime, startTime + vLastTime / speed) : endTime;
if (speed == 0.0) {
float alpha = getTrailOpacity((totalTimeWithFadeOut - (vTimeStamp - vFirstTime)) / trailLength);
updateAlphaIf(alpha, !isinf(actualEndTime), fadeOut(timeElapsed - actualEndTime));
updateAlphaIf(alpha, true, fadeIn(timeElapsed - startTime));
return alpha;
}
float relativeStartTime = mod(startTime, totalTimeWithFadeOut);
float shiftedTimeElapsed = timeElapsed - relativeStartTime + originTime;
float headRelativeToFirst = mod(shiftedTimeElapsed * speed, totalTimeWithFadeOut);
float vRelativeToHead = headRelativeToFirst - originTime - vTimeStamp;
float vAbsoluteTime = timeElapsed - vRelativeToHead / speed;
if (startTime > timeElapsed) {
return 0.0;
}
float alpha = getTrailOpacity(vRelativeToHead / trailLength);
updateAlphaIf(alpha, true, fadeIn(timeElapsed - startTime));
updateAlphaIf(alpha, !isinf(actualEndTime), fadeOut(timeElapsed - actualEndTime));
updateAlphaIf(alpha, int(vTransitionType) != incomingTransition, step(startTime, vAbsoluteTime));
updateAlphaIf(alpha, headRelativeToFirst > fadeOutStartTime, fadeOut((headRelativeToFirst - fadeOutStartTime) / speed));
alpha *= fadeIn(vTimeStamp - vFirstTime);
return alpha;
}`)}function ei(e){switch(e){case 2:return`return x >= 0.0 && x <= 1.0 ? 1.0 : 0.0;`;case 3:return`float cutOff = exp(-decayRate);
        return (exp(-decayRate * x) - cutOff) / (1.0 - cutOff);`;default:return`return 1.0;`}}var ti=D();function ni(e){switch(e.elementType){case`float`:switch(e.elementCount){case 1:return L`float`;case 2:return L`vec2`;case 3:return L`vec3`;case 4:return L`vec4`;case 9:return L`mat3`;default:e.elementCount}break;case`int`:switch(e.elementCount){case 1:return L`int`;case 2:return L`ivec2`;case 3:return L`ivec3`;case 4:return L`ivec4`;case 9:throw Error(`Invalid element count 9 for type int`);default:e.elementCount}break;case`uint`:switch(e.elementCount){case 1:return L`uint`;case 2:return L`uvec2`;case 3:return L`uvec3`;case 4:return L`uvec4`;case 9:throw Error(`Invalid element count 9 for type uint`);default:e.elementCount}break;default:e.elementType}throw Error(`unsupported field`)}var ri=new mt(`constNaN`,()=>NaN,{supportsNaN:!0}),ii=class extends rn{constructor(e){super(),this.supportNaN=e}};s([P()],ii.prototype,`supportNaN`,void 0);function ai(e,t){let n=t?.supportNaN;n&&(e.uniforms.add(ri),e.code.add(L`bool bitsEncodeFloat16NaN(highp uint bits) {
const highp uint nanExponent = 0x00007c00u;
highp uint exponent = bits & nanExponent;
highp uint mantissa = bits & 0x000003ffu;
return exponent == nanExponent && mantissa != 0u;
}`)),e.code.add(L`
    mediump float unpackHalf1x16(highp uint bits) {
      ${F(n,L`
        if (bitsEncodeFloat16NaN(bits)) {
          return constNaN;
        }`)}
      return unpackHalf2x16(bits).x;
    }`),e.code.add(L`
    mediump vec2 unpackHalf2x16NaNSupport(highp uint bits) {
      vec2 result = unpackHalf2x16(bits);
      ${F(n,L`
        if (bitsEncodeFloat16NaN(bits)) {
          result.x = constNaN;
        }
        if (bitsEncodeFloat16NaN(bits >> ${L.uint(_i[2])})) {
          result.y = constNaN;
        }
        `)}
      return result;
    }`)}function oi(e,t){let n=t?.supportNaN;n&&(e.uniforms.add(ri),e.code.add(L`bool bitsEncodeFloat32NaN(highp uint bits) {
const highp uint nanExponent = 0x7f800000u;
highp uint exponent = bits & nanExponent;
highp uint mantissa = bits & 0x007fffffu;
return exponent == nanExponent && mantissa != 0u;
}`)),e.code.add(L`
    highp float unpackFloat1x32(highp uint bits) {
      ${F(n,L`
        if (bitsEncodeFloat32NaN(bits)) {
          return constNaN;
        }`)}
      return uintBitsToFloat(bits);
    }`)}function si(e){e.code.add(L`mediump int unpackInt1x16(highp uint bits) {
highp uint signExtendedBits = (bits & 0x8000u) != 0u ? (bits | 0xffff0000u) : bits;
return int(signExtendedBits);
}`)}function ci(e,t){let{fieldType:n}=e;return`${(0,mi[n])(hi(e,t))}`}function li(e,t){let n=[];for(let t of e){let e=L`unpackFloat1x32(${t})`;n.push(e)}return n.join(t)}var ui=e=>L`${e[0]}`,di=e=>L`uvec4(${e.join(`, `)})`,fi=e=>L`${e[0]}`,pi=e=>{let t=e[0],n=L`uvec4(${L.uint(_i[0])}, ${L.uint(_i[1])}, ${L.uint(_i[2])}, ${L.uint(_i[3])})`,r=L`uvec4(${L.hexuint(vi[1])})`;return L`((uvec4(${t}) >> ${n}) & ${r})`},mi={u8:fi,u32:ui,vec4u32:di,unorm8:e=>L`(float(${fi(e)})/${L.float(255)})`,vec4unorm8:e=>L`(vec4(${pi(e)})/${L.float(255)})`,snorm16:e=>L`unpackSnorm2x16(${e[0]}).x`,vec2snorm16:e=>L`unpackSnorm2x16(${e[0]})`,f16:e=>L`unpackHalf1x16(${e[0]})`,vec4f16:e=>L`vec4(unpackHalf2x16NaNSupport(${e[0]}), unpackHalf2x16NaNSupport(${e[1]}))`,f32:e=>L`unpackFloat1x32(${e[0]})`,vec4u8:pi,vec2f32:e=>L`vec2(${li(e,`, `)})`,vec3f32:e=>L`vec3(${li(e,`, `)})`,vec4f32:e=>L`vec4(${li(e,`, `)})`,mat3f32:e=>L`mat3(${li(e,`,
`)})`};function hi(e,t){let{byteOffset:n,byteSize:r}=e,i=t.channelByteStride,a=t.byteStride,o=Math.ceil(r/gi),s=yi[t.channels],c=[];for(let e=0;e<o;++e){let t=e*gi,o=n+t,l=r-t,u=Math.min(l,gi),d=0,f=[];for(;d<u;){let e=o+d,t=Math.floor(e/a),n=e%a,r=Math.floor(n/i),c=n%i,l=i-c,p=u-d,m=Math.min(l,p),h=L`texel${L.int(t)}${s[r]}`,g=m===4?``:L` & ${L.hexuint(vi[m])}`,_=c===0?``:L` >> ${L.uint(_i[c])}`,v=L`((${h}${_})${g})`,y=d===0?``:L` << ${L.uint(_i[d])}`,b=L`(${v})${y}`;f.push(b),d+=m}c.push(L`(${f.join(` | `)})`)}return c}var gi=4,_i=[0,8,16,24],vi=[0,255,65535,0xffffff,0xffffffff],yi={1:[L``],2:[L`.x`,L`.y`],4:[L`.x`,L`.y`,L`.z`,L`.w`]},bi=new ii(!0),xi=new ii(!1),Si=class{constructor(e,t){this._shader=e,this._namespace=t,this._used=new Map}getItemSuffix(e){return e===0?``:`${e<0?`Minus`:`Plus`}${Math.abs(e)}`}getItemDataName(e=0){return`${this._namespace}ItemData${this.getItemSuffix(e)}`}getStructName(e=0){return`${this._namespace}TextureBackedBufferItemData${this.getItemSuffix(e)}`}getFetchName(e=0){return`${this._namespace}fetchTextureBackedBufferItemData${this.getItemSuffix(e)}`}getStrideName(){return`${this._namespace}tbbStride`}getTextureAttribute(e,t=0){let n=this._used,r=this.getItemDataName(t),i=n.get(t);return i??(i=new Set,n.set(t,i)),i.add(e),L`${r}.${e}`}generateVertexCode(e){let{_shader:t,_used:n}=this,r=new vn(t.vertex);for(let t of n.keys())this._generateFetchFunction(t,r,e);return r.generateSource()}generateVertexMainCode(e){let{_shader:t,_used:n}=this,r=new vn(t.vertex);for(let t of n.keys())this._generateFetchFunctionCall(t,r,e);return r.generateSource()}_generateFetchFunctionCall(e,t,n){let{itemIndexExpression:r}=n,i=this._used.get(e);if(i==null||i.size===0)return;let a=this.getItemDataName(e),o=this.getFetchName(e);t.add(L`${a} = ${o}(${r});`)}_getIndexOffset(e=0){return e===0?L``:L`${e<0?`-`:`+`}${L.uint(Math.abs(e))}`}_generateFetchFunction(e,t,n){let{bufferUniform:r,layout:i}=n,{texelFormatInfo:a}=i,o=this._used.get(e);if(o==null||o.size===0)return;let s=this.getStrideName(),c=this.getStructName(e),l=this.getItemDataName(e),u=this.getFetchName(e),d=this._getIndexOffset(e),f=[];for(let e of i.fields.values())o.has(e.name)&&f.push(e);if(f.length===0)return;let p=[];for(let e=0;e<i.texelStride;++e)p.push(!1);for(let e of f)for(let t=0;t<e.numTexels;++t)p[e.startTexel+t]=!0;t.add(L`
  struct ${c} {`);for(let e of f)t.add(L`\t${ni(e)} ${e.name};`);t.add(L`};`),t.add(L`\n${c} ${u}( highp uint baseIndex ) {
    ${c} itemData;
    highp uint index = (baseIndex${d}) * ${s};
    highp uint rowWidth = uint(textureSize(${r.name}, 0).x);
    int coordX = int(index % rowWidth);
    int coordY = int(index / rowWidth);\n`);let m=wi[a.channels],h=Ti[a.channels];for(let e=0;e<p.length;++e)p[e]!==!1&&t.add(L`highp ${m} texel${L.int(e)} = texelFetch(${r.name}, ivec2(coordX + ${L.int(e)}, coordY), 0)${h};`);for(let e of f)t.add(L`itemData.${e.name} = ${ci(e,a)};`);t.add(L`return itemData;\n}`),t.add(L`${c} ${l};`)}},Ci=class{constructor(e){this._parameters=e,this.moduleId=f(),this.namespace=`_tbb_${this.moduleId}_`}createBuilder(e,t){let n=null,r=e=>{n=this._buildTextureBackedBufferShaderCode(e)};return t?e.include(r,t):e.include(r),pn(n!=null,`Valid builder expected.`),n}_buildTextureBackedBufferShaderCode(e){let{namespace:t,_parameters:n}=this,{bufferUniform:r,layout:i}=n,a=n.enableNaNSupport?bi:xi,{vertex:o}=e,s=new Si(e,t);o.include(oi,a),o.include(ai,a),o.include(si);let c=s.getStrideName(),l=s.getStructName(),u=s.getFetchName(),d=s.getItemDataName();for(let e of[c,l,u,d])pn(e.length<1024,`Identifiers do not have a valid length`);return o.constants.add(c,`uint`,i.texelStride),o.uniforms.add(r),o.code.add(()=>s.generateVertexCode(n)),o.main.add(()=>s.generateVertexMainCode(n)),s}},wi={1:L`uint`,2:L`uvec2`,4:L`uvec4`},Ti={1:L`.x`,2:L`.xy`,4:``},Ei=class extends sn{constructor(e,t){super(e,`usampler2D`,2,(n,r,i)=>n.bindTexture(e,t(r,i)))}};function Di(e){return mn().u32(`textureElementIndex`,{integer:!0}).vec2f16(`lineParameters`)}var Oi=[{type:`vec3f32`,name:`position`},{type:`f32`,name:`u0`}];function ki(e){let t=[...Oi];return e.hasVVColor?t.push({type:`f32`,name:`colorFeatureAttribute`}):t.push({type:`vec4unorm8`,name:`color`}),e.hasVVSize?t.push({type:`f32`,name:`sizeFeatureAttribute`}):t.push({type:`f32`,name:`size`}),e.hasVVOpacity&&t.push({type:`f32`,name:`opacityFeatureAttribute`}),Ke()&&t.push({type:`vec4unorm8`,name:`olidColor`}),e.hasAnimation&&t.push({type:`vec4f16`,name:`timeStamps`}),new qn(t)}var Ai=new Ei(`componentTextureBuffer`,e=>e.textureBuffer);function ji(e){return new Ci({layout:ki(e),itemIndexExpression:`textureElementIndex`,bufferUniform:Ai})}var Mi=1;function Ni(e){let t=new _n,{attributes:n,varyings:r,vertex:i,fragment:a}=t,{applyMarkerOffset:o,draped:s,shadingEnabled:c,output:l,capType:u,stippleEnabled:d,falloffEnabled:f,wireframe:p,innerColorEnabled:m,hasAnimation:h,hasScreenSizePerspective:g,worldSized:_,imagePattern:v,useFlatJoinVarying:y}=e,b=u===2,x=d&&b,S=f||x,C=d||b,w=_&&!s,T=e.usePerspectiveCorrectStipple,E=ji(e).createBuilder(t,e);i.inputs.add(`position`,()=>E.getTextureAttribute(`position`)),e.hasVVSize?i.inputs.add(`sizeFeatureAttribute`,()=>E.getTextureAttribute(`sizeFeatureAttribute`)):i.inputs.add(`size`,()=>E.getTextureAttribute(`size`)),e.hasVVOpacity&&i.inputs.add(`opacityFeatureAttribute`,()=>E.getTextureAttribute(`opacityFeatureAttribute`)),e.hasVVColor?i.inputs.add(`colorFeatureAttribute`,()=>E.getTextureAttribute(`colorFeatureAttribute`)):i.inputs.add(`color`,()=>E.getTextureAttribute(`color`)),a.include(Rn),t.include(gr,e),t.include(Or,e),l===11?(t.varyings.add(`objectAndLayerIdColorVarying`,`vec4`),i.code.add(L`
      vec4 getOlidColor() {
        return ${E.getTextureAttribute(`olidColor`)};
      }

      void forwardObjectAndLayerIdColor() {
        objectAndLayerIdColorVarying = getOlidColor();
      }
    `),a.code.add(L`void outputObjectAndLayerIdColor() {
fragColor = objectAndLayerIdColorVarying;
}`)):(i.code.add(L`void forwardObjectAndLayerIdColor() {}`),a.code.add(L`void outputObjectAndLayerIdColor() {}`));let ee=o&&!s;if(ee&&t.include(Xr,e),Xt(i,e),s&&(_||d)){let e=_?`groundMetersToScreenRatio`:`planarDistanceToScreenRatio`;i.uniforms.add(new mt(e,e=>1/(e.screenToPlanarDistanceRatio*(_?e.planarDistanceToGroundRatio:1))))}return w&&i.uniforms.add(Lt,Yt),i.uniforms.add(Tt,Wt,Vt,new I(`miterLimit`,e=>e.join===`miter`?e.miterLimit:0)),i.constants.add(`LARGE_HALF_FLOAT`,`float`,65500),i.constants.add(`EPS`,`float`,.001),i.constants.add(`NUM_JOIN_SUBDIVISIONS`,`float`,e.numJoinSubdivisions),n.add(`textureElementIndex`,`uint`),n.add(`lineParameters`,`vec2`),r.add(`vColor`,`vec4`),r.add(`vpos`,`vec3`,{invariant:!0}),r.add(`vLineDistance`,`float`),r.add(`vLineWidth`,`float`),y?r.add(`vIsInsideJoin`,`int`,{flat:!0}):r.add(`vIsInsideJoin`,`float`),r.add(`vStretchFactor`,`float`),r.add(`vJoinCenterLineSDFs`,`vec2`),w&&r.add(`vJoinLineWidths`,`vec2`),r.add(`vSubdivisionFactor`,`float`),d&&r.add(`vLineSizeInv`,`float`),S&&r.add(`vLineDistanceNorm`,`float`),b&&(r.add(`vSegmentSDF`,`float`),r.add(`vReverseSegmentSDF`,`float`)),i.code.add(L`vec3 perpendicular(vec3 v) {
return vec3(v.y, -v.x, 0.0);
}
float nearPlaneInterpolationFactor(float nearPlaneDistance, vec4 start, vec4 end) {
return (-nearPlaneDistance - start.z) / (end.z - start.z);
}
vec3 rotateZ(vec3 v, float a) {
float s = sin(a);
float c = cos(a);
mat2 m = mat2(c, -s, s, c);
return vec3(m * v.xy, v.z);
}`),i.code.add(L`vec4 projectAndScale(vec4 pos) {
vec4 posNdc = proj * pos;
posNdc.xy *= viewport.zw / posNdc.w;
posNdc.z /= posNdc.w;
return posNdc;
}`),i.code.add(L`
    void clip(
      inout vec4 pos,
      inout vec4 prev,
      inout vec4 next,
      ${F(T,L`inout float u0, inout float prevU0, inout float nextU0,`)}
      bool isStartVertex
    ) {
      float adjustedNearPlaneDistance = nearFar[0] * 0.99;

      if (pos.z > -nearFar[0]) {
        // Current position behind near plane, so we need to clip
        if (!isStartVertex) {
          if (prev.z < -nearFar[0]) {
            // Previous position in front of near plane
            float clipFactor = nearPlaneInterpolationFactor(adjustedNearPlaneDistance, prev, pos);
            ${F(T,L`u0 = mix(prevU0, u0, clipFactor); nextU0 = u0;`)}
            pos = mix(prev, pos, clipFactor);
            next = pos;
          } else {
            pos = vec4(0.0, 0.0, 0.0, 1.0);
          }
        } else {
          if (next.z < -nearFar[0]) {
            // Next position in front of near plane
            float clipFactor = nearPlaneInterpolationFactor(adjustedNearPlaneDistance, pos, next);
            ${F(T,L`u0 = mix(u0, nextU0, clipFactor); prevU0 = u0;`)}
            pos = mix(pos, next, clipFactor);
            prev = pos;
          } else {
            pos = vec4(0.0, 0.0, 0.0, 1.0);
          }
        }
      } else {
        // Current position visible
        if (prev.z > -nearFar[0]) {
          // Previous position behind near plane
          float clipFactor = nearPlaneInterpolationFactor(adjustedNearPlaneDistance, pos, prev);
          ${F(T,L`prevU0 = mix(u0, prevU0, clipFactor);`)}
          prev = mix(pos, prev, clipFactor);
        }

        if (next.z > -nearFar[0]) {
          // Next position behind near plane
          float clipFactor = nearPlaneInterpolationFactor(adjustedNearPlaneDistance, next, pos);
          ${F(T,L`nextU0 = mix(nextU0, u0, clipFactor);`)}
          next = mix(next, pos, clipFactor);
        }
      }
    }
  `),ht(i),i.constants.add(`aaWidth`,`float`,1),a.constants.add(`aaWidth`,`float`,1),i.main.add(L`
    vec3 position = ${E.getTextureAttribute(`position`)};
    float u0 = ${E.getTextureAttribute(`u0`)};
    ${F(_,L`
        float prevU0 = ${E.getTextureAttribute(`u0`,-1)};
        float nextU0 = ${E.getTextureAttribute(`u0`,1)};
        ${F(!s,L`
            u0 *= metersPerRenderUnit;
            prevU0 *= metersPerRenderUnit;
            nextU0 *= metersPerRenderUnit;
          `)}
      `)}

    // unpack values from vertex type
    float vertexType = abs(lineParameters.y);
    ${F(!y,L`
      bool isInsideJoin = vertexType > 8.0;
      vertexType -= isInsideJoin ? 8.0 : 0.0;
    `)}
    float lineSide = sign(lineParameters.y);
    bool isStartVertex = vertexType == 2.0 || vertexType == 4.0;
    vec3 prevPosition = ${E.getTextureAttribute(`position`,-1)};
    vec3 nextPosition = ${E.getTextureAttribute(`position`,1)};

    // Check for special value of lineParameters.y which is used by the Renderer when graphics are removed before the
    // VBO is recompacted. If this is the case, then we just project outside of clip space.
    if (lineParameters.y == 0.0) {
      gl_Position = ${Dn};
    }
    else {
      vec4 pos  = view * vec4(position, 1.0);
      vec4 prev = view * vec4(prevPosition, 1.0);
      vec4 next = view * vec4(nextPosition, 1.0);

      bool isJoin = vertexType < 3.0;
  `),ee&&i.main.add(L`vec4 other = isStartVertex ? next : prev;
bool markersHidden = areWorldMarkersHidden(pos.xyz, other.xyz);
if (!isJoin && !markersHidden) {
pos.xyz += normalize(other.xyz - pos.xyz) * getWorldMarkerSize(pos.xyz) * 0.5;
}`),t.include(Sr),w&&i.code.add(L`vec2 computePerspectiveInnerJoin(
vec2 leftDirection,
vec2 rightDirection,
float leftLength,
float rightLength,
float previousWidth,
float currentWidth,
float nextWidth,
float lineSide,
bool isStartVertex
) {
vec2 leftNormal = vec2(leftDirection.y, -leftDirection.x) * lineSide;
vec2 rightNormal = vec2(rightDirection.y, -rightDirection.x) * lineSide;
vec2 segmentOffset = (isStartVertex ? rightNormal : leftNormal) * currentWidth;
if (min(leftLength, rightLength) <= EPS) {
return segmentOffset;
}
vec2 leftEdge = leftDirection + leftNormal * ((currentWidth - previousWidth) / leftLength);
vec2 rightEdge = rightDirection + rightNormal * ((nextWidth - currentWidth) / rightLength);
vec2 offset = (rightNormal - leftNormal) * currentWidth;
float determinant = leftEdge.x * rightEdge.y - leftEdge.y * rightEdge.x;
float determinantScale = length(leftEdge) * length(rightEdge);
const float parallelTolerance = EPS * EPS;
if (!(abs(determinant) > parallelTolerance * determinantScale)) {
return segmentOffset;
}
float leftDistance = (offset.x * rightEdge.y - offset.y * rightEdge.x) / determinant;
float rightDistance = (offset.x * leftEdge.y - offset.y * leftEdge.x) / determinant;
if (!(leftDistance >= -leftLength && leftDistance <= 0.0 &&
rightDistance >= 0.0 && rightDistance <= rightLength)) {
return segmentOffset;
}
return leftNormal * currentWidth + leftDistance * leftEdge;
}`),w&&i.code.add(L`float perspectiveWidthAtOffset(vec2 offset, vec2 segment, float widthAtOrigin, float widthChange) {
float segmentFraction = dot(offset, segment) / max(dot(segment, segment), EPS * EPS);
return widthAtOrigin + segmentFraction * widthChange;
}`),i.code.add(L`
    vec2 computeJoinAndCapDisplacement(
      bool isJoin,
      bool isStartVertex,
      inout vec3 left,
      inout vec3 right,
      float lineSide,
      float lineWidth,
      ${F(w,`vec2 neighborWidths,`)}
      float subdivisionFactor,
      float perspectiveDivisor
    ) {
      float leftLen = length(${F(w,L`left.xy`,L`left`)});
      float rightLen = length(${F(w,L`right.xy`,L`right`)});
      left = leftLen > EPS ? left / leftLen : vec3(0.0);
      right = rightLen > EPS ? right / rightLen : vec3(0.0);

      vec3 capDisplacementDir = vec3(0.0);
      vec3 joinDisplacementDir = vec3(0.0);
      float displacementLen = lineWidth;
      float miterDisplacementLen = lineWidth;
      float innerDisplacementLen = lineWidth;
      bool isOutside = false;
      ${F(w,`vec2 innerDisplacement = vec2(0.0);`)}

      if (isJoin) {
        // Determine if the vertex is on the outside or inside of the join.
        isOutside = (left.x * right.y - left.y * right.x) * lineSide > 0.0;

        // Compute the miter join position first.
        ${F(w,L`
            vec2 bisector = left.xy + right.xy;
            vec2 segmentDirection = isStartVertex ? right.xy : left.xy;
            vec3 joinDirection = vec3(length(bisector) > EPS ? normalize(bisector) : segmentDirection, 0.0);
            joinDisplacementDir = perpendicular(joinDirection);

            if (leftLen > EPS && rightLen > EPS) {
              float nDotSeg = dot(joinDisplacementDir, left);
              displacementLen /= length(nDotSeg * left.xy - joinDisplacementDir.xy);
              miterDisplacementLen = displacementLen;
            }

            innerDisplacement = computePerspectiveInnerJoin(
              left.xy, right.xy, leftLen, rightLen,
              neighborWidths.x, lineWidth, neighborWidths.y,
              isOutside ? -lineSide : lineSide, isStartVertex
            );
            innerDisplacementLen = length(innerDisplacement);
          `,L`
            vec3 joinDirection = normalize(left + right);
            joinDisplacementDir = perpendicular(joinDirection);

            if (leftLen > EPS && rightLen > EPS) {
              float nDotSeg = dot(joinDisplacementDir, left);
              displacementLen /= length(nDotSeg * left - joinDisplacementDir);
              miterDisplacementLen = displacementLen;
              innerDisplacementLen = min(displacementLen, min(leftLen, rightLen) / abs(nDotSeg));

              // Limit displacement of inner vertices.
              if (!isOutside) {
                displacementLen = innerDisplacementLen;
              }
            }
          `)}

        // Compute stretch compensation for feathering.
        ${F(y,L`
          if (subdivisionFactor > 0.0) {
            vIsInsideJoin = 1;
          }
        `)}
        vSubdivisionFactor = isOutside ? subdivisionFactor : 0.5;

        if (miterDisplacementLen > miterLimit * lineWidth) {
          vec2 leftScreenDir = left.xy;
          vec2 rightScreenDir = right.xy;
          float leftScreenLen = length(leftScreenDir);
          float rightScreenLen = length(rightScreenDir);

          if (leftScreenLen > EPS && rightScreenLen > EPS) {
            leftScreenDir /= leftScreenLen;
            rightScreenDir /= rightScreenLen;

            /**
             * Feathering AA needs special considerations on join triangles because these can get stretched a lot at acute angles.
             * We use the triangle height to determine by how much they get stretched.
             */
            float theta = acos(clamp(dot(leftScreenDir, rightScreenDir), -1.0, 1.0));
            /**
             * The argument of cos here is half the angle of a join triangle.
             * We start with one triangle, and every subdivision adds another triangle.
             */
            float subdividedTriangleHeight = (innerDisplacementLen + lineWidth) * cos(theta / (2.0 + 2.0 * NUM_JOIN_SUBDIVISIONS));
            float bevelTriangleHeight = innerDisplacementLen + lineWidth * cos(theta * 0.5);
            float triangleHeight = NUM_JOIN_SUBDIVISIONS > 0.0 ? subdividedTriangleHeight : bevelTriangleHeight;
            vStretchFactor = noPerspectiveWrite(max(triangleHeight / (2.0 * lineWidth), 1.0), perspectiveDivisor);
          }
        }

        if (isOutside && displacementLen > miterLimit * lineWidth) {
          ${F(e.roundJoins,L`
              vec3 startDir = perpendicular(leftLen < EPS ? right : left);
              vec3 endDir = perpendicular(rightLen < EPS ? left : right);
              float factor = ${d?L`min(1.0, subdivisionFactor * ((NUM_JOIN_SUBDIVISIONS + 1.0) / NUM_JOIN_SUBDIVISIONS))`:L`subdivisionFactor`};

              float rotationAngle = acos(clamp(dot(startDir.xy, endDir.xy), -1.0, 1.0));
              joinDisplacementDir = rotateZ(startDir, -lineSide * factor * rotationAngle);
            `,L`
              /**
               * Convert to bevel join if miterLimit is exceeded.
               * Here vertices with a subdivisionFactor > 0 are either START vertices or
               * an additional END vertex to fix line pattern interpolation.
               * The additional vertex is considered to be the END of the previous segment.
               * However, it is pushed to the position of the START of the next segment,
               * so that the entire bevel join will be part of the first segment, pattern-wise.
               */
              vec3 startDir = perpendicular(leftLen < EPS ? right : left);
              vec3 endDir = perpendicular(rightLen < EPS ? left : right);

              ${F(d,L`joinDisplacementDir = (isStartVertex || subdivisionFactor > 0.0) ? endDir : startDir;`,L`joinDisplacementDir = mix(startDir, endDir, subdivisionFactor);`)}
            `)}
          displacementLen = lineWidth;
        }
      } else {
        joinDisplacementDir = perpendicular(isStartVertex ? right : left);
        ${u===0?``:L`capDisplacementDir = vec3((isStartVertex ? -right : left).xy, 0.0);`}
      }

      ${F(w,L`
        if (isJoin && !isOutside) {
          return innerDisplacement;
        }
      `)}
      return (joinDisplacementDir.xy * lineSide + capDisplacementDir.xy) * displacementLen;
    }
  `),i.main.add(L`
      clip(pos, prev, next, ${F(T,L`u0, prevU0, nextU0,`)} isStartVertex);

      vec3 clippedPos = pos.xyz;
      vec3 clippedCenter = mix(pos.xyz, isStartVertex ? next.xyz : prev.xyz, 0.5);

      pos = projectAndScale(pos);
      next = projectAndScale(next);
      prev = projectAndScale(prev);

      vec3 left = (pos.xyz - prev.xyz);
      vec3 right = (next.xyz - pos.xyz);

      float lineSize = getSize(${F(g,`clippedPos`)});
      ${F(d&&g,`float patternLineSize = getSize(clippedCenter);`)}
      ${F(d&&!g,`float patternLineSize = lineSize;`)}

      ${F(_,L`
          ${F(s,L`float lineSizeScreen = lineSize * groundMetersToScreenRatio;`,L`
              float widthPerInverseDepth = lineSize / (metersPerRenderUnit * screenPixelSizePerDistance);
              float lineSizeScreen = widthPerInverseDepth / max(-clippedPos.z, nearFar[0]);
            `)}
          float lineWidth = lineSizeScreen * pixelRatio + aaWidth;
        `,L`
          float lineWidth = lineSize * pixelRatio + aaWidth;
        `)}

      vLineWidth = noPerspectiveWrite(lineWidth, pos.w);
      ${d?L`vLineSizeInv = noPerspectiveWrite(1.0 / ${_?`lineSize`:`max(lineSize, 1.0)`}, pos.w);`:``}
  `),C&&i.main.add(L`
      float isEndVertex = float(!isStartVertex);
      vec3 segmentOrigin = mix(pos.xyz, prev.xyz, isEndVertex);
      vec3 segment = mix(right, left, isEndVertex);
      ${b?L`vec3 segmentEnd = mix(next.xyz, pos.xyz, isEndVertex);`:``}
    `),i.main.add(L`
    vIsInsideJoin = ${y?L`0`:L`float(isInsideJoin)`};
    vStretchFactor = 1.0;
    vSubdivisionFactor = 0.0;
    vJoinCenterLineSDFs = vec2(LARGE_HALF_FLOAT);

    ${F(w,L`
        vec2 neighborWidths = widthPerInverseDepth / max(vec2(prev.w, next.w), vec2(nearFar[0])) * pixelRatio + aaWidth;
      `)}

    vec2 displacementXY = computeJoinAndCapDisplacement(
      isJoin,
      isStartVertex,
      left,
      right,
      lineSide,
      lineWidth,
      ${F(w,`neighborWidths,`)}
      lineParameters.x,
      pos.w
    );
    ${F(w,L`
        // Feathering must use each strip's width at the displaced vertex, not at the original join.
        float leftWidth = perspectiveWidthAtOffset(displacementXY, pos.xy - prev.xy, lineWidth, lineWidth - neighborWidths.x);
        float rightWidth = perspectiveWidthAtOffset(displacementXY, next.xy - pos.xy, lineWidth, neighborWidths.y - lineWidth);
        // Match vJoinCenterLineSDFs: right first, selected when vSubdivisionFactor > 0.5.
        vJoinLineWidths = noPerspectiveWrite(vec2(rightWidth, leftWidth), pos.w);
      `)}
    vec3 segmentDirection = isStartVertex ? right : left;

    /**
     * To prevent z-fighting between layers, we also adjust the z value.
     * We want to ensure that the orientation of the final triangles is the same, regardless of the line width.
     * To do so, the below formula projects the xy displacement onto the original segment direction
     * to find the z-offset necessary so the triangle orientation is independent of the width.
     */
    float displacementZ = dot(displacementXY, segmentDirection.xy) / dot(segmentDirection.xy, segmentDirection.xy) * segmentDirection.z;
    vec3 displacement = vec3(displacementXY, displacementZ);

    float lineDistNorm = noPerspectiveWrite(lineSide, pos.w);

    vLineDistance = lineWidth * lineDistNorm;
    ${S?L`vLineDistanceNorm = lineDistNorm;`:``}

    pos.xyz += displacement;
  `),i.main.add(L`if (isJoin) {
vec2 joinCenterToVertex = displacementXY;
vec2 leftCenterlineDir = left.xy;
vec2 rightCenterlineDir = right.xy;
float leftCenterlineLen = length(leftCenterlineDir);
float rightCenterlineLen = length(rightCenterlineDir);
leftCenterlineDir = leftCenterlineLen > EPS ? leftCenterlineDir / leftCenterlineLen : vec2(1.0, 0.0);
rightCenterlineDir = rightCenterlineLen > EPS ? rightCenterlineDir / rightCenterlineLen : leftCenterlineDir;
vJoinCenterLineSDFs = noPerspectiveWrite(
vec2(
dot(vec2(rightCenterlineDir.y, -rightCenterlineDir.x), joinCenterToVertex),
dot(vec2(leftCenterlineDir.y, -leftCenterlineDir.x), joinCenterToVertex)
),
pos.w
);
}`),b&&i.main.add(L`vec2 segmentDir = normalize(segment.xy);
vSegmentSDF = noPerspectiveWrite((isJoin && isStartVertex) ? LARGE_HALF_FLOAT : (dot(pos.xy - segmentOrigin.xy, segmentDir)), pos.w);
vReverseSegmentSDF = noPerspectiveWrite((isJoin && !isStartVertex) ? LARGE_HALF_FLOAT : (dot(pos.xy - segmentEnd.xy, -segmentDir)), pos.w);`),d&&(s?i.main.add(L`float stippleDistanceToScreenRatio = ${_?`groundMetersToScreenRatio`:`planarDistanceToScreenRatio`};`):i.main.add(L`vec3 segmentCenter = mix((nextPosition + position) * 0.5, (position + prevPosition) * 0.5, isEndVertex);
float stippleDistanceToScreenRatio = computeWorldToScreenRatio(segmentCenter);`),i.main.add(L`
      float segmentLengthScreenDouble = length(segment.xy);
      float segmentLengthScreen = segmentLengthScreenDouble * 0.5;
      float discreteStippleDistanceToScreenRatio = discretizeStippleDistanceToScreenRatio(stippleDistanceToScreenRatio);
      float segmentLengthRender = ${F(_,L`abs(mix(nextU0 - u0, u0 - prevU0, isEndVertex))`,L`length(mix(nextPosition - position, position - prevPosition, isEndVertex))`)};

      ${F(!s||_,L`
          float segmentStartRender = ${F(_,L`mix(u0, prevU0, isEndVertex)`,L`mix(u0, u0 - segmentLengthRender, isEndVertex)`)};
        `)}

      vStipplePatternStretch = stippleDistanceToScreenRatio / discreteStippleDistanceToScreenRatio;
    `),s?i.main.add(L`float segmentLengthPseudoScreen = segmentLengthScreen / pixelRatio * discreteStippleDistanceToScreenRatio / stippleDistanceToScreenRatio;
float startPseudoScreen = u0 * discreteStippleDistanceToScreenRatio - mix(0.0, segmentLengthPseudoScreen, isEndVertex);`):i.main.add(L`float startPseudoScreen = segmentStartRender * discreteStippleDistanceToScreenRatio;
float segmentLengthPseudoScreen = segmentLengthRender * discreteStippleDistanceToScreenRatio;`),i.uniforms.add(new I(`stipplePatternPixelSize`,e=>kr(e))),i.main.add(L`
      float patternLength = patternLineSize * stipplePatternPixelSize;
      vec2 stippleDistanceLimits;

      ${F(_,L`
          stippleDistanceLimits = vec2(segmentStartRender, segmentStartRender + segmentLengthRender);
          vStipplePatternStretch = 1.0;

          ${F(v,L`
              // The v-coordinate used in case of an image pattern.
              bool isLeft = lineSide < 0.0;
              vStippleV = isLeft ? 0.0 : 1.0;
            `)}
        `,L`
          // Compute the coordinates at both start and end of the line segment, because we need both to clamp to in the
          // fragment shader
          stippleDistanceLimits = computeStippleDistanceLimits(startPseudoScreen, segmentLengthPseudoScreen, segmentLengthScreen, patternLength);
        `)}

      vStippleDistance = mix(stippleDistanceLimits.x, stippleDistanceLimits.y, isEndVertex);

      // Adjust the coordinate to the displaced position (the pattern is shortened/overextended on the in/outside of
      // joins)
      if (segmentLengthScreenDouble >= EPS) {
        // Project the actual vertex position onto the line segment. Note that the resulting factor is within [0..1]
        // at the original vertex positions, and slightly outside of that range at the displaced positions
        vec3 stippleDisplacement = pos.xyz - segmentOrigin;
        float stippleDisplacementFactor = dot(segment.xy, stippleDisplacement.xy) / (segmentLengthScreenDouble * segmentLengthScreenDouble);

        // Apply this offset to the actual vertex coordinate (can be screen or pseudo-screen space)
        vStippleDistance += (stippleDisplacementFactor - isEndVertex) * (stippleDistanceLimits.y - stippleDistanceLimits.x);
      }

      ${F(T,L`
          float segmentStartInverseW = 1.0 / mix(pos.w, prev.w, isEndVertex);
          float segmentEndInverseW = 1.0 / mix(next.w, pos.w, isEndVertex);
          vStipplePerspective = noPerspectiveWrite(
            vec4(stippleDistanceLimits, segmentStartInverseW, segmentEndInverseW),
            pos.w
          );
        `)}

      // Cancel out perspective-correct interpolation for screen-space stipple distances.
      vStippleLimitsAndCaps.xy = noPerspectiveWrite(stippleDistanceLimits, pos.w);
      vStippleDistance = noPerspectiveWrite(vStippleDistance, pos.w);

      // Disable stipple distance limits on caps
      vStippleLimitsAndCaps.zw = isJoin ? vec2(0.0) :
               isStartVertex ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    `)),i.main.add(L`
      // Convert back into NDC
      pos.xy = (pos.xy / viewport.zw) * pos.w;
      pos.z = pos.z * pos.w;

      vColor = getColor();
      vColor.a = noPerspectiveWrite(vColor.a, pos.w);

      ${p&&!s?`pos.z -= EPS * pos.w;`:``}

      // transform final position to camera space for slicing
      vpos = (inverseProjectionMatrix * pos).xyz;
      gl_Position = pos;
      forwardObjectAndLayerIdColor();
    }`),t.include(yt,e),t.include(Cr),a.include(We),a.include(St),a.include(ct,e),a.main.add(`discardBySlice(vpos);`),a.code.add(L`
    float lineFeatheringFactor(float lineWidth, float lineDistance) {
      /**
       * Determine whether we are inside the feathering region or not, under
       * consideration of triangle stretch and the distance to the centerline.
       */
      float stretchFactor = float(vIsInsideJoin) > 0.5 ? noPerspectiveRead(vStretchFactor) : 1.0;
      float featherWidth = 2.0;
      // Keep the filter in render-target pixels, including when its two sides overlap on a subpixel stroke.
      float featherStartDistance = lineWidth - featherWidth / stretchFactor;
      float straightLineWidth = ${w?L`noPerspectiveRead(vSubdivisionFactor > 0.5 ? vJoinLineWidths.x : vJoinLineWidths.y)`:`lineWidth`};
      float straightFeatherStartDistance = straightLineWidth - featherWidth;
      float value = abs(lineDistance);
      float feather = (value - featherStartDistance) / (lineWidth - featherStartDistance);
      vec2 joinCenterSDFs = noPerspectiveRead(vJoinCenterLineSDFs);
      float joinCenterDistance = abs(vSubdivisionFactor > 0.5 ? joinCenterSDFs.x : joinCenterSDFs.y);
      float straightFeather = (joinCenterDistance - straightFeatherStartDistance) / featherWidth;
      feather = float(vIsInsideJoin) > 0.5 ? max(feather, straightFeather) : feather;
      float coverage = min(lineWidth - aaWidth, 1.0);
      return clamp(1.0 - feather, 0.0, coverage);
    }
  `),a.main.add(L`
    float lineWidth = noPerspectiveRead(vLineWidth);
    float lineDistance = noPerspectiveRead(vLineDistance);
    ${F(S,L`float lineDistanceNorm = noPerspectiveRead(vLineDistanceNorm);`)}
  `),x&&a.main.add(L`float nominalLineWidth = lineWidth - aaWidth;`),p?a.main.add(L`vec4 albedo = vec4(1.0, 0.0, 1.0, 1.0);
vec4 finalColor = albedo;`):(b&&a.main.add(L`
        float sdf = noPerspectiveRead(min(vSegmentSDF, vReverseSegmentSDF));
        vec2 fragmentPosition = vec2(min(sdf, 0.0), lineDistance);

        float fragmentRadius = length(fragmentPosition);
        float fragmentCapSDF = (fragmentRadius - ${x?`nominalLineWidth`:`lineWidth`}) * 0.5; // Divide by 2 to transform from double pixel scale
        float capCoverage = clamp(0.5 - fragmentCapSDF, 0.0, 1.0);

        if (capCoverage < alphaCutoff) {
          discard;
        }
      `),x?a.main.add(L`vec2 stipplePosition = vec2(
min(getStippleCapDistance(), 0.0) * nominalLineWidth,
lineDistance
);
float stippleRadius = length(stipplePosition);
float stippleCapSDF = (stippleRadius - nominalLineWidth) * 0.5;
float stippleCoverage = clamp(0.5 - stippleCapSDF, 0.0, 1.0);
float lineCoverage = min(lineFeatheringFactor(lineWidth, lineDistance), capCoverage);
float stippleAlpha = lineCoverage > 0.0 ? min(stippleCoverage, lineCoverage) / lineCoverage : 0.0;`):a.main.add(L`float stippleAlpha = getStippleAlpha(lineWidth);`),l!==11&&a.main.add(L`discardByStippleAlpha(stippleAlpha, alphaCutoff);`),a.uniforms.add(new zt(`intrinsicColor`,e=>e.color)).main.add(L`vec4 color = intrinsicColor * vColor;
color.a = noPerspectiveRead(color.a);`),m&&a.uniforms.add(new zt(`innerColor`,e=>e.innerColor??e.color),new I(`innerWidth`,(e,t)=>e.innerWidth*t.camera.pixelRatio)).main.add(L`float distToInner = abs(lineDistance) - innerWidth;
float innerAA = clamp(0.5 - distToInner, 0.0, 1.0);
float innerAlpha = innerColor.a + color.a * (1.0 - innerColor.a);
color = mix(color, vec4(innerColor.rgb, innerAlpha), innerAA);`),a.main.add(`vec4 albedo = blendStipple(color, stippleAlpha);`),f&&(a.uniforms.add(new I(`falloff`,e=>e.falloff)),a.main.add(L`albedo.a *= pow(max(0.0, 1.0 - abs(lineDistanceNorm)), falloff);`)),a.main.add(L`albedo.a *= ${x?`lineCoverage`:`lineFeatheringFactor(lineWidth, lineDistance)`};`),h&&(i.main.add(`vec4 animatedAlphaTimeStamps = ${E.getTextureAttribute(`timeStamps`)};`),t.include($r,e),a.main.add(`albedo.a *= animatedAlpha();`)),c?(r.add(`vnormal`,`vec3`),i.include(Un,e),i.main.add(`vnormal = getLocalUp(vpos, localOrigin);`),t.include(xr,e),a.main.add(`vec4 finalColor = evaluateSceneLightingFragment(vpos, vnormal, albedo);`)):a.main.add(`vec4 finalColor = albedo;`)),a.main.add(L`outputColorHighlightOLID(applySlice(finalColor, vpos), albedo.rgb);`),t}var Pi=Object.freeze(Object.defineProperty({__proto__:null,build:Ni,numRoundJoinSubdivisions:1},Symbol.toStringTag,{value:`Module`})),Fi=class extends At{constructor(e,t){super(e,t,hn(Di())),this.shader=new Ht(Pi,()=>x(()=>import(`./RibbonLine.glsl-BWMOBSCb.js`),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29]),import.meta.url)),this.ignoreUnused=!0,this.primitiveType=t.wireframe?h.LINES:h.TRIANGLE_STRIP}_makePipelineState(e,t){let{output:n,hasOccludees:r}=e;return xn({blending:pt(n,!1,e.emissionDimmingPass),depthTest:ot(n),depthWrite:$t(e),colorWrite:bn,stencilWrite:r?Bt:null,stencilTest:r?t?Jt:It:null,polygonOffset:rt(e)})}initializePipeline(e){if(e.occluder){let{hasOccludees:t}=e;this._occluderPipelineTransparent=xn({blending:yn,polygonOffset:rt(e),depthTest:Ut,depthWrite:null,colorWrite:bn,stencilWrite:null,stencilTest:t?wt:null}),this._occluderPipelineOpaque=xn({blending:yn,polygonOffset:rt(e),depthTest:t?Ut:Pt,depthWrite:null,colorWrite:bn,stencilWrite:t?Ot:null,stencilTest:t?Mt:null}),this._occluderPipelineMaskWrite=xn({blending:null,polygonOffset:rt(e),depthTest:Pt,depthWrite:null,colorWrite:null,stencilWrite:t?Bt:null,stencilTest:t?Jt:null})}return this._occludeePipeline=this._makePipelineState(e,!0),this._makePipelineState(e,!1)}getPipeline(e,t,n){if(n)return this._occludeePipeline;switch(e.occluder){case 11:return this._occluderPipelineTransparent??super.getPipeline(e,t,n);case 10:return this._occluderPipelineOpaque??super.getPipeline(e,t,n);default:e.occluder;case void 0:case null:return this._occluderPipelineMaskWrite??super.getPipeline(e,t,n)}}};Fi=s([T(`esri.views.3d.webgl-engine.shaders.RibbonLineTechnique`)],Fi);var H=class extends Rt{constructor(e){super(),this.spherical=e,this.emissionSource=0,this.pbrMode=0,this.draped=!1,this.shadingEnabled=!1,this.worldSized=!1,this.hasScreenSizePerspective=!1,this.hasVVSize=!1,this.hasVVColor=!1,this.hasVVOpacity=!1,this.hasOccludees=!1,this.occluder=!1,this.receiveShadows=!0,this.hasShadowHighlights=!1,this.receiveAmbientOcclusion=!0,this.receiveGlobalIllumination=!0,this.textureCoordinateType=0,this.hasVVInstancing=!1,this.hasSliceTranslatedView=!0,this.overlayEnabled=!1,this.snowCover=!1,this.renderOccluded=!1,this.useCustomDTRExponentForWater=!1,this.hasColorTexture=!1,this.useFillLights=!1}get lineWidthRequiresPosition(){return this.hasScreenSizePerspective||this.worldSized&&!this.draped}};s([P({count:8})],H.prototype,`emissionSource`,void 0),s([P({count:8})],H.prototype,`pbrMode`,void 0),s([P()],H.prototype,`draped`,void 0),s([P()],H.prototype,`shadingEnabled`,void 0),s([P()],H.prototype,`worldSized`,void 0),s([P()],H.prototype,`hasScreenSizePerspective`,void 0),s([P()],H.prototype,`hasVVSize`,void 0),s([P()],H.prototype,`hasVVColor`,void 0),s([P()],H.prototype,`hasVVOpacity`,void 0),s([P()],H.prototype,`hasOccludees`,void 0),s([P()],H.prototype,`occluder`,void 0),s([P()],H.prototype,`receiveShadows`,void 0),s([P()],H.prototype,`hasShadowHighlights`,void 0),s([P()],H.prototype,`receiveAmbientOcclusion`,void 0),s([P()],H.prototype,`receiveGlobalIllumination`,void 0);var U=class extends H{constructor(){super(...arguments),this.capType=0,this.animation=2,this.polygonOffsetIndex=0,this.numJoinSubdivisions=1,this.polygonOffset=0,this.writeDepth=!1,this.transparent=!1,this.enableOITOffset=!0,this.stippleEnabled=!1,this.stippleOffColorEnabled=!1,this.stipplePreferContinuous=!0,this.roundJoins=!1,this.applyMarkerOffset=!1,this.falloffEnabled=!1,this.innerColorEnabled=!1,this.wireframe=!1,this.imagePattern=!1,this.useFlatJoinVarying=!1}get hasAnimation(){return this.animation!==0}get usePerspectiveCorrectStipple(){return this.worldSized&&!this.draped}};s([P({count:3})],U.prototype,`capType`,void 0),s([P({count:4})],U.prototype,`animation`,void 0),s([P({count:16})],U.prototype,`polygonOffsetIndex`,void 0),s([P({count:8})],U.prototype,`numJoinSubdivisions`,void 0),s([P({count:5})],U.prototype,`polygonOffset`,void 0),s([P()],U.prototype,`writeDepth`,void 0),s([P()],U.prototype,`transparent`,void 0),s([P()],U.prototype,`enableOITOffset`,void 0),s([P()],U.prototype,`stippleEnabled`,void 0),s([P()],U.prototype,`stippleOffColorEnabled`,void 0),s([P()],U.prototype,`stipplePreferContinuous`,void 0),s([P()],U.prototype,`roundJoins`,void 0),s([P()],U.prototype,`applyMarkerOffset`,void 0),s([P()],U.prototype,`falloffEnabled`,void 0),s([P()],U.prototype,`innerColorEnabled`,void 0),s([P()],U.prototype,`wireframe`,void 0),s([P()],U.prototype,`imagePattern`,void 0),s([P()],U.prototype,`useFlatJoinVarying`,void 0);var Ii=class extends Yn{constructor(e,t){super(e,Ri),this.produces=new Map([[2,e=>ln(e)||on(e)&&this.parameters.renderOccluded===8],[3,e=>dn(e)],[10,e=>un(e)&&this.parameters.renderOccluded===8],[11,e=>un(e)&&this.parameters.renderOccluded===8],[4,e=>on(e)&&this.parameters.writeDepth&&this.parameters.renderOccluded!==8],[8,e=>on(e)&&!this.parameters.writeDepth&&this.parameters.renderOccluded!==8],[18,e=>nn(e)]]),this._configuration=new U(t.state.isGlobal),this._isAssumedMetalDriver=t.stage.renderer.renderContext.rctx.isAssumedMetalDriver}updateConfiguration(e){super.updateConfiguration(e),this._configuration.useFlatJoinVarying=!this._isAssumedMetalDriver;let t=this.parameters.stipplePattern!=null&&this.parameters.stippleTexture!=null&&e.output!==10,n=t&&this.parameters.isImagePattern()&&this._configuration.draped,r=this.parameters.usesWorldSizedWidth(n);this._configuration.polygonOffset=this.parameters.polygonOffset,this._configuration.stippleEnabled=t,this._configuration.stippleOffColorEnabled=t&&this.parameters.stippleOffColor!=null,this._configuration.stipplePreferContinuous=t&&this.parameters.stipplePreferContinuous,this._configuration.numJoinSubdivisions=Gi(this.parameters.join,t),this._configuration.hasSlicePlane=this.parameters.hasSlicePlane,this._configuration.roundJoins=this.parameters.join===`round`,this._configuration.capType=this.parameters.cap,this._configuration.applyMarkerOffset=this.parameters.markerParameters!=null&&Wi(this.parameters.markerParameters),this._configuration.polygonOffsetIndex=this.parameters.polygonOffsetIndex,this._configuration.writeDepth=this.parameters.writeDepth,this._configuration.innerColorEnabled=this.parameters.innerWidth>0&&this.parameters.innerColor!=null,this._configuration.falloffEnabled=this.parameters.falloff>0,this._configuration.wireframe=this.parameters.wireframe,this._configuration.animation=this.parameters.animation,this._configuration.emissionSource=+!!this.emissions,this._configuration.hasScreenSizePerspective=!!this.parameters.screenSizePerspective&&!r,this._configuration.worldSized=r,this._configuration.imagePattern=n}get visible(){return this.parameters.color[3]>=.003913894324853229||this.parameters.stipplePattern!=null&&(this.parameters.stippleOffColor?.[3]??0)>.003913894324853229}get emissions(){return this.parameters.emissiveStrength>0?this.parameters.renderOccluded===8?1:2:0}setParameters(e,t){e.animation=this.parameters.animation,super.setParameters(e,t)}intersectRayDraped({attributes:e},t,n,r,i,a,o){if(!t.options.selectionMode)return;let s=this._getLineSize(e,!0),l=n[0],u=n[1],d=Hi(s,a,o,this.parameters.usesWorldSizedWidth()),f=Number.MAX_VALUE,p=0;for(let t of Ui(qi,Ji,this.parameters,e)){let e=l-qi[0],n=u-qi[1],r=Ji[0]-qi[0],i=Ji[1]-qi[1],a=r*e+i*n,o=r*r+i*i,s=c(a/o,0,1),d=r*s-e,m=i*s-n,h=d*d+m*m;h<f&&(f=h,p=t)}f<d*d&&r(i.distance,i.renderDistance,i.normal,p)}intersectRay(e,t,n,r,i,a){let{options:o,camera:s}=n;if(!o.selectionMode||!e.visible||!s)return;if(!fn(t)){ue.getLogger(`esri.views.3d.webgl-engine.materials.RibbonLineMaterial`).error(`intersection assumes a translation-only matrix`);return}let c=this._getLineSize(e.attributes);this.parameters.worldSized?this._intersectRayWithWorldSizedLine(e,t,n,c,a):this._intersectRayWithScreenSizedLine(e,t,n,c,a)}_intersectRayWithScreenSizedLine(e,t,n,r,i){let{camera:a}=n,s=e.attributes,c=s.get(`position`).data,l=Zi;he(l,n.point);let d=r*a.pixelRatio,f=ha*a.pixelRatio,m=d/2+f;o(la[0],l[0]-m,l[1]+m,0),o(la[1],l[0]+m,l[1]+m,0),o(la[2],l[0]+m,l[1]-m,0),o(la[3],l[0]-m,l[1]-m,0);for(let e=0;e<4;e++)if(!a.unprojectFromRenderScreen(la[e],ua[e]))return;je(a.eye,ua[0],ua[1],da),je(a.eye,ua[1],ua[2],fa),je(a.eye,ua[2],ua[3],pa),je(a.eye,ua[3],ua[0],ma);let h=Number.MAX_VALUE,_=0;for(let e of this._forEachTransformedLineSegment(W,G,c,t,Vi(this.parameters,s))){if(k(da,W)<0&&k(da,G)<0||k(fa,W)<0&&k(fa,G)<0||k(pa,W)<0&&k(pa,G)<0||k(ma,W)<0&&k(ma,G)<0)continue;let t=a.projectToRenderScreen(W,Qi),n=a.projectToRenderScreen(G,$i);if(t==null||n==null)continue;if(t[2]<0&&n[2]>0){p(q,W,G);let e=a.frustum,n=-k(e[4],W)/O(q,Se(e[4]));if(N(q,q,n),g(W,W,q),!a.projectToRenderScreen(W,t))continue}else if(t[2]>0&&n[2]<0){p(q,G,W);let e=a.frustum,t=-k(e[4],G)/O(q,Se(e[4]));if(N(q,q,t),g(G,G,q),!a.projectToRenderScreen(G,n))continue}else if(t[2]<0&&n[2]<0)continue;t[2]=0,n[2]=0;let i=Be(t,n,aa),o=Ve(i,l);if(!(o>=h)){if(this.parameters.screenSizePerspective){let e=this.computeScreenSizePerspectiveWidth(i,W,G,l,a,r,f);if(o>=e*e)continue}h=o,A(na,W),A(ra,G),_=e}}if(h<m*m){let{rayBegin:e,rayEnd:t}=n,r=Number.MAX_VALUE;if(He(Be(na,ra,aa),Be(e,t,oa),J)){p(J,J,e);let n=u(J);N(J,J,1/n),r=n/ee(e,t)}i(r,r,J,_)}}_intersectRayWithWorldSizedLine(e,t,n,r,i){let{camera:a,ray:o,metersPerRenderUnit:s}=n,c=e.attributes,l=c.get(`position`).data,u=r/(2*s),d=1/0,f=0;for(let e of this._forEachTransformedLineSegment(W,G,l,t,Vi(this.parameters,c))){let t=Xn(W,G,u,a,o,ia);if(t!=null&&t<d&&(d=t,f=e,A(J,ia),t===0))break}d<1/0&&i(d,d,J,f)}intersectScreenPolygon(e,t,n,r){let{options:i}=n;if(!i.selectionMode||!e.visible)return null;if(!fn(t))return ue.getLogger(`esri.views.3d.webgl-engine.materials.RibbonLineMaterial`).error(`intersection assumes a translation-only matrix`),null;let a=this._getLineSize(e.attributes);return this.parameters.worldSized?this._intersectWorldSizedPolygon(e,t,n,r,a):this._intersectScreenSizedPolygon(e,t,n,r,a)}_intersectScreenSizedPolygon(e,t,n,i,a){let{camera:o,screenPolygonPrimitiveProcessor:s}=n,c=e.attributes,l=c.get(`position`).data,u=ha,d=u*o.pixelRatio,f=new ft(4);for(let e of this._forEachTransformedLineSegment(W,G,l,t,Vi(this.parameters,c)))for(let[t,n]of s.processLineSegment(ga,W,G)){if(!tt(o,t,n,Qi,$i))continue;let s=Be(Qi,$i,aa),c=a/2+u;this.parameters.screenSizePerspective&&(r(Zi,Qi,$i,.5),c=Math.max(c,this.computeScreenSizePerspectiveWidth(s,t,n,Zi,o,a,d)/o.pixelRatio)),o.renderToScreen(Qi,ea),o.renderToScreen($i,ta),vt(i,ea,ta,c)&&(Ue(Be(t,n,oa),o.eye,K),f.updateIfCloserFromValues(ee(o.eye,K),e,K,null))}return f}_intersectWorldSizedPolygon(e,t,n,r,i){let{camera:a,screenPolygonPrimitiveProcessor:o,metersPerRenderUnit:s}=n,{attributes:c}=e,l=c.get(`position`).data,u=i/(2*s),d=new ft(4);for(let e of this._forEachTransformedLineSegment(W,G,l,t,Vi(this.parameters,c)))for(let[t,n]of o.processLineSegment(ga,W,G)){Ue(Be(t,n,oa),a.eye,K);let i=ee(a.eye,K);d.valid&&i>=d.distance||Qn(t,n,u,a,r)&&d.updateIfCloserFromValues(i,e,K,null)}return d}intersectScreenPolygonDraped({attributes:e},t,n,r,i,a){if(!n.options.selectionMode)return null;let o=Hi(this._getLineSize(e,!0),i,a,this.parameters.usesWorldSizedWidth());for(let n of Ui(qi,Ji,this.parameters,e,t))if(vt(r,qi,Ji,o))return new Qt(n);return null}createBufferWriter(){return new zi(Di(this.parameters),ki(this.parameters),this.parameters,this._isAssumedMetalDriver)}createGLMaterial(e){return new Li(e)}validateParameters(e){e.join!==`miter`&&(e.miterLimit=0),e.markerParameters!=null&&(e.markerScale=e.markerParameters.width/e.width)}update(e){return this.parameters.hasAnimation?(this.setParameters({timeElapsed:fe(e.time)},!1),e.dt!==0):!1}computeScreenSizePerspectiveWidth(e,t,n,i,a,o,s){let c=ze(e,i);r(K,t,n,c),Oe(Yi,K,a.viewMatrix);let l=u(Yi),d=this.computeCameraAbsCosAngle(K,a,this._configuration.spherical);return Ki.update(d,l,this.parameters.screenSizePerspective,this.parameters.screenSizePerspectiveMinPixelReferenceSize),Ki.apply(o)*a.pixelRatio/2+s}computeCameraAbsCosAngle(e,t,n){return n?Ae(J,e):o(J,0,0,1),p(Xi,e,t.eye),Ae(Xi,Xi),Math.abs(O(J,Xi))}_getLineSize(e,t=!1){let n=this.parameters.width;if(this.parameters.vvSize){let r=e.get(`sizeFeatureAttribute`).data[0];Number.isNaN(r)?t&&(n*=this.parameters.vvSize.fallback[0]):n*=c(this.parameters.vvSize.offset[0]+r*this.parameters.vvSize.factor[0],this.parameters.vvSize.minSize[0],this.parameters.vvSize.maxSize[0])}else e.has(`size`)&&(n*=e.get(`size`).data[0]);return n}*_forEachTransformedLineSegment(e,t,n,r,i){let a=i?n.length-2:n.length-5;for(let i=0;i<a;i+=3){e[0]=n[i]+r[12],e[1]=n[i+1]+r[13],e[2]=n[i+2]+r[14];let a=(i+3)%n.length;t[0]=n[a]+r[12],t[1]=n[a+1]+r[13],t[2]=n[a+2]+r[14],yield i/3}}},Li=class extends bt{constructor(){super(...arguments),this._stipplePattern=null}dispose(){super.dispose(),this._stippleTextures?.release(this._stipplePattern),this._stipplePattern=null}beginSlot(e){let{stipplePattern:t}=this._material.parameters;return this._stipplePattern!==t&&(this._material.setParameters({stippleTexture:this._stippleTextures.swap(t,this._stipplePattern)}),this._stipplePattern=t),this.getTechnique(Fi,e)}},Ri=class extends qt{constructor(){super(...arguments),this._width=0,this.color=S,this.join=`miter`,this.cap=0,this.miterLimit=5,this.shadingEnabled=!1,this.writeDepth=!0,this.polygonOffset=0,this.polygonOffsetIndex=0,this.stippleTexture=null,this.stipplePreferContinuous=!0,this.markerParameters=null,this.markerScale=1,this.hasSlicePlane=!1,this.vvFastUpdate=!1,this.isClosed=!1,this.falloff=0,this.innerWidth=0,this.wireframe=!1,this.timeElapsed=e(0),this.animation=0,this.animationSpeed=1,this.trailLength=1,this.startTime=e(0),this.endTime=e(1/0),this.worldSized=!1}get width(){return this.isImagePattern()?this.stipplePattern.width:this._width}set width(e){this._width=e}get transparent(){return this.color[3]<1||this.hasAnimation||this.stipplePattern!=null&&(this.stippleOffColor?.[3]??0)<1}get hasAnimation(){return this.animation!==0}usesWorldSizedWidth(e=this.isImagePattern()){return this.worldSized||e}isImagePattern(){return On(this.stipplePattern)&&this.stippleTexture!=null}},zi=class{constructor(e,t,n,r){this.layout=e,this.textureBufferLayout=t,this._parameters=n,this._isAssumedMetalDriver=r,this.numJoinSubdivisions=Gi(this._parameters.join,this._parameters.stipplePattern!=null)}_isClosed(e){return Vi(this._parameters,e)}allocate(e){return this.layout.createBuffer(e)}elementCountTextureBuffer(e){return e.get(`position`).data.length/3+(this._isClosed(e)?3:2)}elementCount(e){let t=e.get(`position`).indices.length/2+1,n=this._isClosed(e),r=n?2:4,i=+!n,a=n?t:t-1,o=this.numJoinSubdivisions*2+(this._isAssumedMetalDriver?8:4);return r+=(a-i)*o,r+=2,this._parameters.wireframe&&(r=2+(r-2)*4),r}write(e,t,n,r,i,a){a!=null&&this._writeTextureBuffer(e,n,a),r!=null&&this._writeVertexBuffer(e,n,r,i)}_writeTextureBuffer(e,t,n){let r=t.get(`position`),i=r.data.length/3,a=this._isClosed(t),{buffer:o,offset:s}=n,c=o.getField(`position`,Ie),l=o.getField(`u0`,Fe),u=o.getField(`sizeFeatureAttribute`,Fe),d=o.getField(`size`,Fe),f=o.getField(`colorFeatureAttribute`,Fe),p=o.getField(`color`,Pe),m=o.getField(`olidColor`,Pe),h=o.getField(`timeStamps`,Ne),g=o.getField(`opacityFeatureAttribute`,Fe),_=t.get(`sizeFeatureAttribute`)?.data,v=t.get(`size`)?.data,y=t.get(`colorFeatureAttribute`)?.data,b=t.get(`color`)?.data,x=t.get(`opacityFeatureAttribute`)?.data,S=t.get(`distanceToStart`)?.data,C=t.get(`timeStamps`);pn(c!==null,`Expected valid position field in texture buffer`),pn(l!==null,`Expected valid u0 field in texture buffer`);let w=0;for(let t=0;t<i;++t){this._getTransformedPosition(ca,r.data,t,e),t>0&&(S==null?w+=ee(sa,ca):w=S[t]??w);let n=s+t+1;if(c.setVec(n,ca),l.set(n,w),A(sa,ca),u&&u.set(n,_?.length===1?_[0]:_?.[t]??0),d&&d.set(n,v?.length===1?v[0]:v?.[t]??1),f&&f.set(n,y?.length===1?y[0]:y?.[t]??0),p){if(b!=null){let e=Math.min(t*4,b.length-4);p.setValues(n,b[e],b[e+1],b[e+2],b[e+3])}else p.setValues(n,1,1,1,1)}g&&g.set(n,x?.length===1?x[0]:x?.[t]??0)}if(h!=null&&C!=null){pn(C.size===4);let e=C.data;for(let t=0;t<i;++t){let n=t*4,r=s+t+1;h.set(r,0,e[n]),h.set(r,1,e[n+1]),h.set(r,2,e[n+2]),h.set(r,3,e[n+3])}}if(a){let e=s,t=s+1,n=s+2,r=s+i,a=r+1,u=r+2;o.copyItem(r,e),o.copyItem(t,a),o.copyItem(n,u),c.getVec(r,sa),c.getVec(t,ca);let d=S?.[i]??w+ee(sa,ca);l.set(a,d)}else{let e=s,t=s+1,n=s+i,r=n+1;o.copyItem(t,e),o.copyItem(n,r)}let T=t.get(`olidColor`);Ke()&&T!=null&&m!=null&&st(T,4,m,s)}_writeVertexBuffer(e,t,n,r){let{buffer:i,offset:a}=n,{layout:o}=this,s=t.get(`position`),c=s.indices,l=s.data.length/3,u=this._isClosed(t),d=l+(u?3:2);c&&c.length!==2*(l-1)&&console.warn(`RibbonLineMaterial does not support indices`);let f=i.getField(`textureElementIndex`,Le);pn(f!=null,`Missing texture buffer index field`),pn(r!=null,`Using a texture layout, but the texture range for this instance was not provided`);let p=r.from;pn(r.numElements===d,`Expected number of elements in TextureBuffer to equal number of points`);let m=new Float32Array(i.buffer),h=new Float16Array(i.buffer),g=new Uint32Array(i.buffer),_=o.stride/4,v=a*_,y=v,b=m.BYTES_PER_ELEMENT/h.BYTES_PER_ELEMENT,x=(e,t,n,r=!1)=>{let i=n+1;g[v]=p+i,v++;let a=v*b;h[a++]=e,h[a++]=t+(r?Math.sign(t)*8:0),v=Math.ceil(a/b)};v+=_;let S=0,C=0;u?(S=0,C=l):(x(1,-4,0),x(1,4,0),S=1,C=l-1);let w=this._isAssumedMetalDriver;for(let e=S;e<C;e++){x(0,-1,e),x(0,1,e),w&&(x(0,-1,e,!0),x(0,1,e,!0));let t=this.numJoinSubdivisions;for(let n=0;n<t;++n){let r=(n+1)/(t+1);x(r,-1,e,w),x(r,1,e,w)}x(1,-2,e,w),x(1,2,e,w),w&&(x(1,-2,e),x(1,2,e))}u?(x(0,-1,C),x(0,1,C)):(x(0,-5,C),x(0,5,C)),Bi(m,y+_,m,y,_),v=Bi(m,v-_,m,v,_),this._parameters.wireframe&&this._addWireframeVertices(i,y,v,_)}_getTransformedPosition(e,t,n,r){let i=n*3;o(e,t[i+0],t[i+1],t[i+2]),r&&Oe(e,e,r)}_addWireframeVertices(e,t,n,r){let i=new Uint8Array(e.buffer,n*Float32Array.BYTES_PER_ELEMENT),a=new Uint8Array(e.buffer,t*Float32Array.BYTES_PER_ELEMENT,(n-t)*Float32Array.BYTES_PER_ELEMENT),o=r*Float32Array.BYTES_PER_ELEMENT,s=0,c=e=>s=Bi(a,e,i,s,o);for(let e=0;e<=a.length-4*o;e+=o*2)c(e),c(e+2*o),c(e+1*o),c(e+2*o),c(e+1*o),c(e+3*o)}};function Bi(e,t,n,r,i){for(let a=0;a<i;a++)n[r++]=e[t++];return r}function Vi(e,t){return e.isClosed?t.get(`position`).indices.length>2:!1}function Hi(e,t,n,r){return r?e/(2*n)+ha*t:(e/2+ha)*t}function*Ui(e,n,r,i,a){let o=i.get(`position`).data,s=Vi(r,i)?o.length-2:o.length-5,c=a?.[0]??0,l=a?.[1]??0;t(e,o[0]+c,o[1]+l);for(let r=3;r<s+3;r+=3){let i=r%o.length;t(n,o[i]+c,o[i+1]+l),yield r/3,he(e,n)}}function Wi(e){return e.anchor===1&&e.hideOnShortSegments&&e.placement===`begin-end`&&e.worldSpace}function Gi(e,t){let n=+!!t;switch(e){case`miter`:case`bevel`:return n;case`round`:return 1+n}}var Ki=new Ct,W=j(),G=j(),qi=D(),Ji=D(),K=j(),Yi=j(),Xi=j(),q=j(),J=j(),Zi=j(),Qi=Te(),$i=Te(),ea=xe(),ta=xe(),na=j(),ra=j(),ia=j(),aa=Re(),oa=Re(),sa=j(),ca=j(),la=[Te(),Te(),Te(),Te()],ua=[j(),j(),j(),j()],da=De(),fa=De(),pa=De(),ma=De(),ha=4,ga=[j(),j()],_a=()=>ue.getLogger(`esri.views.3d.layers.graphics.featureExpressionInfoUtils`);function va(e){return{cachedResult:e.cachedResult,arcade:e.arcade?{func:e.arcade.func,context:e.arcade.modules.arcadeUtils.createExecContext(null,{sr:e.arcade.context.spatialReference}),modules:e.arcade.modules}:null}}async function ya(e,t,r,i){let a=e?.expression;if(typeof a!=`string`)return null;let o=Ea(a);if(o!=null)return{cachedResult:o};let s=await n();C(r);let c=s.arcadeUtils,l=c.createSyntaxTree(a);if(!l)return null;if(c.dependsOnView(l))return i?.error(`Expressions containing '$view' are not supported on ElevationInfo`),{cachedResult:0};let u=c.createFunction(l);return u?{arcade:{modules:s,func:u,context:c.createExecContext(null,{sr:t})}}:null}function ba(e,t,n){return e.arcadeUtils.arcadeFeature.createFromGraphicLikeObject(e.arcadeUtils.createArcadeGeometryFromDehydratedGeometry(t.geometry),t.attributes,n,null)}function xa(e,t){if(e!=null&&!Ta(e)){if(!t||!e.arcade){_a().errorOncePerTick(`Arcade support required but not provided`);return}e.arcade.modules.arcadeUtils.updateExecContext(e.arcade.context,t)}}function Sa(e){if(e!=null){if(Ta(e))return e.cachedResult;let t=e.arcade,n=t?.modules.arcadeUtils.executeFunction(t.func,t.context);return typeof n!=`number`&&(e.cachedResult=0,n=0),n}return 0}function Ca(e,t=!1){let n=e?.featureExpressionInfo,r=n?.expression;return!t&&r!==`0`&&(n=null),n??null}var wa={cachedResult:0};function Ta(e){return e.cachedResult!=null}function Ea(e){return e===`0`?0:null}var Da=class e{constructor(){this._meterUnitOffset=0,this._renderUnitOffset=0,this._unit=`meters`,this._metersPerElevationInfoUnit=1,this._featureExpressionInfoContext=null,this.mode=null,this.centerInElevationSR=null}get featureExpressionInfoContext(){return this._featureExpressionInfoContext}get meterUnitOffset(){return this._meterUnitOffset}get unit(){return this._unit}set unit(e){this._unit=e,this._metersPerElevationInfoUnit=ce(e)}get requiresSampledElevationInfo(){return this.mode!==`absolute-height`}reset(){this.mode=null,this._meterUnitOffset=0,this._renderUnitOffset=0,this._featureExpressionInfoContext=null,this.unit=`meters`}set offsetMeters(e){this._meterUnitOffset=e,this._renderUnitOffset=0}set offsetElevationInfoUnits(e){this._meterUnitOffset=e*this._metersPerElevationInfoUnit,this._renderUnitOffset=0}addOffsetRenderUnits(e){this._renderUnitOffset+=e}geometryZWithOffset(e,t){let n=this.calculateOffsetRenderUnits(t);return this.featureExpressionInfoContext==null?e+n:n}calculateOffsetRenderUnits(e){let t=this._meterUnitOffset,n=this.featureExpressionInfoContext;return n!=null&&(t+=Sa(n)*this._metersPerElevationInfoUnit),t/e.unitInMeters+this._renderUnitOffset}setFromElevationInfo(e){this.mode=e.mode,this.unit=ge(e.unit)?e.unit:`meters`,this.offsetElevationInfoUnits=e.offset??0}setFeatureExpressionInfoContext(e){this._featureExpressionInfoContext=e}updateFeatureExpressionInfoContextForGraphic(e,t,n){e.arcade?(this._featureExpressionInfoContext=va(e),this.updateFeatureExpressionFeature(t,n)):this._featureExpressionInfoContext=e}updateFeatureExpressionFeature(e,t){let n=this.featureExpressionInfoContext;n?.arcade&&(n.cachedResult=void 0,xa(this._featureExpressionInfoContext,e.geometry?ba(n.arcade.modules,e,t):null))}static fromElevationInfo(t){let n=new e;return t!=null&&n.setFromElevationInfo(t),n}};function Oa(e,t){return e.size===t?new ka(e):null}var ka=class{constructor(e){this._attribute=e}get count(){return this._attribute.indices.length}get(e,t=0){let{data:n,indices:r,stride:i}=this._attribute;return n[r[e]*i+t]}getVec(e,t){let{data:n,indices:r,size:i,stride:a}=this._attribute,o=r[e]*a;for(let e=0;e<i;e++)t[e]=n[o+e];return t}};function Aa(e,t){return Pa(e,t,1,Oa)}function ja(e,t){return Pa(e,t,2,Oa)}function Ma(e,t){return Pa(e,t,3,Oa)}function Na(e,t){return Pa(e,t,4,Oa)}function Pa(e,t,n,r){if(e.type===1){let{vertex:r}=e.buffers,i=r.layout.fields.get(t);return i==null||i.constructor.ElementCount!==n?null:r.getField(t,i.constructor)}let i=e.attributes.get(t);return i==null?null:r(i,n)}var Fa=class extends et{constructor(){super(...arguments),this.primitiveVertexCount=1}computeAttachmentOrigin(e,t,n){return it(e,t,n)}},Y=class extends Rt{constructor(e,t){super(),this.spherical=e,this.polygonOffset=0,this.enableOITOffset=!1,this.screenCenterOffsetUnitsEnabled=!1,this.signedDistanceFieldEnabled=!1,this.sampleSignedDistanceFieldTexelCenter=!1,this.hasVVSize=!1,this.hasVVColor=!1,this.hasVerticalOffset=!1,this.hasScreenSizePerspective=!1,this.hasRotation=!1,this.debugDrawLabelBorder=!1,this.depthTestEnabled=!0,this.pixelSnappingEnabled=!0,this.draped=!1,this.occludedFragmentFade=!1,this.hasOcclusionTexture=!1,this.hasFocusAreaStyle=!1,this.hasVertexColor=!0,this.hasVertexSize=!0,this.hasVertexRotation=!0,this.hasVertexUVi=!0,this.hasVertexCenterOffset=!0,this.olidColorInstanced=!1,this.textureCoordinateType=0,this.emissionSource=0,this.hasVVInstancing=!1,this.snowCover=!1,this.renderOccluded=!1,this.transparentOccluded=t}};s([P()],Y.prototype,`transparentOccluded`,void 0),s([P({count:5})],Y.prototype,`polygonOffset`,void 0),s([P()],Y.prototype,`enableOITOffset`,void 0),s([P()],Y.prototype,`screenCenterOffsetUnitsEnabled`,void 0),s([P()],Y.prototype,`signedDistanceFieldEnabled`,void 0),s([P()],Y.prototype,`sampleSignedDistanceFieldTexelCenter`,void 0),s([P()],Y.prototype,`hasVVSize`,void 0),s([P()],Y.prototype,`hasVVColor`,void 0),s([P()],Y.prototype,`hasVerticalOffset`,void 0),s([P()],Y.prototype,`hasScreenSizePerspective`,void 0),s([P()],Y.prototype,`hasRotation`,void 0),s([P()],Y.prototype,`debugDrawLabelBorder`,void 0),s([P()],Y.prototype,`depthTestEnabled`,void 0),s([P()],Y.prototype,`pixelSnappingEnabled`,void 0),s([P()],Y.prototype,`draped`,void 0),s([P()],Y.prototype,`occludedFragmentFade`,void 0),s([P()],Y.prototype,`hasOcclusionTexture`,void 0),s([P()],Y.prototype,`hasFocusAreaStyle`,void 0),s([P()],Y.prototype,`hasVertexColor`,void 0),s([P()],Y.prototype,`hasVertexSize`,void 0),s([P()],Y.prototype,`hasVertexRotation`,void 0),s([P()],Y.prototype,`hasVertexUVi`,void 0),s([P()],Y.prototype,`hasVertexCenterOffset`,void 0);var Ia=class extends Fa{constructor(e,t,n=!1){super(e,po),this.produces=new Map([[12,e=>tn(e)&&!this.parameters.drawAsLabel&&!this._configuration.transparentOccluded],[13,e=>tn(e)&&!this.parameters.drawAsLabel&&this._configuration.transparentOccluded],[14,e=>tn(e)&&this.parameters.drawAsLabel],[18,e=>this.parameters.draped&&tn(e)]]),this._visible=!0,this._configuration=new Y(t,n)}updateConfiguration(e){super.updateConfiguration(e);let{parameters:t,_configuration:n}=this,r=t.draped;n.enableOITOffset=e.enableOITOffset,n.hasSlicePlane=this.parameters.hasSlicePlane,n.hasVerticalOffset=!!this.parameters.verticalOffset,n.hasScreenSizePerspective=!!this.parameters.screenSizePerspective,n.screenCenterOffsetUnitsEnabled=this.parameters.centerOffsetUnits===`screen`,n.polygonOffset=this.parameters.polygonOffset,n.draped=r,n.pixelSnappingEnabled=this.parameters.pixelSnappingEnabled,n.signedDistanceFieldEnabled=this.parameters.textureIsSignedDistanceField,n.sampleSignedDistanceFieldTexelCenter=this.parameters.sampleSignedDistanceFieldTexelCenter,n.hasRotation=this.parameters.hasRotation,n.hasVVSize=!!this.parameters.vvSize,n.hasVVColor=!!this.parameters.vvColor,n.occludedFragmentFade=!r&&!!this.parameters.occludedFragmentOpacity,n.hasFocusAreaStyle=this.parameters.focusAreaStyle!=null,n.depthTestEnabled=this.parameters.depthEnabled,n.hasVertexColor=this.parameters.hasVertexColor,n.hasVertexSize=this.parameters.hasVertexSize,n.hasVertexRotation=this.parameters.hasVertexRotation,n.hasVertexUVi=this.parameters.hasVertexUVi,n.hasVertexCenterOffset=this.parameters.hasVertexCenterOffset,on(e.output)&&(n.debugDrawLabelBorder=!!Kt.LABELS_SHOW_BORDER),n.hasOcclusionTexture=!t.drawAsLabel&&n.transparentOccluded&&en(e.output)}intersectRay(e,t,n,r,i,a){let{options:{selectionMode:o,hud:s,excludeLabels:c},point:l,camera:d}=n,{parameters:f}=this;if(o&&s&&(!c||!f.isLabel)&&e.visible&&l&&d){for(let{renderScreenPosition:r,screenSize:i,pixelRatioTolerance:o,halfOutlineSize:s,rotationAngle:c,anchor:p,centerView:m}of this._forEachScreenSpaceHUDInstance(oo,e,t,d))if(Ba(l,r[0],r[1],i,o,s,c,f,p)){let e=n.ray;if(Ga[0]=l[0],Ga[1]=l[1],Ga[2]=r[2],d.unprojectFromRenderScreen(Ga,X)){let t=j();A(t,e.direction);let n=1/u(t);N(t,t,n);let r=ee(e.origin,X)*n,i=j();Oe(i,m,d.inverseViewMatrix),a(r,r,t,-1,i)}}}}*_forEachScreenSpaceHUDInstance(e,t,n,r){let{parameters:i}=this,a=Ma(t,`position`),s=ja(t,`size`),c=Ma(t,`normal`),l=Aa(t,`rotation`),u=Ma(t,`centerOffset`),d=Na(t,`featureAttribute`),f=i.size,m=se(Ya,n),h=i.centerOffsetUnits===`screen`;for(let t=0;t<a.count;t++){let{scaleX:g,scaleY:_}=ho(d?.getVec(t,Za)??null,i,r.pixelRatio);if(a.getVec(t,X),Oe(X,X,n),Oe(X,X,r.viewMatrix),u?u.getVec(t,Q):o(Q,0,0,0),!h&&(X[0]+=Q[0],X[1]+=Q[1],Q[2]!==0)){let e=Q[2];Ae(Q,X),p(X,X,N(Q,Q,e))}c.getVec(t,Wa),pe(Wa,Wa,m);let{normal:v,cosAngle:y}=za(Wa,r,co),b=_o(i,X,y,r,Ua);if(M(X,X,v,b),r.applyProjection(X,Z),Z[0]>-1){h&&(Q[0]||Q[1])&&(Z[0]+=Q[0]*r.pixelRatio,Q[1]!==0&&(Z[1]+=Ua.alignmentEvaluator.apply(Q[1])*r.pixelRatio),r.unapplyProjection(Z,X)),Z[0]+=i.screenOffset[0]*r.pixelRatio,Z[1]+=i.screenOffset[1]*r.pixelRatio,Z[0]=Math.floor(Z[0]),Z[1]=Math.floor(Z[1]),$[0]=f[0],$[1]=f[1],s!=null&&($[0]*=s.get(t,0),$[1]*=s.get(t,1)),Ua.evaluator.applyVec2($,$);let n=0;i.textureIsSignedDistanceField&&(n=Math.min(i.outlineSize,.5*$[0])*r.pixelRatio/2),$[0]*=g,$[1]*=_,A(e.centerView,X),o(e.renderScreenPosition,Z[0],Z[1],Z[2]),he(e.screenSize,$),e.pixelRatioTolerance=lo*r.pixelRatio,e.halfOutlineSize=n,e.rotationAngle=i.rotation+(l?.get(t)??0),e.anchor=Nn(i),yield e}}}*_forEachDrapedHUDInstance(e,t,n){let r=Ma(t,`position`),i=ja(t,`size`),a=Aa(t,`rotation`),o=Na(t,`featureAttribute`),s=this.parameters,c=s.size;e.pixelRatioTolerance=uo*n,e.anchor=Nn(s);for(let t=0;t<r.count;t++){let{scaleX:l,scaleY:u}=ho(o?.getVec(t,Za)??null,s,n);e.x=r.get(t,0),e.y=r.get(t,1),$[0]=c[0],$[1]=c[1],i!=null&&($[0]*=i.get(t,0),$[1]*=i.get(t,1)),e.halfOutlineSize=0,s.textureIsSignedDistanceField&&(e.halfOutlineSize=Math.min(s.outlineSize,.5*$[0])*n/2),$[0]*=l,$[1]*=u,he(e.screenSize,$),e.rotationAngle=s.rotation+(a?.get(t)??0),yield e}}intersectRayDraped(e,t,n,r,i,a){let o=this.parameters;for(let{x:t,y:s,screenSize:c,pixelRatioTolerance:l,halfOutlineSize:u,rotationAngle:d,anchor:f}of this._forEachDrapedHUDInstance(so,e,a))Ba(n,t,s,c,l,u,d,o,f)&&r(i.distance,i.renderDistance,i.normal,-1)}intersectScreenPolygonDraped(e,t,n,r,i){if(!n.options.selectionMode||n.options.excludeLabels&&this.parameters.isLabel)return null;let a=this.parameters;for(let{x:n,y:o,screenSize:s,pixelRatioTolerance:c,halfOutlineSize:l,rotationAngle:u,anchor:d}of this._forEachDrapedHUDInstance(so,e,i))if(Va(r,n+t[0],o+t[1],s,c,l,u,a,d,!1))return new Qt(-1);return null}intersectScreenPolygon(e,t,n,r){let{options:{selectionMode:i,hud:a,excludeLabels:o},camera:s}=n,{parameters:c}=this;if(!i||!a||o&&c.isLabel||!e.visible||t==null)return null;let l=new ft(1),u=1/s.pixelRatio;for(let{renderScreenPosition:i,screenSize:a,pixelRatioTolerance:o,halfOutlineSize:d,rotationAngle:f,anchor:p,centerView:m}of this._forEachScreenSpaceHUDInstance(oo,e,t,s)){let e=Oe(X,m,s.inverseViewMatrix);if(!n.screenPolygonPrimitiveProcessor?.validatePoint(e))continue;let t=i[0]*u,h=(s.fullHeight-i[1])*u;if(ro[0]=a[0]*u,ro[1]=a[1]*u,Va(r,t,h,ro,o*u,d*u,f,c,p,!0)){let t=ee(s.eye,e);l.updateIfCloserFromValues(t,-1,e,null)}}return l.valid?l:null}createBufferWriter(){return new mo(this.parameters)}createPrimitivePositionReader(e,t){pn(t!=null,`HUD geometry requires instancing`);let n=e.vertex.getField(`position`,Ie);return e=>n.getVec(0,e)}applyShaderOffsets(e,t,n,r,i,a,o,s){pe(Ka,n,se(Ya,r));let c=za(Ka,o,co),l=go(u(t),o),d=_o(this.parameters,t,c.cosAngle,o,s);M(t,t,c.normal,d+l),M(e,e,Ka,d+l);let f=a+d;this._applyPolygonOffsetView(t,c,f,o,t),this._applyCenterOffsetView(t,i,t)}applyShaderOffsetsNDC(e,t,n,r,i,a){return this._applyCenterOffsetNDC(e,t,r,i),a!=null&&A(a,i),this._applyPolygonOffsetNDC(i,n,r,i),i}_applyPolygonOffsetView(e,t,n,r,i){let a=r.aboveGround?1:-1,o=Math.sign(n);o===0&&(o=a);let s=a*o;if(this.parameters.shaderPolygonOffset<=0)return A(i,e);let l=c(Math.abs(t.cosAngle),.01,1),u=1-Math.sqrt(1-l*l)/l/r.viewport[2];return s>0?N(i,e,u):N(i,e,1/u),i}_applyCenterOffsetView(e,t,n){let r=this.parameters.centerOffsetUnits!==`screen`;return n!==e&&A(n,e),r&&(n[0]+=t[0],n[1]+=t[1],t[2]&&(Ae(Wa,n),me(n,n,N(Wa,Wa,t[2])))),n}_applyCenterOffsetNDC(e,t,n,r){let i=this.parameters.centerOffsetUnits!==`screen`;return r!==e&&A(r,e),i||(r[0]+=t[0]/n.fullWidth*2,r[1]+=t[1]/n.fullHeight*2),r}_applyPolygonOffsetNDC(e,t,n,r){let i=this.parameters.shaderPolygonOffset;if(e!==r&&A(r,e),i){let e=n.aboveGround?1:-1,a=e*Math.sign(t);r[2]-=(a||e)*i}return r}set visible(e){this._visible=e}get visible(){let{color:e,outlineSize:t,outlineColor:n}=this.parameters,r=e[3]>=.003913894324853229||t>=.003913894324853229&&n[3]>=.003913894324853229;return this._visible&&r}createGLMaterial(e){return new La(e)}calculateRelativeScreenBounds(e,t,n=_()){return Ra(this.parameters,e,t,n),n[2]=n[0]+e[0],n[3]=n[1]+e[1],n}},La=class extends Gn{constructor(e){super({...e,...e.material.parameters})}beginSlot(e){return this.updateTexture(this._material.parameters.textureId),this._material.setParameters(this.textureBindParameters),this.getTechnique(jn,e)}};function Ra(e,t,n,r){r[0]=e.anchorPosition[0]*-t[0]+e.screenOffset[0]*n,r[1]=e.anchorPosition[1]*-t[1]+e.screenOffset[1]*n}function za(e,t,n){return Oe(n.normal,e,t.viewInverseTransposeMatrix),n.cosAngle=O(n.normal,fo),n}function Ba(e,n,r,i,a,o,s,c,u){let d=Ha(n,r,i,a,o,c,u,Qa);return t(Ja,n,r),te(qa,e,Ja,l(s)),qa[0]>d[0]&&qa[0]<d[2]&&qa[1]>d[1]&&qa[1]<d[3]}function Va(e,n,r,i,a,o,s,c,u,d){let f=Ha(n,r,i,a,o,c,u,Qa,d);if(t($a,f[0],f[1]),t(eo,f[2],f[1]),t(to,f[2],f[3]),t(no,f[0],f[3]),s!==0){let e=l(s);t(Ja,n,r),te($a,$a,Ja,e),te(eo,eo,Ja,e),te(to,to,Ja,e),te(no,no,Ja,e),oe(f),v(f,$a),v(f,eo),v(f,to),v(f,no)}return _t(e,f)?gt(e,$a,eo,to)||gt(e,$a,to,no):!1}function Ha(e,t,n,r,i,a,o,s,c=!1){let l=e-r-n[0]*o[0],u=l+n[0]+2*r,d=c?1-o[1]:o[1],f=t-r-n[1]*d,p=f+n[1]+2*r,m=a.distanceFieldBoundingBox;return a.textureIsSignedDistanceField&&m!=null&&(l+=n[0]*m[0],f+=n[1]*(c?1-m[3]:m[1]),u-=n[0]*(1-m[2]),p-=n[1]*(c?m[1]:1-m[3]),l-=i,u+=i,f-=i,p+=i),s[0]=l,s[1]=f,s[2]=u,s[3]=p,s}var Ua=new dt,X=j(),Wa=j(),Z=ke(),Ga=Te(),Ka=j(),qa=D(),Ja=D(),Ya=be(),Q=j(),Xa=j(),Za=ke(),Qa=_(),$a=D(),eo=D(),to=D(),no=D(),ro=D(),io=class{constructor(){this.renderScreenPosition=j(),this.screenSize=D(),this.centerView=j(),this.pixelRatioTolerance=0,this.halfOutlineSize=0,this.rotationAngle=0,this.anchor=D()}},ao=class{constructor(){this.x=0,this.y=0,this.screenSize=D(),this.pixelRatioTolerance=0,this.halfOutlineSize=0,this.rotationAngle=0,this.anchor=D()}},oo=new io,so=new ao,co={normal:j(),cosAngle:0},lo=1,uo=2,$=d(0,0),fo=ae(0,0,1),po=class extends Hn{constructor(){super(...arguments),this.renderOccluded=1,this.testsTransparentRenderOrder=0,this.isDecoration=!1,this.color=S,this.size=E,this.polygonOffset=0,this.anchorPosition=d(.5,.5),this.screenOffset=[0,0],this.shaderPolygonOffset=1e-5,this.textureIsSignedDistanceField=!1,this.sampleSignedDistanceFieldTexelCenter=!1,this.outlineColor=S,this.outlineSize=0,this.distanceFieldBoundingBox=ke(),this.rotation=0,this.hasRotation=!1,this.vvSizeEnabled=!1,this.vvSize=null,this.vvColor=null,this.vvOpacity=null,this.hasVertexColor=!1,this.hasVertexSize=!1,this.hasVertexRotation=!1,this.hasVertexUVi=!1,this.hasVertexCenterOffset=!1,this.hasSlicePlane=!1,this.pixelSnappingEnabled=!0,this.centerOffsetUnits=`world`,this.drawAsLabel=!1,this.depthEnabled=!0,this.focusAreaStyle=null,this.draped=!1,this.isLabel=!1}get hasVVSize(){return!!this.vvSize}get hasVVColor(){return!!this.vvColor}get hasVVOpacity(){return!!this.vvOpacity}},mo=class{constructor(e){this.baseInstanceLayout=kn,this.layout=An(e)}elementCount(e){return e.get(`position`).indices.length}elementCountBaseInstance(e){return e.get(`uv0`).indices.length}write(e,t,n,r){if(r==null)return;let{buffer:i,offset:a}=r,{position:o,normal:s,color:c,size:l,rotation:u,centerOffset:d,groundDistance:f,featureAttribute:p,uvi:m,olidColor:h}=i;Je(n.get(`position`),e,o,a),Zt(n.get(`normal`),t,s,a);let g=n.get(`position`).indices.length;if(m){let e=n.get(`uvi`)?.data;if(e&&e.length>=4){let[t,n,r,i]=e;for(let e=0;e<g;++e){let o=a+e;m.setValues(o,t,n,r,i)}}}if(c&&st(n.get(`color`),4,c,a),l&&nt(n.get(`size`),l,a),u&&Ge(n.get(`rotation`),u,a),d&&(n.get(`centerOffset`)?lt(n.get(`centerOffset`),d,a):Ze(d,a,g)),n.get(`groundDistance`)?Ge(n.get(`groundDistance`),f,a):Ze(f,a,g),p&&(n.get(`featureAttribute`)?$e(n.get(`featureAttribute`),p,a):Ze(p,a,g)),h!=null){let e=n.get(`olidColor`);e==null?Ze(h,a,g):st(e,4,h,a)}}writeBaseInstance(e,t){let{uv0:n}=t;nt(e.get(`uv0`),n,0)}rebaseBuffers(e,t){if(t==null)return;let{buffer:n,offset:r}=t;n.copyFrom(e.vertex,0,r)}};function ho(e,t,n){return e==null||t.vvSize==null?{scaleX:n,scaleY:n}:(Dt(Xa,t,e),{scaleX:Xa[0]*n,scaleY:Xa[1]*n})}function go(e,t){let n=t.computeRenderPixelSizeAtDistance(e)*Mn;return(t.aboveGround?1:-1)*n}function _o(e,t,n,r,i){if(!e.verticalOffset?.screenLength){let r=u(t);return i.update(n,r,e.screenSizePerspective,e.screenSizePerspectiveMinPixelReferenceSize,e.screenSizePerspectiveAlignment,null),0}let a=u(t),o=e.screenSizePerspectiveAlignment??e.screenSizePerspective,s=xt(r,a,e.verticalOffset,n,o,e.screenSizePerspectiveMinPixelReferenceSize);return i.update(n,a,e.screenSizePerspective,e.screenSizePerspectiveMinPixelReferenceSize,e.screenSizePerspectiveAlignment,null),s}export{Yn as C,Jn as S,Nr as _,Ca as a,xr as b,Ni as c,Ci as d,Xr as f,Mr as g,Pr as h,ya as i,Mi as l,jr as m,Da as n,Ii as o,Yr as p,wa as r,H as s,Ia as t,Ei as u,Sr as v,gr as x,Cr as y};