const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./DefaultMaterial.glsl-onow7qsd.js","./VertexColor.glsl-BFjjKR-Y.js","./index-CRVjHbvR.js","./index-BqPuxgaN.css","./projectPointToVector-KoOkNTeV.js","./computeTranslationToOriginAndRotation-hc44Azfu.js","./BufferView-PvwGQwql.js","./Indices-BiJFqnTm.js","./lineSegment-CLV-wYM5.js","./projectVectorToVector-Cd1kmcg_.js","./orientedBoundingBox-CGtxa6p6.js","./quat-PW3qvQNE.js","./getEmissions.glsl-i8hqliW_.js","./NoParameters-ZDc3QXO4.js","./VertexElementDescriptor-DVcI4qMB.js","./InterleavedLayout-B_AJSOm4.js","./types-Ct5BpG05.js","./VertexAttributeLocations-DJ17ZS2e.js","./AlphaCutoff-CJZts_CI.js","./HUDIntersectorResult-oj35D6Rc.js","./RenderingContext-CZdXEcWr.js","./ProgramCache-CHltTbeU.js","./VertexArrayObject-Dg5R4XbI.js","./VertexBuffer-BiPjlXfF.js","./frustumPlanes-DsNvGIPq.js","./GLTextureMaterial-CEp05w96.js","./doublePrecisionUtils-Dgo1QQI5.js","./RealisticTree.glsl-ydAQh7JE.js"])))=>i.map(i=>d[i]);
import{Cv as e,D_ as t,Ds as n,EN as r,Hk as i,Iv as a,Lv as o,Nv as s,SC as c,SP as l,T_ as u,Tj as d,Uk as f,Um as ee,_A as p,_C as te,__ as ne,_w as re,av as m,aw as h,bC as ie,bP as ae,dv as oe,fv as se,iw as g,kv as ce,mw as le,nw as _,ow as ue,pC as v,pv as de,rv as fe,tS as pe,v_ as me,wa as he,ws as ge,xA as _e,xv as ve,zv as ye}from"./index-CRVjHbvR.js";import{S as be,a as y,c as xe,d as Se,f as b,g as x,i as S,j as C,m as w,o as T,p as E,s as D}from"./getEmissions.glsl-i8hqliW_.js";import{T as Ce,_ as we,a as Te,c as Ee,h as De,i as Oe,l as ke,m as Ae,o as je,p as Me,r as Ne,s as Pe,t as Fe,u as Ie,w as Le,y as Re}from"./GLTextureMaterial-CEp05w96.js";import{B as ze,Bt as Be,Ct as O,Ft as Ve,G as He,Jt as k,Lt as Ue,Mt as A,Q as We,Rt as Ge,Sn as Ke,St as qe,X as Je,Yt as Ye,Z as Xe,_t as j,a as Ze,bn as Qe,c as $e,dn as et,dt as M,en as tt,et as N,gt as nt,h as rt,ht as it,i as at,jt as ot,ln as st,m as ct,mt as lt,n as P,nn as ut,o as dt,pn as ft,r as pt,s as mt,sn as ht,t as gt,u as _t,un as vt,vt as yt,wt as F,zt as bt}from"./VertexColor.glsl-BFjjKR-Y.js";import{a as xt,t as St}from"./AlphaCutoff-CJZts_CI.js";import{t as Ct}from"./DefaultBufferWriter-C0mBmXfo.js";import{i as I,n as L,s as R}from"./InterleavedLayout-B_AJSOm4.js";import{E as wt,P as z,a as Tt}from"./BufferView-PvwGQwql.js";import{t as Et}from"./VertexBuffer-BiPjlXfF.js";import{n as Dt}from"./pbrUtils-C-Xrr5FL.js";import{a as Ot,n as kt,r as At}from"./doublePrecisionUtils-Dgo1QQI5.js";import"./NoParameters-ZDc3QXO4.js";import{a as jt,o as Mt,r as Nt}from"./RenderingContext-CZdXEcWr.js";function B(e,t){switch(e.fragment.code.add(E`vec3 screenDerivativeNormal(vec3 positionView) {
return normalize(cross(dFdx(positionView), dFdy(positionView)));
}`),t.normalType){case 1:e.attributes.add(`normalCompressed`,`vec2`),e.vertex.code.add(E`vec3 decompressNormal(vec2 normal) {
float z = 1.0 - abs(normal.x) - abs(normal.y);
return vec3(normal + sign(normal) * min(z, 0.0), z);
}
vec3 normalModel() {
return decompressNormal(normalCompressed);
}`);break;case 0:e.attributes.add(`normal`,`vec3`),e.vertex.code.add(E`vec3 normalModel() {
return normal;
}`);break;default:t.normalType;case 2:case 3:}}function Pt(e,t){let{vertex:n,varyings:r}=e;switch(t.normalType){case 0:case 1:e.include(B,t),r.add(`vNormalWorld`,`vec3`),r.add(`vNormalView`,`vec3`),n.uniforms.add(new M(`transformNormalViewFromGlobal`,e=>e.transformNormalViewFromGlobal)),n.code.add(E`void forwardNormal() {
vNormalWorld = normalModel();
vNormalView = transformNormalViewFromGlobal * vNormalWorld;
}`);break;case 2:e.vertex.code.add(E`void forwardNormal() {}`);break;default:t.normalType;case 3:}}var Ft=class extends at{constructor(){super(...arguments),this.transformNormalViewFromGlobal=_()}},It=class extends pt{constructor(){super(...arguments),this.toMapSpace=ge()}},Lt=class{constructor(e,t,n){this.elementSize=t.stride,this._buffer=new Et(e,R(t,1)),this.resize(n)}destroy(){this._buffer.dispose()}get capacity(){return this._capacity}get array(){return this._array}get buffer(){return this._buffer}get usedMemory(){return this._array.byteLength+this._buffer.usedMemory}copyRange(e,t,n,r=0){let i=new Uint8Array(this.array,e*this.elementSize,(t-e)*this.elementSize);new Uint8Array(n.array,r*this.elementSize).set(i)}transferAll(){this._buffer.setData(this._array)}transferRange(e,t){let n=e*this.elementSize,r=t*this.elementSize;this._buffer.setSubData(new Uint8Array(this._array),n,n,r)}resize(e){let t=e*this.elementSize,n=new ArrayBuffer(t);this._array&&(e>=this._capacity?new Uint8Array(n).set(new Uint8Array(this._array)):new Uint8Array(n).set(new Uint8Array(this._array).subarray(0,e*this.elementSize))),this._array=n,this._buffer.setSize(t),this._capacity=e}},Rt=class{constructor(e){this.localTransform=e.localTransform,this.globalTransform=e.globalTransform,this.modelOrigin=e.modelOrigin,this.model=e.instanceModel,this.modelNormal=e.instanceModelNormal,this.modelScaleFactors=e.modelScaleFactors,this.boundingSphere=e.boundingSphere,this.featureAttribute=e.getField(`instanceFeatureAttribute`,wt),this.color=e.getField(`instanceColor`,z),this.olidColor=e.getField(`instanceOlidColor`,z),this.state=e.getField(`state`,Tt),this.lodLevel=e.getField(`lodLevel`,Tt)}},V=class extends _e{constructor(e,t){super(e),this.events=new p,this._capacity=0,this._size=0,this._next=0,this._highlightOptionsMap=new Map,this._highlightOptionsMapPrev=new Map,this._layout=Vt(t),this._capacity=64,this._buffer=this._layout.createBuffer(this._capacity),this._view=new Rt(this._buffer)}get capacity(){return this._capacity}get size(){return this._size}get view(){return this._view}addInstance(){this._size+1>this._capacity&&this._grow();let e=this._findSlot();return this._view.state.set(e,1),this._size++,this.events.emit(`instances-changed`),e}removeInstance(e){let t=this._view.state;I(e>=0&&e<this._capacity&&!!(t.get(e)&1),`invalid instance handle`),this._getStateFlag(e,18)?this._setStateFlags(e,32):this.freeInstance(e),this.events.emit(`instances-changed`)}freeInstance(e){let t=this._view.state;I(e>=0&&e<this._capacity&&!!(t.get(e)&1),`invalid instance handle`),t.set(e,0),this._size--}setLocalTransform(e,t,n=!0){this._view.localTransform.setMat(e,t),n&&this.updateModelTransform(e)}getLocalTransform(e,t){this._view.localTransform.getMat(e,t)}setGlobalTransform(e,t,n=!0){this._view.globalTransform.setMat(e,t),n&&this.updateModelTransform(e)}getGlobalTransform(e,t){this._view.globalTransform.getMat(e,t)}updateModelTransform(t){let n=this._view,r=H,i=U;n.localTransform.getMat(t,Ut),n.globalTransform.getMat(t,W);let a=pe(W,W,Ut);e(r,a[12],a[13],a[14]),n.modelOrigin.setVec(t,r),re(i,a),n.model.setMat(t,i);let o=he(H,a);o.sort(),n.modelScaleFactors.set(t,0,o[1]),n.modelScaleFactors.set(t,1,o[2]),le(i,i),h(i,i),n.modelNormal.setMat(t,i),this._setStateFlags(t,64),this.events.emit(`instance-transform-changed`,{index:t})}getModelTransform(e,t){let n=this._view;n.model.getMat(e,U),n.modelOrigin.getVec(e,H),t[0]=U[0],t[1]=U[1],t[2]=U[2],t[3]=0,t[4]=U[3],t[5]=U[4],t[6]=U[5],t[7]=0,t[8]=U[6],t[9]=U[7],t[10]=U[8],t[11]=0,t[12]=H[0],t[13]=H[1],t[14]=H[2],t[15]=1}applyShaderTransformation(e,t){this.shaderTransformation!=null&&this.shaderTransformation.applyTransform(this,e,t)}getCombinedModelTransform(e,t){return this.getModelTransform(e,t),this.shaderTransformation!=null&&this.shaderTransformation.applyTransform(this,e,t),t}getCombinedLocalTransform(e,t){this._view.localTransform.getMat(e,t),this.shaderTransformation!=null&&this.shaderTransformation.applyTransform(this,e,t)}getCombinedMaxScaleFactor(e){let t=this._view.modelScaleFactors.get(e,1);return this.shaderTransformation!=null&&(this.shaderTransformation.scaleFactor(H,this,e),t*=Math.max(H[0],H[1],H[2])),t}getCombinedMedianScaleFactor(e){let t=this._view.modelScaleFactors.get(e,0);return this.shaderTransformation!=null&&(this.shaderTransformation.scaleFactor(H,this,e),t*=zt(H[0],H[1],H[2])),t}getModel(e,t){this._view.model.getMat(e,t)}setFeatureAttribute(e,t){this._view.featureAttribute?.setVec(e,t)}getFeatureAttribute(e,t){this._view.featureAttribute?.getVec(e,t)}setColor(e,t){this._view.color?.setVec(e,t)}setObjectAndLayerIdColor(e,t){this._view.olidColor?.setVec(e,t)}setVisible(e,t){t!==this.getVisible(e)&&(this._setStateFlag(e,4,t),this.events.emit(`instance-visibility-changed`,{index:e}))}getVisible(e){return this._getStateFlag(e,4)}setHighlight(e,t){let{_highlightOptionsMap:n}=this,r=n.get(e);t?t!==r&&(n.set(e,t),this._setStateFlag(e,8,!0),this.events.emit(`instance-highlight-changed`)):r&&(n.delete(e),this._setStateFlag(e,8,!1),this.events.emit(`instance-highlight-changed`))}get highlightOptionsMap(){return this._highlightOptionsMap}getHighlightStateFlag(e){return this._getStateFlag(e,8)}geHighlightOptionsPrev(e){let t=this._highlightOptionsMapPrev.get(e)??null;return this._highlightOptionsMapPrev.delete(e),t}getHighlightName(e){let t=this.highlightOptionsMap.get(e)??null;return t?this._highlightOptionsMapPrev.set(e,t):this._highlightOptionsMapPrev.delete(e),t}getState(e){return this._view.state.get(e)}getLodLevel(e){return this._view.lodLevel.get(e)}countFlags(e){let t=0;for(let n=0;n<this._capacity;++n)this.getState(n)&e&&++t;return t}_setStateFlags(e,t){let n=this._view.state;t=n.get(e)|t,n.set(e,t)}_clearStateFlags(e,t){let n=this._view.state;t=n.get(e)&~t,n.set(e,t)}_setStateFlag(e,t,n){n?this._setStateFlags(e,t):this._clearStateFlags(e,t)}_getStateFlag(e,t){return!!(this._view.state.get(e)&t)}_grow(){this._capacity=Math.max(64,Math.floor(this._capacity*ae)),this._buffer=this._layout.createBuffer(this._capacity).copyFrom(this._buffer),this._view=new Rt(this._buffer)}_findSlot(){let e=this._view.state,t=this._next;for(;e.get(t)&1;)t=t+1===this._capacity?0:t+1;return this._next=t+1===this._capacity?0:t+1,t}};r([i({constructOnly:!0})],V.prototype,`shaderTransformation`,void 0),r([i()],V.prototype,`_size`,void 0),r([i({readOnly:!0})],V.prototype,`size`,null),V=r([f(`esri.views.3d.webgl-engine.lib.lodRendering.InstanceData`)],V);function zt(e,t,n){return Math.max(Math.min(e,t),Math.min(Math.max(e,t),n))}var Bt=L().mat4f64(`localTransform`).mat4f64(`globalTransform`).vec4f64(`boundingSphere`).vec3f64(`modelOrigin`).mat3f(`instanceModel`).mat3f(`instanceModelNormal`).vec2f(`modelScaleFactors`);function Vt(e){return Ht(Bt.clone(),e).u8(`state`).u8(`lodLevel`)}function Ht(e,t){return t.instancedFeatureAttribute&&e.vec4f(`instanceFeatureAttribute`),t.instancedColor&&e.vec4u8(`instanceColor`),Be()&&e.vec4u8(`instanceOlidColor`),e}var H=v(),U=_(),Ut=fe(),W=fe(),Wt=class{constructor(e){this.model=e.instanceModel,this.modelNormal=e.instanceModelNormal,this.modelOriginHi=e.instanceModelOriginHi,this.modelOriginLo=e.instanceModelOriginLo,this.featureAttribute=e.getField(`instanceFeatureAttribute`,wt),this.color=e.getField(`instanceColor`,z),this.olidColor=e.getField(`instanceOlidColor`,z)}},Gt=class{constructor(e,t){this._rctx=e,this._layout=t,this._headIndex=0,this._tailIndex=0,this._firstIndex=null,this._captureFirstIndex=!0,this._updating=!1,this._prevHeadIndex=0,this._resized=!1,this._capacity=1}destroy(){this._buffer&&this._buffer.destroy()}get buffer(){return this._buffer.buffer}get view(){return this._view}get capacity(){return this._capacity}get size(){let e=this._headIndex,t=this._tailIndex;return e>=t?e-t:e+this._capacity-t}get isEmpty(){return this._headIndex===this._tailIndex}get isFull(){return this._tailIndex===(this._headIndex+1)%this._capacity}get headIndex(){return this._headIndex}get tailIndex(){return this._tailIndex}get firstIndex(){return this._firstIndex}get usedMemory(){return this._buffer?.usedMemory??0}reset(){this._headIndex=0,this._tailIndex=0,this._firstIndex=null}startUpdateCycle(){this._captureFirstIndex=!0}beginUpdate(){I(!this._updating,`already updating`),this._updating=!0,this._prevHeadIndex=this._headIndex}endUpdate(){I(this._updating,`not updating`),this.size<.5*this.capacity&&this._shrink(),this._resized?(this._buffer.transferAll(),this._resized=!1):this._transferRange(this._prevHeadIndex,this._headIndex),this._updating=!1}allocateHead(){I(this._updating,`not updating`),this.isFull&&this._grow();let e=this.headIndex;return this._captureFirstIndex&&=(this._firstIndex=e,!1),this._incrementHead(),I(this._headIndex!==this._tailIndex,`invalid pointers`),e}freeTail(){I(this._updating,`not updating`),I(this.size>0,`invalid size`);let e=this._tailIndex===this._firstIndex;this._incrementTail(),e&&(this._firstIndex=this._tailIndex)}_grow(){let e=Math.max(64,Math.floor(this._capacity*ae));this._resize(e)}_shrink(){let e=Math.max(64,Math.floor(this._capacity*l));this._resize(e)}_resize(e){if(I(this._updating,`not updating`),e===this._capacity)return;let t=new Lt(this._rctx,this._layout,e);if(this._buffer){this._firstIndex&&=(this._firstIndex+this._capacity-this._tailIndex)%this._capacity;let e=this.size,n=this._compactInstances(t);I(n===e,`invalid compaction`),this._buffer.destroy(),this._tailIndex=0,this._headIndex=n,this._prevHeadIndex=0}this._resized=!0,this._capacity=e,this._buffer=t,this._view=new Wt(this._layout.createView(this._buffer.array))}_compactInstances(e){let t=this._headIndex,n=this._tailIndex;return n<t?(this._buffer.copyRange(n,t,e),t-n):n>t?(this._buffer.copyRange(n,this._capacity,e),t>0&&this._buffer.copyRange(0,t,e,this._capacity-n),t+(this._capacity-n)):0}_incrementHead(e=1){this._headIndex=(this._headIndex+e)%this._capacity}_incrementTail(e=1){this._tailIndex=(this._tailIndex+e)%this._capacity}_transferRange(e,t){e<t?this._buffer.transferRange(e,t):e>t&&(t>0&&this._buffer.transferRange(0,t),this._buffer.transferRange(e,this._capacity))}},Kt=L().vec3f(`instanceModelOriginHi`).vec3f(`instanceModelOriginLo`).mat3f(`instanceModel`).mat3f(`instanceModelNormal`);function qt(e){return Ht(Kt.clone(),e)}function G(e){e.vertex.code.add(E`vec4 offsetBackfacingClipPosition(vec4 posClip, vec3 posWorld, vec3 normalWorld, vec3 camPosWorld) {
vec3 camToVert = posWorld - camPosWorld;
bool isBackface = dot(camToVert, normalWorld) > 0.0;
if (isBackface) {
posClip.z += 0.0000003 * posClip.w;
}
return posClip;
}`)}var Jt=_();function Yt(t,n){let{hasModelTransformation:r,instancedDoublePrecision:i,instanced:a,output:o,hasVertexTangents:s}=n;r&&t.vertex.uniforms.add(new Ce(`model`,e=>e.modelTransformation??m),new M(`normalLocalOriginFromModel`,e=>(ue(Jt,e.modelTransformation??m),Jt))),a&&i&&(t.attributes.add(`instanceModelOriginHi`,`vec3`),t.attributes.add(`instanceModelOriginLo`,`vec3`),t.attributes.add(`instanceModel`,`mat3`),t.attributes.add(`instanceModelNormal`,`mat3`));let c=t.vertex;i&&(c.include(Ze),c.uniforms.add(new vt(`viewOriginHi`,t=>kt(e(K,t.camera.viewInverseTransposeMatrix[3],t.camera.viewInverseTransposeMatrix[7],t.camera.viewInverseTransposeMatrix[11]),K)),new vt(`viewOriginLo`,t=>At(e(K,t.camera.viewInverseTransposeMatrix[3],t.camera.viewInverseTransposeMatrix[7],t.camera.viewInverseTransposeMatrix[11]),K)))),c.code.add(E`
    vec3 getVertexInLocalOriginSpace() {
      return ${r?i?`(model * vec4(instanceModel * localPosition().xyz, 1.0)).xyz`:`(model * localPosition()).xyz`:i?`instanceModel * localPosition().xyz`:`localPosition().xyz`};
    }

    vec3 subtractOrigin(vec3 _pos) {
      ${i?E`
          // Issue: (should be resolved now with invariant position) https://devtopia.esri.com/WebGIS/arcgis-js-api/issues/56280
          vec3 originDelta = dpAdd(viewOriginHi, viewOriginLo, -instanceModelOriginHi, -instanceModelOriginLo);
          return _pos - originDelta;`:`return vpos;`}
    }

    vec3 dpNormal(vec4 _normal) {
      return normalize(${r?i?`normalLocalOriginFromModel * (instanceModelNormal * _normal.xyz)`:`normalLocalOriginFromModel * _normal.xyz`:i?`instanceModelNormal * _normal.xyz`:`_normal.xyz`});
    }
  `),o===4&&c.uniforms.add(Qe).code.add(E`
    vec3 dpNormalView(vec4 _normal) {
      return normalize((viewNormal * ${r?i?`vec4(normalLocalOriginFromModel * (instanceModelNormal * _normal.xyz), 1.0)`:`vec4(normalLocalOriginFromModel * _normal.xyz, 1.0)`:i?`vec4(instanceModelNormal * _normal.xyz, 1.0)`:`_normal`}).xyz);
    }
    `),s&&c.code.add(E`
    vec4 dpTransformVertexTangent(vec4 _tangent) {
      ${r?i?`return vec4(normalLocalOriginFromModel * (instanceModelNormal * _tangent.xyz), _tangent.w);`:`return vec4(normalLocalOriginFromModel * _tangent.xyz, _tangent.w);`:i?`return vec4(instanceModelNormal * _tangent.xyz, _tangent.w);`:`return _tangent;`}
    }`)}var K=v();function Xt(e,t){t.instancedColor?(e.attributes.add(`instanceColor`,`vec4`),e.vertex.include(j),e.vertex.include(it),e.vertex.include(nt),e.vertex.code.add(E`
      MaskedColor applyInstanceColor(MaskedColor color) {
        return multiplyMaskedColors( color, createMaskedFromUInt8NaNColor(${`instanceColor`}));
      }
    `)):e.vertex.code.add(E`MaskedColor applyInstanceColor(MaskedColor color) {
return color;
}`)}function Zt(e,t){e.varyings.add(`colorMixMode`,`float`),e.varyings.add(`opacityMixMode`,`float`),e.vertex.uniforms.add(new We(`symbolColorMixMode`,e=>k[e.colorMixMode])),t.hasSymbolColors?(e.vertex.include(j),e.vertex.include(it),e.vertex.include(nt),e.attributes.add(`symbolColor`,`vec4`),e.vertex.code.add(E`
    MaskedColor applySymbolColor(MaskedColor color) {
      return multiplyMaskedColors(color, createMaskedFromUInt8NaNColor(${`symbolColor`}));
    }
  `)):e.vertex.code.add(E`MaskedColor applySymbolColor(MaskedColor color) {
return color;
}`),e.vertex.code.add(E`
    void forwardColorMixMode(bvec4 mask) {
      colorMixMode = float(mask.r ? ${E.int(k.ignore)} : symbolColorMixMode) + 0.5;
      opacityMixMode = float(mask.a ? ${E.int(k.ignore)} : symbolColorMixMode) + 0.5;
    }
  `)}function q(e,t){let{vertex:n,fragment:r,varyings:i}=e;e.include(Xt,t),e.include(Zt,t),e.include(gt,t),n.include(j),n.include(lt),n.include(Xe),n.uniforms.add(new st(`externalColor`,e=>e.externalColor,{supportsNaN:!0})),i.add(`vExternalColor`,`vec4`),n.code.add(E`
    void forwardDefaultMaterialExternalColor() {
      forwardVertexColor();

      MaskedColor maskedColor =
        applySymbolColor(applyVVColor(applyInstanceColor(createMaskedFromNaNColor(externalColor))));

      vExternalColor = maskedColor.color;
      forwardColorMixMode(maskedColor.mask);
    }

    bool shouldCullByOpacity() {
      return int(opacityMixMode) != ${E.int(k.ignore)} && vExternalColor.a < alphaCutoff;
    }
  `),r.include(Oe),r.uniforms.add(new T(`opacity`,e=>e.opacity),new T(`layerOpacity`,e=>e.layerOpacity)),r.code.add(E`
    float getDefaultMaterialOpacity(float textureOpacity) {
      return layerOpacity * mixExternalOpacity(
        ${w(t.hasVertexColors,`vColor.a * `)} opacity,
        textureOpacity,
        vExternalColor.a,
        int(opacityMixMode)
      );
    }
  `)}function Qt(e,t){switch(t.output){case 5:case 6:case 7:case 8:e.fragment.code.add(E`void outputDepth(float _linearDepth){
const float slope_scale = 2.0;
const float bias = 20.0 * .000015259;
float m = max(abs(dFdx(_linearDepth)), abs(dFdy(_linearDepth)));
gl_FragDepth = _linearDepth + slope_scale * m + bias;
}`)}}function J(e,t){$t(e,t,new T(`textureAlphaCutoff`,e=>e.textureAlphaCutoff))}function $t(e,t,n){let r=e.fragment;switch(r.code.add(`void discardOrAdjustAlpha(inout vec4 color) {`),t.alphaDiscardMode){case 1:r.code.add(`color.a = 1.0;`);break;case 0:t.output!==0&&(r.include(Xe),r.code.add(`if (color.a < alphaCutoff) discard;`));break;case 3:t.output!==0&&r.uniforms.add(n).code.add(`if (color.a < textureAlphaCutoff) discard;`);break;case 2:r.uniforms.add(n).code.add(`
        if (color.a < textureAlphaCutoff) discard;
        color.a = 1.0;
      `);break;case 4:break;default:t.alphaDiscardMode}r.code.add(`}`)}function en(e,t){let{vertex:n,fragment:r,varyings:i}=e,{hasColorTexture:a,alphaDiscardMode:o}=t,s=a&&o!==1,{output:c,normalType:l,hasColorTextureTransform:u}=t;switch(c){case 3:F(n,t),e.include(P),r.include(A,t),e.include(b,t),s&&r.uniforms.add(new S(`tex`,e=>e.texture)),n.main.add(E`vpos = getVertexInLocalOriginSpace();
vpos = subtractOrigin(vpos);
vpos = addVerticalOffset(vpos, localOrigin);
gl_Position = transformPosition(proj, view, vpos);
forwardTextureCoordinates();`),e.include(J,t),r.main.add(E`
        discardBySlice(vpos);
        ${w(s,E`vec4 texColor = texture(tex, ${u?`colorUV`:`vuv0`});
                discardOrAdjustAlpha(texColor);`)}`);break;case 5:case 6:case 7:case 8:case 11:F(n,t),e.include(P),e.include(b,t),e.include(N,t),e.include(Qt,t),r.include(A,t),e.include(ot,t),i.add(`depth`,`float`,{invariant:!0}),s&&r.uniforms.add(new S(`tex`,e=>e.texture)),n.uniforms.add(ft).main.add(E`vpos = getVertexInLocalOriginSpace();
vpos = subtractOrigin(vpos);
vpos = addVerticalOffset(vpos, localOrigin);
gl_Position = transformPositionWithDepth(proj, view, vpos, nearFar, depth);
forwardTextureCoordinates();
forwardObjectAndLayerIdColor();`),e.include(J,t),r.main.add(E`
        discardBySlice(vpos);
        ${w(s,E`vec4 texColor = texture(tex, ${u?`colorUV`:`vuv0`});
               discardOrAdjustAlpha(texColor);`)}
        ${c===11?E`outputObjectAndLayerIdColor();`:E`outputDepth(depth);`}`);break;case 4:{F(n,t),e.include(P),e.include(B,t),e.include(Pt,t),e.include(b,t),e.include(N,t),e.include(q,t),s&&r.uniforms.add(new S(`tex`,e=>e.texture)),l===2&&i.add(`vPositionView`,`vec3`,{invariant:!0});let a=l===0||l===1;n.main.add(E`
        forwardDefaultMaterialExternalColor();

        if (shouldCullByOpacity()) {
          gl_Position = vec4(1e38, 1e38, 1e38, 1.0);
          return;
        }

        vpos = getVertexInLocalOriginSpace();
        ${a?E`vNormalWorld = dpNormalView(vvLocalNormal(normalModel()));`:E`vPositionView = (view * vec4(vpos, 1.0)).xyz;`}
        vpos = subtractOrigin(vpos);
        vpos = addVerticalOffset(vpos, localOrigin);
        gl_Position = transformPosition(proj, view, vpos);
        forwardTextureCoordinates();`),r.include(A,t),e.include(J,t),r.main.add(E`
        discardBySlice(vpos);
        ${w(s,E`vec4 texColor = texture(tex, ${u?`colorUV`:`vuv0`});
               discardOrAdjustAlpha(texColor);`,E`vec4 texColor = vec4(1.0);`)}
        float opacity = getDefaultMaterialOpacity(texColor.a);

        ${l===2?E`vec3 normal = screenDerivativeNormal(vPositionView);`:E`vec3 normal = normalize(vNormalWorld);
                    if (gl_FrontFacing == false){
                      normal = -normal;
                    }`}
        fragColor = vec4(0.5 + 0.5 * normal, opacity);`);break}case 10:F(n,t),e.include(P),e.include(b,t),e.include(N,t),s&&r.uniforms.add(new S(`tex`,e=>e.texture)),n.main.add(E`vpos = getVertexInLocalOriginSpace();
vpos = subtractOrigin(vpos);
vpos = addVerticalOffset(vpos, localOrigin);
gl_Position = transformPosition(proj, view, vpos);
forwardTextureCoordinates();`),r.include(A,t),e.include(J,t),e.include(yt,t),r.main.add(E`
        discardBySlice(vpos);
        ${w(s,E`vec4 texColor = texture(tex, ${u?`colorUV`:`vuv0`});
                discardOrAdjustAlpha(texColor);`)}
        calculateOcclusionAndOutputHighlight();`)}}function tn(e,t){return nn(e,t)}function nn(e,t){let n=e.fragment,{hasVertexTangents:r,doubleSidedMode:i,hasNormalTexture:a,textureCoordinateType:o,bindType:s,hasNormalTextureTransform:c}=t;r?(e.attributes.add(`tangent`,`vec4`),e.varyings.add(`vTangent`,`vec4`),i===2?n.code.add(E`mat3 computeTangentSpace(vec3 normal) {
float tangentHeadedness = gl_FrontFacing ? vTangent.w : -vTangent.w;
vec3 tangent = normalize(gl_FrontFacing ? vTangent.xyz : -vTangent.xyz);
vec3 bitangent = cross(normal, tangent) * tangentHeadedness;
return mat3(tangent, bitangent, normal);
}`):n.code.add(E`mat3 computeTangentSpace(vec3 normal) {
float tangentHeadedness = vTangent.w;
vec3 tangent = normalize(vTangent.xyz);
vec3 bitangent = cross(normal, tangent) * tangentHeadedness;
return mat3(tangent, bitangent, normal);
}`)):n.code.add(E`mat3 computeTangentSpace(vec3 normal, vec3 pos, vec2 st) {
vec3 Q1 = dFdx(pos);
vec3 Q2 = dFdy(pos);
vec2 stx = dFdx(st);
vec2 sty = dFdy(st);
float det = stx.t * sty.s - sty.t * stx.s;
vec3 T = stx.t * Q2 - sty.t * Q1;
T = T - normal * dot(normal, T);
T *= inversesqrt(max(dot(T,T), 1.e-10));
vec3 B = sign(det) * cross(normal, T);
return mat3(T, B, normal);
}`),a&&o!==0&&(e.include(Se,t),n.uniforms.add(s===1?new S(`normalTexture`,e=>e.textureNormal):new y(`normalTexture`,e=>e.textureNormal)),c&&(n.uniforms.add(s===1?new et(`scale`,e=>e.scale??ee):new Re(`scale`,e=>e.scale??ee)),n.uniforms.add(new M(`normalTextureTransformMatrix`,e=>e.normalTextureTransformMatrix??g))),n.code.add(E`vec3 computeTextureNormal(mat3 tangentSpace, vec2 uv) {
vec3 rawNormal = textureLookup(normalTexture, uv).rgb * 2.0 - 1.0;`),c&&n.code.add(E`mat3 normalRotation = mat3(normalTextureTransformMatrix[0][0]/scale[0], normalTextureTransformMatrix[0][1]/scale[1], 0.0,
normalTextureTransformMatrix[1][0]/scale[0], normalTextureTransformMatrix[1][1]/scale[1], 0.0,
0.0, 0.0, 0.0 );
rawNormal.xy = (normalRotation * vec3(rawNormal.x, rawNormal.y, 1.0)).xy;`),n.code.add(E`return tangentSpace * rawNormal;
}`))}function rn(e,t){let n=e.fragment;switch(t.doubleSidedMode){case 0:n.code.add(`vec3 shadingNormal(vec3 normalView, vec3 viewDirection) { return normalize(normalView); }`);break;case 1:n.code.add(E`vec3 shadingNormal(vec3 normalView, vec3 viewDirection) {
return dot(normalView, viewDirection) > 0.0 ? normalize(-normalView) : normalize(normalView);
}`);break;case 2:n.code.add(E`vec3 shadingNormal(vec3 normalView, vec3 viewDirection) {
return gl_FrontFacing ? normalize(normalView) : normalize(-normalView);
}`);break;default:t.doubleSidedMode;case 3:}}function Y(e,t){let n=t.pbrMode,r=e.fragment;switch(n){case 5:case 3:case 4:case 6:r.code.add(E`void applyPBRFactors() {}`);return;case 0:case 7:r.code.add(E`void applyPBRFactors() {}
float getBakedOcclusion() { return 1.0; }`);return;case 2:r.code.add(E`float occlusion = 1.0;
void applyPBRFactors() {}
float getBakedOcclusion() { return 1.0; }`);return;case 1:{let{hasMetallicRoughnessTexture:n,hasMetallicRoughnessTextureTransform:i,hasOcclusionTexture:a,hasOcclusionTextureTransform:o,bindType:s}=t;(n||a)&&e.include(Se,t),r.code.add(`float occlusion;`),n&&r.uniforms.add(s===1?new S(`texMetallicRoughness`,e=>e.textureMetallicRoughness):new y(`texMetallicRoughness`,e=>e.textureMetallicRoughness)),a&&r.uniforms.add(s===1?new S(`texOcclusion`,e=>e.textureOcclusion):new y(`texOcclusion`,e=>e.textureOcclusion)),r.uniforms.add(s===1?new D(`mrrFactors`,e=>e.mrrFactors):new xe(`mrrFactors`,e=>e.mrrFactors)),r.include(Me),n&&r.code.add(E`void applyMetallicRoughness(vec2 uv) {
vec3 metallicRoughness = textureLookup(texMetallicRoughness, uv).rgb;
mrr[0] *= metallicRoughness.b;
mrr[1] *= metallicRoughness.g;
}`),a&&r.code.add(`void applyOcclusion(vec2 uv) { occlusion *= textureLookup(texOcclusion, uv).r; }`),r.code.add(E`
          float getBakedOcclusion() {
            return ${a?`occlusion`:`1.0`};
          }

          void applyPBRFactors() {
            mrr = mrrFactors;
            occlusion = 1.0;

            ${w(n,`applyMetallicRoughness(${i?`metallicRoughnessUV`:`vuv0`});`)}
            ${w(a,`applyOcclusion(${o?`occlusionUV`:`vuv0`});`)}
          }`)}}}function an(e,t){t.hasColorTextureTransform?(e.varyings.add(`colorUV`,`vec2`),e.vertex.uniforms.add(new M(`colorTextureTransformMatrix`,e=>e.colorTextureTransformMatrix??g)).code.add(E`void forwardColorUV(){
colorUV = (colorTextureTransformMatrix * vec3(vuv0, 1.0)).xy;
}`)):e.vertex.code.add(E`void forwardColorUV(){}`)}function on(e,t){t.hasNormalTextureTransform&&t.textureCoordinateType!==0?(e.varyings.add(`normalUV`,`vec2`),e.vertex.uniforms.add(new M(`normalTextureTransformMatrix`,e=>e.normalTextureTransformMatrix??g)).code.add(E`void forwardNormalUV(){
normalUV = (normalTextureTransformMatrix * vec3(vuv0, 1.0)).xy;
}`)):e.vertex.code.add(E`void forwardNormalUV(){}`)}function sn(e,t){t.hasEmissionTextureTransform&&t.textureCoordinateType!==0?(e.varyings.add(`emissiveUV`,`vec2`),e.vertex.uniforms.add(new M(`emissiveTextureTransformMatrix`,e=>e.emissiveTextureTransformMatrix??g)).code.add(E`void forwardEmissiveUV(){
emissiveUV = (emissiveTextureTransformMatrix * vec3(vuv0, 1.0)).xy;
}`)):e.vertex.code.add(E`void forwardEmissiveUV(){}`)}function cn(e,t){t.hasOcclusionTextureTransform&&t.textureCoordinateType!==0?(e.varyings.add(`occlusionUV`,`vec2`),e.vertex.uniforms.add(new M(`occlusionTextureTransformMatrix`,e=>e.occlusionTextureTransformMatrix??g)).code.add(E`void forwardOcclusionUV(){
occlusionUV = (occlusionTextureTransformMatrix * vec3(vuv0, 1.0)).xy;
}`)):e.vertex.code.add(E`void forwardOcclusionUV(){}`)}function ln(e,t){t.hasMetallicRoughnessTextureTransform&&t.textureCoordinateType!==0?(e.varyings.add(`metallicRoughnessUV`,`vec2`),e.vertex.uniforms.add(new M(`metallicRoughnessTextureTransformMatrix`,e=>e.metallicRoughnessTextureTransformMatrix??g)).code.add(E`void forwardMetallicRoughnessUV(){
metallicRoughnessUV = (metallicRoughnessTextureTransformMatrix * vec3(vuv0, 1.0)).xy;
}`)):e.vertex.code.add(E`void forwardMetallicRoughnessUV(){}`)}function X(e,t){t.snowCover&&(e.uniforms.add(new Ke(`snowCover`,e=>e.snowCover)).code.add(E`float getSnow(vec3 normal, vec3 groundNormal) {
return smoothstep(0.5, 0.55, dot(normal, groundNormal)) * snowCover;
}
float getRealisticTreeSnow(vec3 faceNormal, vec3 shadingNormal, vec3 groundNormal) {
float snow = min(1.0, smoothstep(0.5, 0.55, dot(faceNormal, groundNormal)) +
smoothstep(0.5, 0.55, dot(-faceNormal, groundNormal)) +
smoothstep(0.0, 0.1, dot(shadingNormal, groundNormal)));
return snow * snowCover;
}`),e.include(Me),e.code.add(E`void applySnowToMRR(float snow) {
mrr = mix(mrr, vec3(0.0, 1.0, 0.04), snow);
}`))}function un(e){let t=new Ot,{attributes:n,vertex:r,fragment:i,varyings:a}=t,{output:o,normalType:s,offsetBackfaces:c,snowCover:l,pbrMode:u,textureAlphaPremultiplied:d,instancedDoublePrecision:f,hasVertexColors:ee,hasVertexTangents:p,hasColorTexture:te,hasNormalTexture:ne,hasNormalTextureTransform:re,hasColorTextureTransform:m}=e;if(F(r,e),n.add(`position`,`vec3`),r.inputs.add(`position`,()=>`position`),a.add(`vpos`,`vec3`,{invariant:!0}),t.include(N,e),t.include(Yt,e),t.include(qe,e),t.include(an,e),!C(o))return t.include(en,e),t;t.include(on,e),t.include(sn,e),t.include(cn,e),t.include(ln,e),O(r,e),t.include(B,e),t.include(P);let h=s===0||s===1;return h&&c&&t.include(G),t.include(tn,e),t.include(Pt,e),a.add(`vPositionLocal`,`vec3`),t.include(b,e),t.include(q,e),t.include(f?je:Te,e),r.main.add(E`
    forwardDefaultMaterialExternalColor();

    vpos = getVertexInLocalOriginSpace();
    vPositionLocal = vpos - view[3].xyz;
    vpos = subtractOrigin(vpos);
    ${w(h,`vNormalWorld = dpNormal(vvLocalNormal(normalModel()));`)}
    vpos = addVerticalOffset(vpos, localOrigin);
    ${w(p,`vTangent = dpTransformVertexTangent(tangent);`)}
    gl_Position = transformPosition(proj, view, vpos);
    ${w(h&&c,`gl_Position = offsetBackfacingClipPosition(gl_Position, vpos, vNormalWorld, cameraPosition);`)}

    forwardTextureCoordinates();
    forwardColorUV();
    forwardNormalUV();
    forwardEmissiveUV();
    forwardOcclusionUV();
    forwardMetallicRoughnessUV();

    if (shouldCullByOpacity()) {
      gl_Position = vec4(1e38, 1e38, 1e38, 1.0);
    }
    forwardLinearDepthToReadShadow();
  `),i.include(ke,e),i.include(we,e),t.include(J,e),i.include(A,e),t.include(Je,e),O(i,e),i.uniforms.add(r.uniforms.get(`localOrigin`),new D(`ambient`,e=>e.ambient),new D(`diffuse`,e=>e.diffuse)),te&&i.uniforms.add(new S(`tex`,e=>e.texture)),t.include(Y,e),i.include(Ie,e),t.include(rn,e),i.include(X,e),i.include(Ne,e),Ee(i),i.uniforms.add(Pe),i.uniforms.add(De).main.add(E`
    discardBySlice(vpos);
    ${te?E`
            vec4 texColor = texture(tex, ${m?`colorUV`:`vuv0`});
            ${w(d,`texColor.rgb /= texColor.a;`)}
            discardOrAdjustAlpha(texColor);`:`vec4 texColor = vec4(1.0);`}
    vec3 viewDirection = normalize(vpos - cameraPosition);
    vec3 posWorld = vpos + localOrigin;
    vec3 upNormal = getLocalUp(posWorld);
    ${s===2?`vec3 normal = screenDerivativeNormal(vPositionLocal);`:`vec3 normal = shadingNormal(vNormalWorld, viewDirection);`}
    applyPBRFactors();
    float ssao = evaluateAmbientOcclusionInverse() * getBakedOcclusion();

    float additionalAmbientScale = additionalDirectedAmbientLight(posWorld);
    float shadow = readShadow(additionalAmbientScale, vpos);

    vec3 matColor = max(ambient, diffuse);
    vec3 albedo = mixExternalColor(
      ${w(ee,`vColor.rgb *`)} matColor,
      texColor.rgb,
      vExternalColor.rgb,
      int(colorMixMode)
    );
    float opacity_ = getDefaultMaterialOpacity(texColor.a);

    ${ne?`mat3 tangentSpace = computeTangentSpace(${p?`normal`:`normal, vpos, vuv0`});
           vec3 shadingNormal = computeTextureNormal(tangentSpace, ${re?`normalUV`:`vuv0`});`:`vec3 shadingNormal = normal;`}

    ${w(l,E`
          float snow = getSnow(normal, upNormal);
          albedo = mix(albedo, vec3(1), snow);
          shadingNormal = mix(shadingNormal, normal, snow);
          ssao = mix(ssao, 1.0, snow);`)}

    vec3 additionalLight = ssao * mainLightIntensity * additionalAmbientScale * ambientBoostFactor * lightingGlobalFactor;
    ${w((u===1||u===2)&&l,`applySnowToMRR(snow);`)}

    vec3 shadedColor = evaluateSceneLighting(shadingNormal, albedo, shadow, 1.0 - ssao, additionalLight, viewDirection, upNormal);
    vec4 finalColor = vec4(shadedColor, opacity_);
    outputColorHighlightOLID(applySlice(finalColor, vpos), albedo ${w(l,`, snow`)});
  `),t}var dn=Object.freeze(Object.defineProperty({__proto__:null,build:un},Symbol.toStringTag,{value:`Module`})),fn=class extends Ft{constructor(){super(...arguments),this.isSchematic=!1,this.usePBR=!1,this.mrrFactors=Dt,this.hasVertexColors=!1,this.hasSymbolColors=!1,this.doubleSided=!1,this.doubleSidedType=`normal`,this.cullFace=2,this.instanced=!1,this.instancedFeatureAttribute=!1,this.instancedColor=!1,this.instanceColorEncodesAlphaIgnore=!1,this.emissiveStrengthFromSymbol=0,this.emissiveStrengthKHR=1,this.emissiveSource=1,this.emissiveBaseColor=c,this.instancedDoublePrecision=!1,this.normalType=0,this.receiveShadows=!0,this.receiveAmbientOcclusion=!0,this.castShadows=!0,this.ambient=ie(.2,.2,.2),this.diffuse=ie(.8,.8,.8),this.externalColor=n(1,1,1,1),this.colorMixMode=`multiply`,this.opacity=1,this.layerOpacity=1,this.origin=v(),this.hasSlicePlane=!1,this.offsetTransparentBackfaces=!1,this.vvSize=null,this.vvColor=null,this.vvOpacity=null,this.modelTransformation=null,this.drivenOpacity=!1,this.customDepthTest=0,this.textureAlphaMode=0,this.textureAlphaCutoff=St,this.textureAlphaPremultiplied=!1,this.renderOccluded=1,this.testsTransparentRenderOrder=0,this.isDecoration=!1}get emissiveStrength(){return this.emissiveStrengthFromSymbol*this.emissiveStrengthKHR}get hasVVSize(){return!!this.vvSize}get hasVVColor(){return!!this.vvColor}get hasVVOpacity(){return!!this.vvOpacity}},pn=class extends It{constructor(){super(...arguments),this.origin=v(),this.slicePlaneLocalOrigin=this.origin}get localOrigin(){return this.origin}},Z=class extends tt{constructor(e,t){let n=R(gn(t));t.instanced&&t.instancedDoublePrecision&&(n=n.concat(R(qt(t)))),super(e,t,n),this.shader=new ut(dn,()=>d(()=>import(`./DefaultMaterial.glsl-onow7qsd.js`),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26]),import.meta.url)),this.ignoreUnused=!0}_makePipeline(e,t){let{output:n,transparent:r,cullFace:i,customDepthTest:a,hasOccludees:o}=e;return Nt({blending:r?Ge(n,!1,e.emissionDimmingPass):null,culling:hn(e)?jt(i):null,depthTest:Ue(n,mn(a)),depthWrite:bt(e),colorWrite:Mt,stencilWrite:o?ct:null,stencilTest:o?t?_t:rt:null,polygonOffset:Ve(e)})}initializePipeline(e){return this._occludeePipelineState=this._makePipeline(e,!0),this._makePipeline(e,!1)}getPipeline(e,t,n){return n?this._occludeePipelineState:super.getPipeline(e,t,n)}};Z=r([f(`esri.views.3d.webgl-engine.shaders.DefaultMaterialTechnique`)],Z);function mn(e){switch(e){case 1:return 515;case 0:return 513;case 2:return 516;case 3:return 514;case 4:return 513}}function hn(e){return e.cullFace!==0||!e.hasSlicePlane&&!e.transparent&&!e.doubleSidedMode}function gn(e){let t=L().vec3f(`position`);return e.normalType===1?t.vec2i16(`normalCompressed`,{glNormalized:!0}):t.vec3f(`normal`),e.hasVertexTangents&&t.vec4f(`tangent`),e.hasTextures&&t.vec2f16(`uv0`),e.hasVertexColors&&t.vec4u8(`color`,{glNormalized:!0}),e.hasSymbolColors&&t.vec4u8(`symbolColor`),!e.instanced&&Be()&&t.vec4u8(`olidColor`),t}var Q=class extends $e{constructor(e){super(),this.spherical=e,this.alphaDiscardMode=1,this.doubleSidedMode=0,this.pbrMode=0,this.cullFace=0,this.normalType=0,this.customDepthTest=0,this.emissionSource=0,this.hasVertexColors=!1,this.hasSymbolColors=!1,this.hasVerticalOffset=!1,this.hasColorTexture=!1,this.hasMetallicRoughnessTexture=!1,this.hasOcclusionTexture=!1,this.hasNormalTexture=!1,this.hasScreenSizePerspective=!1,this.hasVertexTangents=!1,this.hasOccludees=!1,this.instanced=!1,this.instancedDoublePrecision=!1,this.hasModelTransformation=!1,this.offsetBackfaces=!1,this.hasVVSize=!1,this.hasVVColor=!1,this.receiveShadows=!1,this.hasShadowHighlights=!1,this.receiveAmbientOcclusion=!1,this.receiveGlobalIllumination=!1,this.textureAlphaPremultiplied=!1,this.instancedFeatureAttribute=!1,this.instancedColor=!1,this.writeDepth=!0,this.snowCover=!1,this.hasColorTextureTransform=!1,this.hasEmissionTextureTransform=!1,this.hasNormalTextureTransform=!1,this.hasOcclusionTextureTransform=!1,this.hasMetallicRoughnessTextureTransform=!1,this.useCustomDTRExponentForWater=!1,this.useFillLights=!0,this.draped=!1,this.renderOccluded=!1}get textureCoordinateType(){return+!!this.hasTextures}get hasTextures(){return this.hasColorTexture||this.hasNormalTexture||this.hasMetallicRoughnessTexture||this.emissionSource===3||this.hasOcclusionTexture}get hasVVInstancing(){return this.instanced}};r([x({count:4})],Q.prototype,`alphaDiscardMode`,void 0),r([x({count:3})],Q.prototype,`doubleSidedMode`,void 0),r([x({count:8})],Q.prototype,`pbrMode`,void 0),r([x({count:3})],Q.prototype,`cullFace`,void 0),r([x({count:3})],Q.prototype,`normalType`,void 0),r([x({count:4})],Q.prototype,`customDepthTest`,void 0),r([x({count:8})],Q.prototype,`emissionSource`,void 0),r([x()],Q.prototype,`hasVertexColors`,void 0),r([x()],Q.prototype,`hasSymbolColors`,void 0),r([x()],Q.prototype,`hasVerticalOffset`,void 0),r([x()],Q.prototype,`hasColorTexture`,void 0),r([x()],Q.prototype,`hasMetallicRoughnessTexture`,void 0),r([x()],Q.prototype,`hasOcclusionTexture`,void 0),r([x()],Q.prototype,`hasNormalTexture`,void 0),r([x()],Q.prototype,`hasScreenSizePerspective`,void 0),r([x()],Q.prototype,`hasVertexTangents`,void 0),r([x()],Q.prototype,`hasOccludees`,void 0),r([x()],Q.prototype,`instanced`,void 0),r([x()],Q.prototype,`instancedDoublePrecision`,void 0),r([x()],Q.prototype,`hasModelTransformation`,void 0),r([x()],Q.prototype,`offsetBackfaces`,void 0),r([x()],Q.prototype,`hasVVSize`,void 0),r([x()],Q.prototype,`hasVVColor`,void 0),r([x()],Q.prototype,`receiveShadows`,void 0),r([x()],Q.prototype,`hasShadowHighlights`,void 0),r([x()],Q.prototype,`receiveAmbientOcclusion`,void 0),r([x()],Q.prototype,`receiveGlobalIllumination`,void 0),r([x()],Q.prototype,`textureAlphaPremultiplied`,void 0),r([x()],Q.prototype,`instancedFeatureAttribute`,void 0),r([x()],Q.prototype,`instancedColor`,void 0),r([x()],Q.prototype,`writeDepth`,void 0),r([x()],Q.prototype,`snowCover`,void 0),r([x()],Q.prototype,`hasColorTextureTransform`,void 0),r([x()],Q.prototype,`hasEmissionTextureTransform`,void 0),r([x()],Q.prototype,`hasNormalTextureTransform`,void 0),r([x()],Q.prototype,`hasOcclusionTextureTransform`,void 0),r([x()],Q.prototype,`hasMetallicRoughnessTextureTransform`,void 0);function _n(e){let t=new Ot,{attributes:n,vertex:r,fragment:i,varyings:a}=t,{output:o,offsetBackfaces:s,pbrMode:c,snowCover:l}=e,u=c===1||c===2;if(F(r,e),n.add(`position`,`vec3`),r.inputs.add(`position`,()=>`position`),a.add(`vpos`,`vec3`,{invariant:!0}),t.include(N,e),t.include(Yt,e),t.include(qe,e),t.include(an,e),!C(o))return t.include(en,e),t;t.include(sn,e),O(t.vertex,e),t.include(B,e),t.include(P),s&&t.include(G),a.add(`vNormalWorld`,`vec3`),a.add(`localvpos`,`vec3`,{invariant:!0}),t.include(b,e),t.include(q,e),t.include(e.instancedDoublePrecision?je:Te,e),r.main.add(E`
    forwardDefaultMaterialExternalColor();

    vpos = getVertexInLocalOriginSpace();

    localvpos = vpos - view[3].xyz;
    vpos = subtractOrigin(vpos);
    vNormalWorld = dpNormal(vvLocalNormal(normalModel()));
    vpos = addVerticalOffset(vpos, localOrigin);
    vec4 basePosition = transformPosition(proj, view, vpos);

    forwardTextureCoordinates();
    forwardColorUV();
    forwardEmissiveUV();
    forwardLinearDepthToReadShadow();

    gl_Position = shouldCullByOpacity() ? vec4(1e38, 1e38, 1e38, 1.0) :
    ${w(s,`offsetBackfacingClipPosition(basePosition, vpos, vNormalWorld, cameraPosition);`,`basePosition;`)}
  `);let{hasColorTexture:d,hasColorTextureTransform:f}=e;return i.include(ke,e),i.include(we,e),t.include(J,e),i.include(A,e),t.include(Je,e),O(i,e),Ee(i),i.uniforms.add(Ae,Pe,r.uniforms.get(`localOrigin`),r.uniforms.get(`view`),new D(`ambient`,e=>e.ambient),new D(`diffuse`,e=>e.diffuse)),d&&i.uniforms.add(new S(`tex`,e=>e.texture)),t.include(Y,e),i.include(Ie,e),i.include(X,e),i.include(Ne,e),i.uniforms.add(De).main.add(E`
    discardBySlice(vpos);
    vec4 texColor = ${d?`texture(tex, ${f?`colorUV`:`vuv0`})`:` vec4(1.0)`};
    ${w(d,`${w(e.textureAlphaPremultiplied,`texColor.rgb /= texColor.a;`)}
      discardOrAdjustAlpha(texColor);`)}
    applyPBRFactors();
    float ssao = evaluateAmbientOcclusionInverse();
    ssao *= getBakedOcclusion();

    float additionalAmbientScale = additionalDirectedAmbientLight(vpos + localOrigin);
    vec3 additionalLight = ssao * mainLightIntensity * additionalAmbientScale * ambientBoostFactor * lightingGlobalFactor;
    float shadow = readShadow(additionalAmbientScale, vpos);
    vec3 matColor = max(ambient, diffuse);
    vec3 albedo = mixExternalColor(
      ${w(e.hasVertexColors,`vColor.rgb * `)} matColor,
      texColor.rgb,
      vExternalColor.rgb,
      int(colorMixMode)
    );
    float opacity_ = getDefaultMaterialOpacity(texColor.a);

    vec3 shadingNormal = normalize(vNormalWorld);
    vec3 viewDirection = normalize(vpos - cameraPosition);
    vec3 upNormal = getLocalUp(vpos, localOrigin);

    ${w(l,`vec3 faceNormal = screenDerivativeNormal(vpos);
        float snow = getRealisticTreeSnow(faceNormal, shadingNormal, upNormal);
        albedo = mix(albedo, vec3(1), snow);`)}

    ${E`albedo *= 1.2;
            vec3 viewForward = vec3(view[0][2], view[1][2], view[2][2]);
            float alignmentLightView = clamp(dot(viewForward, -mainLightDirection), 0.0, 1.0);
            float transmittance = 1.0 - clamp(dot(viewForward, shadingNormal), 0.0, 1.0);
            float treeRadialFalloff = vColor.r;
            float backLightFactor = 0.5 * treeRadialFalloff * alignmentLightView * transmittance * (1.0 - shadow);
            additionalLight += backLightFactor * mainLightIntensity;`}

    ${w(u&&l,`applySnowToMRR(snow);`)}

    vec3 shadedColor = evaluateSceneLighting(shadingNormal, albedo, shadow, 1.0 - ssao, additionalLight, viewDirection, upNormal);
    vec4 finalColor = vec4(shadedColor, opacity_);
    outputColorHighlightOLID(applySlice(finalColor, vpos), albedo ${w(l,`, 1.0`)});
  `),t}var vn=Object.freeze(Object.defineProperty({__proto__:null,build:_n},Symbol.toStringTag,{value:`Module`})),yn=class extends Z{constructor(){super(...arguments),this.shader=new ut(vn,()=>d(()=>import(`./RealisticTree.glsl-ydAQh7JE.js`),__vite__mapDeps([27,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26]),import.meta.url))}};yn=r([f(`esri.views.3d.webgl-engine.shaders.RealisticTreeTechnique`)],yn);var bn=class extends He{constructor(e,t){super(e,Sn),this.materialType=`default`,this.supportsEdges=!0,this.intersectRayDraped=void 0,this.intersectScreenPolygonDraped=void 0,this.produces=new Map([[2,e=>be(e)&&!this.transparent],[4,e=>be(e)&&this.transparent]]),this._layout=gn(this.parameters),this._configuration=new Q(t.spherical)}isVisibleForOutput(e){return e===5||e===7||e===6?this.parameters.castShadows:!0}get visible(){let{layerOpacity:e,colorMixMode:t,opacity:n,externalColor:r}=this.parameters,i=t===`replace`?1:n,a=t===`ignore`||isNaN(r[3])?1:r[3];return e*i*a>=St}get _hasEmissiveBase(){return!!this.parameters.emissiveTextureId||!de(this.parameters.emissiveBaseColor,c)}get emissions(){return this.parameters.emissiveStrength>0&&(this.parameters.emissiveSource===0&&this._hasEmissiveBase||this.parameters.emissiveSource===1)?this.transparent?2:1:0}updateConfiguration(e){super.updateConfiguration(e);let{parameters:t,_configuration:n}=this;n.hasNormalTexture=t.hasNormalTexture,n.hasColorTexture=t.hasColorTexture,n.hasMetallicRoughnessTexture=t.hasMetallicRoughnessTexture,n.hasOcclusionTexture=t.hasOcclusionTexture;let{treeRendering:r,doubleSided:i,doubleSidedType:a}=t;n.hasVertexTangents=!r&&t.hasVertexTangents,n.instanced=t.instanced,n.instancedDoublePrecision=t.instancedDoublePrecision,n.hasVVColor=!!t.vvColor,n.hasVVSize=!!t.vvSize,n.hasVerticalOffset=t.verticalOffset!=null,n.hasScreenSizePerspective=t.screenSizePerspective!=null,n.hasSlicePlane=t.hasSlicePlane,n.alphaDiscardMode=t.textureAlphaMode,n.normalType=r?0:t.normalType,n.transparent=this.transparent,n.enableOITOffset=e.enableOITOffset,n.customDepthTest=t.customDepthTest??0,n.hasOccludees=e.hasOccludees,n.cullFace=t.hasSlicePlane?0:t.cullFace,n.hasModelTransformation=!r&&t.modelTransformation!=null,n.hasVertexColors=t.hasVertexColors,n.hasSymbolColors=t.hasSymbolColors,n.doubleSidedMode=r?2:i&&a===`normal`?1:i&&a===`winding-order`?2:0,n.instancedFeatureAttribute=t.instancedFeatureAttribute,n.instancedColor=t.instancedColor,C(e.output)?(n.receiveShadows=t.receiveShadows,n.hasShadowHighlights=Le(n,e),n.receiveAmbientOcclusion=t.receiveAmbientOcclusion&&e.ssao!=null,n.receiveGlobalIllumination=t.receiveAmbientOcclusion&&e.globalIlluminationEnabled):n.receiveShadows=n.hasShadowHighlights=n.receiveAmbientOcclusion=n.receiveGlobalIllumination=!1,n.textureAlphaPremultiplied=!!t.textureAlphaPremultiplied,n.pbrMode=t.usePBR?t.unlit?7:t.isSchematic?2:1:0,n.emissionSource=t.emissionSource,n.offsetBackfaces=!!(this.transparent&&t.offsetTransparentBackfaces),n.snowCover=e.snowCover>0,n.hasColorTextureTransform=!!t.colorTextureTransformMatrix,n.hasNormalTextureTransform=!!t.normalTextureTransformMatrix,n.hasEmissionTextureTransform=!!t.emissiveTextureTransformMatrix,n.hasOcclusionTextureTransform=!!t.occlusionTextureTransformMatrix,n.hasMetallicRoughnessTextureTransform=!!t.metallicRoughnessTextureTransformMatrix}intersectRay(e,t,n,r,i,a){let s=this._getMaterialVerticalOffset(t,n);s!=null&&(r=o(Cn,r,s),i=o(wn,i,s)),a=dt(a,this._configuration,r,i),xt(e,n,r,i,ht(n.verticalOffset),a)}intersectScreenPolygon(e,t,n,r){return mt(ze(e,n,t,r,this._createScreenPolygonVertexDisplacement(t,n)),this._configuration,n.camera.eye)}createGLMaterial(e){return new xn(e)}createBufferWriter(){return new Ct(this._layout)}get transparent(){let{drivenOpacity:e,opacity:t,externalColor:n,layerOpacity:r,texture:i,textureId:a,textureAlphaMode:o,colorMixMode:s}=this.parameters,c=n[3];return e||t<1&&s!==`replace`||c<1&&s!==`ignore`||r<1||(i!=null||a!=null)&&o!==1&&o!==2&&s!==`replace`}_createScreenPolygonVertexDisplacement(e,n){let r=this._getMaterialVerticalOffset(e,n);return r==null?null:{applyToVertex:(e,t,n,i)=>(e[0]=t+r[0],e[1]=n+r[1],e[2]=i+r[2],e),applyToAabb:e=>(t(e,s($,me(e,$),r)),ne(e,s($,u(e,$),r)),e)}}_getMaterialVerticalOffset(t,n){if(this.parameters.verticalOffset==null)return null;let r=n.camera;e(Dn,t[12],t[13],t[14]);let i=null;switch(n.viewingMode){case 1:i=ve(En,Dn);break;case 2:i=ce(En,Tn)}let s=o(On,Dn,r.eye),c=a(s),l=ye(s,s,1/c),u=null;this.parameters.screenSizePerspective&&(u=oe(i,l));let d=Ye(r,c,this.parameters.verticalOffset,u??0,this.parameters.screenSizePerspective,null);return ye(i,i,d),se(kn,i,n.transform.inverseRotation)}},xn=class extends Fe{constructor(e){super({...e,...e.material.parameters})}beginSlot(t){this._material.setParameters({receiveShadows:t.shadowMap.enabled});let n=this._material.parameters;this.updateTexture(n.textureId);let r=t.camera.viewInverseTransposeMatrix;return e(n.origin,r[3],r[7],r[11]),this._material.setParameters(this.textureBindParameters),this.getTechnique(n.treeRendering?yn:Z,t)}},Sn=class extends fn{constructor(){super(...arguments),this.treeRendering=!1,this.useIndexing=!1,this.hasVertexTangents=!1,this.unlit=!1}get hasNormalTexture(){return!this.treeRendering&&!!this.normalTextureId}get hasColorTexture(){return!!this.textureId}get hasMetallicRoughnessTexture(){return!this.treeRendering&&!!this.metallicRoughnessTextureId}get hasOcclusionTexture(){return!this.treeRendering&&!!this.occlusionTextureId}get emissionSource(){return this.emissiveTextureId!=null&&this.emissiveSource===0?3:this.emissiveSource===0?2:1}get hasTextures(){return this.hasColorTexture||this.hasNormalTexture||this.hasMetallicRoughnessTexture||this.emissionSource===3||this.hasOcclusionTexture}},Cn=v(),wn=v(),Tn=te(0,0,1),En=v(),Dn=v(),On=v(),kn=v(),$=v();export{un as a,rn as c,Gt as d,qt as f,hn as i,Qt as l,_n as n,X as o,V as p,pn as r,Y as s,bn as t,G as u};