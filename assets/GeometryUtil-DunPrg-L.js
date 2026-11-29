const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./FocusArea.glsl-m_kMT4mt.js","./index-CRVjHbvR.js","./index-BqPuxgaN.css","./VertexColor.glsl-BFjjKR-Y.js","./projectPointToVector-KoOkNTeV.js","./computeTranslationToOriginAndRotation-hc44Azfu.js","./BufferView-PvwGQwql.js","./Indices-BiJFqnTm.js","./lineSegment-CLV-wYM5.js","./projectVectorToVector-Cd1kmcg_.js","./orientedBoundingBox-CGtxa6p6.js","./quat-PW3qvQNE.js","./getEmissions.glsl-i8hqliW_.js","./NoParameters-ZDc3QXO4.js","./VertexElementDescriptor-DVcI4qMB.js","./InterleavedLayout-B_AJSOm4.js","./types-Ct5BpG05.js","./VertexAttributeLocations-DJ17ZS2e.js","./AlphaCutoff-CJZts_CI.js","./HUDIntersectorResult-oj35D6Rc.js","./RenderingContext-CZdXEcWr.js","./ProgramCache-CHltTbeU.js","./VertexArrayObject-Dg5R4XbI.js","./VertexBuffer-BiPjlXfF.js","./frustumPlanes-DsNvGIPq.js","./doublePrecisionUtils-Dgo1QQI5.js","./HUDMaterial.glsl-BisSiuhh.js"])))=>i.map(i=>d[i]);
import{$i as e,$w as t,BE as n,Cs as r,Cv as i,EN as a,EO as o,EP as s,H_ as c,Hk as l,IE as u,K_ as d,LA as f,Lv as p,Mh as m,Nh as h,Nv as g,Ob as _,Qx as v,Rh as y,Rw as b,SE as x,TD as S,T_ as C,Ta as w,Tj as T,Ts as E,Ui as D,Uk as O,Vv as ee,Wm as te,Yx as ne,ZS as k,_A as re,_C as ie,av as ae,dv as oe,gk as se,iP as ce,iT as le,kv as A,m_ as ue,oa as de,pC as j,pv as fe,qi as pe,qk as me,rv as he,tN as ge,tS as _e,tv as ve,uA as ye,uj as be,uv as M,v_ as xe,va as Se,vv as N,xC as Ce,xv as P,zv as F}from"./index-CRVjHbvR.js";import{n as we,t as Te}from"./Indices-BiJFqnTm.js";import{$ as Ee,An as De,At as Oe,Bt as ke,Cn as Ae,Ct as je,Dn as Me,Dt as Ne,Ft as Pe,Gt as Fe,Kt as I,Nt as Ie,Ot as Le,Q as Re,Rt as ze,Sn as Be,Tt as Ve,Ut as He,Vt as L,X as Ue,Z as We,bn as Ge,dn as Ke,en as qe,et as Je,in as Ye,jt as Xe,kn as Ze,kt as Qe,ln as $e,mn as et,nn as tt,rn as nt,vt as rt,wn as it,wt as at,xt as ot}from"./VertexColor.glsl-BFjjKR-Y.js";import{r as R}from"./orientedBoundingBox-CGtxa6p6.js";import{g as st,i as ct,j as lt,k as ut,m as z,o as dt,p as B,r as ft}from"./getEmissions.glsl-i8hqliW_.js";import{t as pt}from"./NoParameters-ZDc3QXO4.js";import{i as mt,n as ht,s as gt}from"./InterleavedLayout-B_AJSOm4.js";import{a as _t,t as vt}from"./doublePrecisionUtils-Dgo1QQI5.js";import{n as V,r as yt,t as H}from"./vec3f32-CQLLad-g.js";import{o as bt,r as xt,s as St,u as Ct}from"./RenderingContext-CZdXEcWr.js";import{t as wt}from"./Octree-8jq_hu-9.js";function Tt(e){return Et.has(e)}var Et=new Set(`position.normal.normalCompressed.uv0.size.rotation.offset.perspectiveDivide.centerOffset.groundDistance.previousDelta.lineParameters.sizeFeatureAttribute.profileRight.profileUp.pathVertexInfo.profileRotation.pathRotationUp.pathMaxStretchDistance.featureAttribute.position.size.sizeFeatureAttribute.profileRight.profileUp.profileRotation.pathRotationUp.pathMaxStretchDistance`.split(`.`)),Dt=class{constructor(){this.box=c(),this.sphere=new D}};function Ot(e,t,n){let r=xe(t,At),a=C(t,jt);if(v(n)){let t=i(kt,n[12],n[13],n[14]);g(U,r,t),g(W,a,t),d(e,U),d(e,W)}else if(N(U,r,n),d(e,U),!fe(r,a)){N(W,a,n),d(e,W);for(let t=0;t<3;++t)A(U,r),A(W,a),U[t]=a[t],W[t]=r[t],N(U,U,n),N(W,W,n),d(e,U),d(e,W)}}var kt=j(),U=j(),W=j(),At=j(),jt=j();function Mt(e,t){return e??=[],e.push(t),e}function Nt(e,t){if(e==null)return null;let n=e.filter(e=>e!==t);return n.length===0?null:n}function Pt(e,t,n,r,i){Ft[0]=e.get(t,0),Ft[1]=e.get(t,1),Ft[2]=e.get(t,2),vt(Ft,G,3),n.set(i,0,G[0]),r.set(i,0,G[1]),n.set(i,1,G[2]),r.set(i,1,G[3]),n.set(i,2,G[4]),r.set(i,2,G[5])}var Ft=j(),G=new Float32Array(6),It=class{constructor(e={}){this.id=f(),this.type=0,this._highlightIds=new Set,this._shaderTransformation=null,this._visible=!0,this.castShadow=e.castShadow??!0,this.usesVerticalDistanceToGround=e.usesVerticalDistanceToGround??!1,this.graphicUid=e.graphicUid,this.layerViewUid=e.layerViewUid,e.isElevationSource&&(this.lastValidElevationBB=c()),this._geometries=e.geometries?Array.from(e.geometries):[]}dispose(){this._geometries.length=0}get layer(){return this._layer}set layer(e){mt(this._layer==null||e==null,`Object3D can only be added to a single Layer`),this._layer=e}addGeometry(e){e.visible=this._visible,this._geometries.push(e);for(let t of this._highlightIds)e.addHighlight(t);this._emit(`geometriesChanged`,{object:this,removed:[],added:[e]}),this._highlightIds.size&&this._emit(`highlightChanged`,this),this._invalidateBoundingVolume()}removeGeometry(e){let t=this._geometries.splice(e,1)[0];if(t){for(let e of this._highlightIds)t.removeHighlight(e);this._emit(`geometriesChanged`,{object:this,removed:[t],added:[]}),this._highlightIds.size&&this._emit(`highlightChanged`,this),this._invalidateBoundingVolume()}}removeAllGeometries(){for(;this._geometries.length>0;)this.removeGeometry(0)}replaceGeometries(e){let t=this._geometries,n=Array.from(e);for(let e of t)for(let t of this._highlightIds)e.removeHighlight(t);for(let e of n){e.visible=this._visible;for(let t of this._highlightIds)e.addHighlight(t)}this._geometries=n,this._invalidateBoundingVolume(),this._emit(`geometriesChanged`,{object:this,removed:t,added:n}),this._highlightIds.size&&this._emit(`highlightChanged`,this)}geometryVertexAttributeUpdated(e,t,n=!1){this._emit(`attributesChanged`,{object:this,geometry:e,attribute:t,sync:n}),Tt(t)&&this._invalidateBoundingVolume()}get visible(){return this._visible}set visible(e){if(this._visible!==e){this._visible=e;for(let e of this._geometries)e.visible=this._visible;this._emit(`visibilityChanged`,this)}}maskOccludee(){let e=new De;for(let t of this._geometries)t.occludees=Mt(t.occludees,e);return this._emit(`occlusionChanged`,this),e}removeOcclude(e){for(let t of this._geometries)t.occludees=Nt(t.occludees,e);this._emit(`occlusionChanged`,this)}highlight(e){let t=new Ze(e);for(let e of this._geometries)e.addHighlight(t);return this._emit(`highlightChanged`,this),this._highlightIds.add(t),t}removeHighlight(e){this._highlightIds.delete(e);for(let t of this._geometries)t.removeHighlight(e);this._emit(`highlightChanged`,this)}removeStateID(e){e.channel===0?this.removeHighlight(e):this.removeOcclude(e)}getCombinedStaticTransformation(e,t){return _e(t,this.transformation,e.transformation)}getCombinedShaderTransformation(e,t=he()){return _e(t,this.effectiveTransformation,e.transformation)}get boundingVolumeWorldSpace(){return this._bvWorldSpace||(this._bvWorldSpace=new Dt,this._validateBoundingVolume(this._bvWorldSpace,0)),this._bvWorldSpace}get boundingVolumeObjectSpace(){return this._bvObjectSpace||(this._bvObjectSpace=new Dt,this._validateBoundingVolume(this._bvObjectSpace,1)),this._bvObjectSpace}_validateBoundingVolume(e,t){let n=t===1;for(let t of this._geometries){let r=t.boundingInfo;r&&Ot(e.box,r.box,n?t.transformation:this.getCombinedShaderTransformation(t))}ue(e.box,e.sphere.center);for(let t of this._geometries){let r=t.boundingInfo;if(r==null)continue;let i=n?t.transformation:this.getCombinedShaderTransformation(t),a=w(i);N(Lt,r.sphere.center,i);let o=ee(Lt,e.sphere.center),s=r.sphere.radius*a;e.sphere.radius=Math.max(e.sphere.radius,o+s)}}_invalidateBoundingVolume(){let e=this._bvWorldSpace?.sphere;this._bvObjectSpace=this._bvWorldSpace=void 0,this.layer&&e&&this.layer.notifyObjectBBChanged(this,e)}_emit(e,t){this.layer?.events.emit(e,t)}get geometries(){return this._geometries}get transformation(){return this._transformation??ae}set transformation(e){this._transformation=ne(this._transformation??he(),e),this._invalidateBoundingVolume(),this._emit(`transformationChanged`,this)}get shaderTransformation(){return this._shaderTransformation}set shaderTransformation(e){this._shaderTransformation=e?ne(this._shaderTransformation??he(),e):null,this._invalidateBoundingVolume(),this._emit(`shaderTransformationChanged`,this)}get effectiveTransformation(){return this.shaderTransformation??this.transformation}get test(){}},Lt=j(),Rt=[`layerObjectAdded`,`layerObjectRemoved`,`layerObjectsAdded`,`layerObjectsRemoved`,`transformationChanged`,`shaderTransformationChanged`,`visibilityChanged`,`occlusionChanged`,`highlightChanged`,`geometriesChanged`,`attributesChanged`],zt=class{constructor(e,t,n=``){this.stage=e,this.apiLayerViewUid=n,this.id=f(),this.events=new re,this.visible=!0,this.sliceable=!1,this._objectsAdded=[],this._handles=new be,this._objects=new Map,this._pickable=!0,this.visible=t?.visible??!0,this._pickable=t?.pickable??!0,this.updatePolicy=t?.updatePolicy??0,e.addLayer(this);for(let t of Rt)this._handles.add(this.events.on(t,n=>e.handleEvent(t,n)))}destroy(){this._handles.size&&(this._handles.destroy(),this.stage.removeLayer(this),this.invalidateSpatialQueryAccelerator())}get objects(){return this._objects}getObject(e){return s(this._objects.get(e))}set pickable(e){this._pickable=e}get pickable(){return this._pickable&&this.visible}add(e){this._objects.set(e.id,e),e.layer=this,this.events.emit(`layerObjectAdded`,e),this._octree!=null&&this._objectsAdded.push(e)}remove(e){this._objects.delete(e.id)&&(this.events.emit(`layerObjectRemoved`,e),e.layer=null,this._octree!=null&&(ce(this._objectsAdded,e)||this._octree.remove([e])))}addMany(e){for(let t of e)this._objects.set(t.id,t),t.layer=this;this.events.emit(`layerObjectsAdded`,e),this._octree!=null&&this._objectsAdded.push(...e)}removeMany(e){let t=[];for(let n of e)this._objects.delete(n.id)&&t.push(n);if(t.length!==0&&(this.events.emit(`layerObjectsRemoved`,t),t.forEach(e=>e.layer=null),this._octree!=null)){for(let e=0;e<t.length;)ce(this._objectsAdded,t[e])?(t[e]=t[t.length-1],--t.length):++e;this._octree.remove(t)}}commit(){this.stage.commitLayer(this)}sync(){this.updatePolicy!==1&&this.stage.syncLayer(this.id)}notifyObjectBBChanged(e,t){this._octree!=null&&!this._objectsAdded.includes(e)&&this._octree.update(e,t)}getSpatialQueryAccelerator(){return this._octree==null&&this._objects.size>50?(this._octree=new wt(e=>e.boundingVolumeWorldSpace.sphere),this._octree.add(this._objects.values())):this._octree!=null&&this._objectsAdded.length>0&&(this._octree.add(this._objectsAdded),this._objectsAdded.length=0),this._octree}invalidateSpatialQueryAccelerator(){this._octree=ge(this._octree),this._objectsAdded.length=0}get test(){}},Bt,Vt=class extends ye{static{Bt=this}constructor(e){super(e),this.type=`foggy`,this.fogStrength=.5}clone(){return new Bt({fogStrength:this.fogStrength})}get scattering(){return n(Bt.minScattering,Bt.maxScattering,this.fogStrength**3)}static{this.minScattering=3e-5}static{this.maxScattering=.005}};a([me({foggy:`foggy`}),l({json:{write:{isRequired:!0}}})],Vt.prototype,`type`,void 0),a([l({type:Number,nonNullable:!0,range:{min:0,max:1},json:{write:!0}})],Vt.prototype,`fogStrength`,void 0),Vt=Bt=a([O(`esri.views.3d.environment.FoggyWeather`)],Vt);var Ht=Vt,Ut=class extends ft{constructor(){super(...arguments),this.hasFog=!1}};a([st()],Ut.prototype,`hasFog`,void 0);var Wt=class extends Ut{constructor(){super(...arguments),this.hasEmissive=!1}};a([st()],Wt.prototype,`hasEmissive`,void 0);function Gt(e,t,n){e.push([`olidColor`,new R(t,n,4,!0)])}function Kt(e,t=!1){return e<=1024?t?Array(e).fill(0):Array(e):new Float16Array(e)}function qt(e,t,n){let r=e.isGeographic&&t,{metersPerUnit:i}=e,a=0;return r?(i=1,a=u(n)):e.isGeographic?i=se(e).metersPerDegree:e.isWebMercator&&(a=o(n)),i*Math.max(.2,Math.cos(a))}var K={dash:[4,3],dot:[1,3],"long-dash":[8,3],"short-dash":[4,1],"short-dot":[1,1]},Jt={dash:K.dash,"dash-dot":[...K.dash,...K.dot],dot:K.dot,"long-dash":K[`long-dash`],"long-dash-dot":[...K[`long-dash`],...K.dot],"long-dash-dot-dot":[...K[`long-dash`],...K.dot,...K.dot],none:null,"short-dash":K[`short-dash`],"short-dash-dot":[...K[`short-dash`],...K[`short-dot`]],"short-dash-dot-dot":[...K[`short-dash`],...K[`short-dot`],...K[`short-dot`]],"short-dot":K[`short-dot`],solid:null},Yt=class{constructor(e,t,n){this.image=e,this.width=t,this.length=n,this.uuid=x()}};function Xt(e){return e!=null&&`image`in e}function Zt(e,t){return e==null?e:{pattern:e.slice(),pixelRatio:t}}function Qt(e){return{pattern:[e,e],pixelRatio:2}}function $t(e){switch(e?.type){case`style`:return en(e.style);case`template`:return tn(e.normalizedDashTemplate);case`image`:return new Yt(e.image,e.width,e.length);case void 0:case null:return null}return null}function en(e){return e==null?null:Zt(Jt[e],8)}function tn({dashTemplate:e,hidesLine:t}){return Zt(t||e.length===0?null:e,8)}function nn(e){switch(e?.type){case`style`:return e.style===`none`;case`template`:return e.normalizedDashTemplate.hidesLine;case`image`:case void 0:case null:return!1}return!1}function rn(e,t,n=null){let r=[],i=t.mapPositions,a=an(t,r),o=a.data,s=a.indices.length,c=we(s);return on(t,r,c),ln(t,r,c),sn(t,r,c),cn(t,r,a.indices,c),un(t,r,a.indices,c),dn(t,r),fn(t,r,a.indices,c),pn(e,t,r,o),n!=null&&Gt(r,n,c),new L(e,r,i)}function an(e,t){let{attributeData:{position:n},removeDuplicateStartEnd:r}=e,i=n.length/3,a=i>2&&mn(n)&&r,o=i-+!!a,s=Array(2*(o-1)),c=a?n.slice(0,-3):n,l=0;for(let e=0;e<o-1;e++)s[l++]=e,s[l++]=e+1;let u=new R(c,s,3,a);return t.push([`position`,u]),u}function on(e,t,n){if(e.attributeData.colorFeature!=null)return;let r=e.attributeData.color;t.push([`color`,new R(r??E,n,4)])}function sn(e,t,n){e.attributeData.normal&&t.push([`normal`,new R(e.attributeData.normal,n,3)])}function cn(e,t,n,r){let i=e.attributeData.colorFeature;i!=null&&(typeof i==`number`?t.push([`colorFeatureAttribute`,new R([i],r,1,!0)]):t.push([`colorFeatureAttribute`,new R(i,n,1,!0)]))}function ln(e,t,n){e.attributeData.sizeFeature??t.push([`size`,new R([e.attributeData.size??1],n,1,!0)])}function un(e,t,n,r){let i=e.attributeData.sizeFeature;i!=null&&(typeof i==`number`?t.push([`sizeFeatureAttribute`,new R([i],r,1,!0)]):t.push([`sizeFeatureAttribute`,new R(i,n,1,!0)]))}function dn(e,t){let{attributeData:{position:n,timeStamps:r}}=e;if(!r)return;let i=n.length/3,a=Array(2*(i-1)),o=0;for(let e=0;e<i-1;e++)a[o++]=e,a[o++]=e+1;t.push([`timeStamps`,new R(r,a,4,!0)])}function fn(e,t,n,r){let i=e.attributeData.opacityFeature;i!=null&&(typeof i==`number`?t.push([`opacityFeatureAttribute`,new R([i],r,1,!0)]):t.push([`opacityFeatureAttribute`,new R(i,n,1,!0)]))}function pn(e,{overlayInfo:n},r,i){let a=e.parameters;if(n==null||!hn(a)||a.stipplePattern==null)return;let{renderCoordsHelper:o,spatialReference:s}=n,c=s.isGeographic&&o.viewingMode===1,l=a.worldSized||Xt(a.stipplePattern);if(!l&&!c)return;let u=i;if(c){let e=ve(i.length),t=se(s);for(let n=0;n<e.length;n+=3)k(i,n,e,n,t);u=e}let d=i.length/3,f=I(d+1),p=o.viewingMode===1,m=gn,h=_n,g=0,_=0,v=0;t(m,u[_++],u[_++]),_++,f[0]=0;for(let e=1;e<d+1;++e){e===d&&(_=0);let n=_;t(h,u[_++],u[_++]),_++;let r=(i[v+1]+i[n+1])/2,a=l?qt(s,p,r):1;g+=b(m,h)*a,f[e]=g,[m,h]=[h,m],v=n}r.push([`distanceToStart`,new R(f,r[0][1].indices,1,!0)])}function mn(e){let t=e.length;return e[0]===e[t-3]&&e[1]===e[t-2]&&e[2]===e[t-1]}function hn(e){return`stipplePattern`in e}var gn=te(),_n=te();function vn(e,t){let n=Kt(e.length*4),r=e[0],i=e[e.length-1];for(let a=0;a<e.length;a++)n[a*4]=e[a],n[a*4+1]=r,n[a*4+2]=i,n[a*4+3]=t+.5;return n}function yn(e,t){let n=e[t],r=e[t+1],i=e[t+2];return Math.sqrt(n*n+r*r+i*i)}function bn(e,t){let n=e[t],r=e[t+1],i=e[t+2],a=1/Math.sqrt(n*n+r*r+i*i);e[t]*=a,e[t+1]*=a,e[t+2]*=a}function xn(e,t,n){e[t]*=n,e[t+1]*=n,e[t+2]*=n}function Sn(e,t,n,r,i,a=t){i||=e,i[a]=e[t]+n[r],i[a+1]=e[t+1]+n[r+1],i[a+2]=e[t+2]+n[r+2]}function Cn(e){e.uniforms.add(new Oe(`alignPixelEnabled`,e=>e.alignPixelEnabled)),e.code.add(B`vec4 alignToPixelCenter(vec4 clipCoord, vec2 widthHeight) {
if (!alignPixelEnabled)
return clipCoord;
vec2 xy = vec2(0.500123) + 0.5 * clipCoord.xy / clipCoord.w;
vec2 pixelSz = vec2(1.0) / widthHeight;
vec2 ij = (floor(xy * widthHeight) + vec2(0.5)) * pixelSz;
vec2 result = (ij * 2.0 - vec2(1.0)) * clipCoord.w;
return vec4(result, clipCoord.zw);
}`),e.code.add(B`vec4 alignToPixelOrigin(vec4 clipCoord, vec2 widthHeight) {
if (!alignPixelEnabled)
return clipCoord;
vec2 xy = vec2(0.5) + 0.5 * clipCoord.xy / clipCoord.w;
vec2 pixelSz = vec2(1.0) / widthHeight;
vec2 ij = floor((xy + 0.5 * pixelSz) * widthHeight) * pixelSz;
vec2 result = (ij * 2.0 - vec2(1.0)) * clipCoord.w;
return vec4(result, clipCoord.zw);
}`)}var wn=.5;function Tn(e,t){let n=e.vertex;e.include(Le),e.attributes.add(`position`,`vec3`),e.vertex.inputs.add(`position`,()=>`position`),e.attributes.add(`normal`,`vec3`),t.hasVertexCenterOffset?e.attributes.add(`centerOffset`,`vec3`):n.constants.add(`centerOffset`,`vec3`,[0,0,0]),e.attributes.add(`groundDistance`,`float`),at(n,t),je(n,t),n.uniforms.add(et,new dt(`polygonOffset`,e=>e.shaderPolygonOffset),new Be(`aboveGround`,e=>e.camera.aboveGround?1:-1)),t.hasVerticalOffset&&ot(n),n.code.add(B`struct ProjectHUDAux {
vec3 posModel;
vec3 posView;
vec3 vnormal;
float distanceToCamera;
float absCosAngle;
};`),n.code.add(B`float applyHUDViewDependentPolygonOffset(float pointGroundDistance, float absCosAngle, inout vec3 posView) {
float pointGroundSign = sign(pointGroundDistance);
if (pointGroundSign == 0.0) {
pointGroundSign = aboveGround;
}
float groundRelative = aboveGround * pointGroundSign;
if (polygonOffset > .0) {
float cosAlpha = clamp(absCosAngle, 0.01, 1.0);
float tanAlpha = sqrt(1.0 - cosAlpha * cosAlpha) / cosAlpha;
float factor = (1.0 - tanAlpha / viewport[2]);
if (groundRelative > 0.0) {
posView *= factor;
}
else {
posView /= factor;
}
}
return groundRelative;
}`),(!t.draped||t.hasVerticalOffset)&&n.uniforms.add(Ge),t.draped||(n.uniforms.add(new Be(`hudPixelSizePerDistance`,e=>Math.tan(e.camera.fovY/2)/(e.camera.fullViewport[2]/2))),n.code.add(B`
      void applyHUDVerticalGroundOffset(vec3 normalModel, inout vec3 posModel, inout vec3 posView) {
        float distanceToCamera = length(posView);

        // Compute offset in world units for a half pixel shift
        float pixelOffset = distanceToCamera * hudPixelSizePerDistance * ${B.float(.5)};

        // Apply offset along normal in the direction away from the ground surface
        vec3 modelOffset = normalModel * aboveGround * pixelOffset;

        // Apply the same offset also on the view space position
        vec3 viewOffset = (viewNormal * vec4(modelOffset, 1.0)).xyz;

        posModel += modelOffset;
        posView += viewOffset;
      }
    `)),t.screenCenterOffsetUnitsEnabled&&Ve(n),t.hasScreenSizePerspective&&Qe(n),n.code.add(B`
    vec4 projectPositionHUD(out ProjectHUDAux aux) {
      float pointGroundDistance = groundDistance;
      aux.posModel = position;
      aux.posView = (view * vec4(aux.posModel, 1.0)).xyz;
      aux.vnormal = normal;
      ${t.draped?``:`applyHUDVerticalGroundOffset(aux.vnormal, aux.posModel, aux.posView);`}

      // Screen sized offset in world space, used for example for line callouts
      // Note: keep this implementation in sync with the CPU implementation, see
      //   - MaterialUtil.verticalOffsetAtDistance
      //   - HUDMaterial.applyVerticalOffsetTransformation

      aux.distanceToCamera = length(aux.posView);

      vec3 viewDirObjSpace = normalize(cameraPosition - aux.posModel);
      float cosAngle = dot(aux.vnormal, viewDirObjSpace);

      aux.absCosAngle = abs(cosAngle);

      ${t.hasScreenSizePerspective&&(t.hasVerticalOffset||t.screenCenterOffsetUnitsEnabled)?`vec3 perspectiveFactor = screenSizePerspectiveScaleFactor(aux.absCosAngle, aux.distanceToCamera, screenSizePerspectiveAlignment);`:``}

      ${t.hasVerticalOffset?t.hasScreenSizePerspective?`float verticalOffsetScreenHeight = applyScreenSizePerspectiveScaleFactorFloat(verticalOffset.x, perspectiveFactor);`:`float verticalOffsetScreenHeight = verticalOffset.x;`:``}

      ${t.hasVerticalOffset?B`
            float worldOffset = clamp(verticalOffsetScreenHeight * verticalOffset.y * aux.distanceToCamera, verticalOffset.z, verticalOffset.w);
            vec3 modelOffset = aux.vnormal * worldOffset;
            aux.posModel += modelOffset;
            vec3 viewOffset = (viewNormal * vec4(modelOffset, 1.0)).xyz;
            aux.posView += viewOffset;
            // Since we elevate the object, we need to take that into account
            // in the distance to ground
            pointGroundDistance += worldOffset;`:``}

      float groundRelative = applyHUDViewDependentPolygonOffset(pointGroundDistance, aux.absCosAngle, aux.posView);

      ${t.screenCenterOffsetUnitsEnabled?``:B`
            // Apply x/y in view space, but z in screen space (i.e. along posView direction)
            aux.posView += vec3(centerOffset.x, centerOffset.y, 0.0);

            // Same material all have same z != 0.0 condition so should not lead to
            // branch fragmentation and will save a normalization if it's not needed
            if (centerOffset.z != 0.0) {
              aux.posView -= normalize(aux.posView) * centerOffset.z;
            }
          `}

      vec4 posProj = proj * vec4(aux.posView, 1.0);

      ${t.screenCenterOffsetUnitsEnabled?t.hasScreenSizePerspective?`float centerOffsetY = applyScreenSizePerspectiveScaleFactorFloat(centerOffset.y, perspectiveFactor);`:`float centerOffsetY = centerOffset.y;`:``}

      ${t.screenCenterOffsetUnitsEnabled?`posProj.xy += vec2(centerOffset.x, centerOffsetY) * pixelRatio * 2.0 / viewport.zw * posProj.w;`:``}

      // constant part of polygon offset emulation
      posProj.z -= groundRelative * polygonOffset * posProj.w;
      return posProj;
    }
  `)}var En=B`vec4(0.0, 0.0, 2.0, 1.0)`,Dn=class extends pt{constructor(){super(...arguments),this.effect=0,this.fadeFactor=_(1)}};function On(e){let t=new _t;return t.include(Ae),t.outputs.add(`fragColor`,`vec4`,0),t.fragment.uniforms.add(new ct(`colorTexture`,e=>e.color),new ct(`emissionTexture`,e=>e.emission),new ct(`focusArea`,e=>e.focusArea),new Re(`focusAreaEffectMode`,e=>e.effect),new dt(`fadeFactor`,e=>e.fadeFactor.value)).constants.add(`EffectBright`,`int`,0).code.add(`float getLuminance(in vec4 color) { return color.r * 0.25 + color.g * 0.5 + color.b * 0.25; }`).main.add(`
      float mask = texture(focusArea, uv).r;
      
      if (focusAreaEffectMode == EffectBright) {
        vec4 color = texture(colorTexture, uv);
        float luminance = getLuminance(color);
        fragColor = mask > 0.0 ? color : mix(color, vec4(0.55 * luminance + 0.45), fadeFactor);
      } else {
        if(mask > 0.0) discard;
        fragColor = vec4(vec3(0.0), fadeFactor * 0.67);
      }
  `),e.hasEmissive&&(t.outputs.add(`fragEmission`,`vec4`,1),t.fragment.main.add(B`if (focusAreaEffectMode == EffectBright) {
vec4 color = texture(emissionTexture, uv);
float luminance = getLuminance(color);
fragEmission = mask > 0.0 ? color : mix(color, vec4(0.67 * luminance), fadeFactor);
} else
fragEmission = vec4(vec3(0.0), fadeFactor * 0.9);`)),t}var kn=Object.freeze(Object.defineProperty({__proto__:null,FocusAreaPassParameters:Dn,build:On},Symbol.toStringTag,{value:`Module`})),An=class extends qe{constructor(){super(...arguments),this.shader=new tt(kn,()=>T(()=>import(`./FocusArea.glsl-m_kMT4mt.js`),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25]),import.meta.url)),this.ignoreUnused=!0}initializePipeline(){return xt({colorWrite:bt,blending:Ct})}};An=a([O(`esri.views.3d.webgl-engine.effects.focusArea.FocusAreaTechnique`)],An);var jn=class extends nt{constructor(e){super({...e,view:e.focusAreasView.view}),this.consumes={required:[Ye.FOCUSAREA,Ye.FOCUSAREA_MASK]},this.produces=Ye.FOCUSAREA,this._fadeDirection=0,this._configuration=new Wt,this._passParameters=new Dn}fadeOut(e){this.removeAllHandles(),this._startTime=null,this._fadeDirection=1,this.addHandles(S(()=>this._passParameters.fadeFactor.value,t=>{t===0&&(this.removeAllHandles(),e())})),this.requestRender(2)}precompile(){this._configuration.hasEmissive=this.bindParameters.emissions!==0,this.techniques.precompile(An,this._configuration)}render(e){let t=this.bindParameters;this._startTime??=this.view.stage?.renderer.renderContext.time;let n=this.view.qualitySettings.fadeDuration,r=n>0?Math.min(n,this.view.stage?.renderer.renderContext.time-this._startTime)/n:1,i=this.renderingContext,a=this.techniques.get(An,this._configuration),o=this.input,s=e.find(({name:e})=>e===Ye.FOCUSAREA_MASK),c=this.focusAreasView.style===`bright`;this._passParameters.color=this._passParameters.emission=i.emptyTexture,this._passParameters.focusArea=s.getTexture(),this._passParameters.effect=Mn[this.focusAreasView.style],this._passParameters.fadeFactor.value=this._fadeDirection===0?r:1-r;let l=t.camera,u=l.fullViewport[2],d=l.fullViewport[3],f=c?this.fboCache.acquire(u,d,this.produces):o;if(c){if(this._passParameters.color=o.getTexture(),this._configuration.hasEmissive){this._passParameters.emission=o.getTexture(h);let e=this._passParameters.emission?.descriptor.internalFormat===y.RGBA16F?8:5;f.acquireColor(h,e,`emissive`)}f.moveAttachments(o),i.bindFramebuffer(f.fbo),i.setClearColor(0,0,0,0),i.clear(16384)}else i.bindFramebuffer(f.fbo);return i.bindTechnique(a,t,this._passParameters),i.screen.draw(),r<1&&this.requestRender(2),f}};a([l()],jn.prototype,`consumes`,void 0),a([l()],jn.prototype,`produces`,void 0),a([l({constructOnly:!0})],jn.prototype,`focusAreasView`,void 0),jn=a([O(`esri.views.3d.webgl-engine.effects.focusArea.FocusArea`)],jn);var Mn={bright:0,dark:1},Nn=e=>e?Mn[e]:0;function Pn(e){let n=new _t;n.include(Tn,e),n.vertex.include(Ie,e);let{output:i,hasOcclusionTexture:a,signedDistanceFieldEnabled:o,pixelSnappingEnabled:s,hasEmission:c,hasScreenSizePerspective:l,debugDrawLabelBorder:u,hasVVSize:d,hasVVColor:f,hasRotation:p,occludedFragmentFade:m,sampleSignedDistanceFieldTexelCenter:h,hasVertexColor:g,hasVertexSize:_,hasVertexRotation:v,hasVertexUVi:y}=e;n.include(Le),n.include(Je,e),n.include(Xe,e),n.include(Ue,e);let{vertex:b,fragment:x}=n;x.include(Ee),x.code.add(B`
    vec4 applyFocusAreaStyle(vec4 color, int style) {
      const float factor = 0.46;
      const float factorBright = 0.32;

      if (style == ${B.int(0)}) {
        float luma = (color.r + color.g + color.b) / 3.0;
        float bright = luma * (1.0 - 0.6 * factorBright) + 0.6 * factorBright * color.a;
        float brightScaled = bright * factorBright;
        return vec4(brightScaled, brightScaled, brightScaled, color.a * factorBright);
      }

      float darkScaled = factor * factor;
      return vec4(color.rgb * darkScaled, color.a * factor);
    }
  `),n.varyings.add(`vcolor`,`vec4`),n.varyings.add(`vtc`,`vec2`),n.varyings.add(`vsize`,`vec2`);let S=i===10;b.uniforms.add(et,new Ke(`screenOffset`,(e,n)=>t(Ln,e.screenOffset[0]*2*n.camera.pixelRatio,e.screenOffset[1]*2*n.camera.pixelRatio)),new Ke(`anchorPosition`,e=>In(e)),new $e(`materialColor`,({color:e})=>e),new dt(`materialRotation`,e=>e.rotation),new Ke(`materialSize`,e=>e.size),new ct(`tex`,e=>e.texture)),Ve(b),o&&(b.uniforms.add(new $e(`outlineColor`,e=>e.outlineColor)),x.uniforms.add(new $e(`outlineColor`,e=>Fn(e)?e.outlineColor:r),new dt(`outlineSize`,e=>Fn(e)?e.outlineSize:0))),s&&b.include(Cn),l&&(Ne(b),Qe(b)),u&&n.varyings.add(`debugBorderCoords`,`vec4`),n.attributes.add(`uv0`,`vec2`),y&&n.attributes.add(`uvi`,`vec4`),g&&n.attributes.add(`color`,`vec4`),_&&n.attributes.add(`size`,`vec2`),v&&n.attributes.add(`rotation`,`float`),(d||f)&&n.attributes.add(`featureAttribute`,`vec4`),b.main.add(B`
    ProjectHUDAux projectAux;
    vec4 posProj = projectPositionHUD(projectAux);
    forwardObjectAndLayerIdColor();

    if (rejectBySlice(projectAux.posModel)) {
      gl_Position = ${En};
      return;
    }

    vec2 vertexSize = materialSize${z(_,` * size`)};
    vec2 inputSize;
    ${z(l,B`
        inputSize = screenSizePerspectiveScaleVec2(vertexSize, projectAux.absCosAngle, projectAux.distanceToCamera, screenSizePerspective);
        vec2 screenOffsetScaled = screenSizePerspectiveScaleVec2(screenOffset, projectAux.absCosAngle, projectAux.distanceToCamera, screenSizePerspectiveAlignment);`,B`
        inputSize = vertexSize;
        vec2 screenOffsetScaled = screenOffset;`)}
    ${z(d,B`inputSize *= vvScale(featureAttribute).xx;`)}

    vec2 combinedSize = inputSize * pixelRatio;
    vec4 quadOffset = vec4(0.0);
  `);let C=B`
  ${z(y,B`
    vec2 texSize = vec2(textureSize(tex, 0));
    vec2 uv = mix(uvi.xy, uvi.zw, bvec2(uv0)) / texSize;
    `,B`
    vec2 uv = mix(vec2(0.), vec2(1.), bvec2(uv0));
    `)}

    quadOffset.xy = (uv0 - anchorPosition) * 2.0 * combinedSize;

    ${z(p,B`
        float angle = radians(materialRotation${z(v,` + rotation`)});
        float cosAngle = cos(angle);
        float sinAngle = sin(angle);
        mat2 rotate = mat2(cosAngle, -sinAngle, sinAngle,  cosAngle);

        quadOffset.xy = rotate * quadOffset.xy;
      `)}

    quadOffset.xy = (quadOffset.xy + screenOffsetScaled) / viewport.zw * posProj.w;
  `,w=s?o?B`posProj = alignToPixelOrigin(posProj, viewport.zw) + quadOffset;`:B`posProj += quadOffset;
if (inputSize.x == vertexSize.x) {
posProj = alignToPixelOrigin(posProj, viewport.zw);
}`:B`posProj += quadOffset;`;b.include(We),b.main.add(B`
    ${C}
    ${f?`vcolor = interpolateVVColor(featureAttribute.y) * materialColor;`:g?`vcolor = color * materialColor;`:`vcolor = materialColor;`}

    ${z(i===11,B`vcolor.a = 1.0;`)}

    bool alphaDiscard = vcolor.a < alphaCutoff;
    ${z(o,`alphaDiscard = alphaDiscard && outlineColor.a < alphaCutoff;`)}
    if (alphaDiscard) {
      // "early discard" if both symbol color (= fill) and outline color (if applicable) are transparent
      gl_Position = vec4(1e38, 1e38, 1e38, 1.0);
      return;
    } else {
      ${w}
      gl_Position = posProj;
    }

    vtc = uv;

    ${z(u,B`debugBorderCoords = vec4(uv0, 1.5 / combinedSize);`)}
    vsize = inputSize;
  `);let T=lt(i)&&e.hasFocusAreaStyle&&!e.draped;switch(x.uniforms.add(new ct(`tex`,e=>e.texture)),T&&x.uniforms.add(new Re(`focusAreaStyle`,e=>Nn(e.focusAreaStyle))),m&&!S&&(x.include(Me),x.uniforms.add(new it(`depthMap`,e=>e.mainDepth),new dt(`occludedOpacity`,e=>e.occludedFragmentOpacity?.value??1))),a&&x.uniforms.add(new it(`texOcclusion`,e=>e.hudOcclusion?.attachment)),u?x.main.add(`
        float isBorder = float(any(lessThan(debugBorderCoords.xy, debugBorderCoords.zw)) || any(greaterThan(debugBorderCoords.xy, 1.0 - debugBorderCoords.zw)));
        // don't discard fragments on debug border
        float textureAlphaCutoff = isBorder > 0.0 ? 0.0 : alphaCutoff;
      `):x.main.add(`float textureAlphaCutoff = alphaCutoff;`),x.main.add(`vec2 samplePos = vtc;`),h&&x.main.add(B`float txSize = float(textureSize(tex, 0).x);
float texelSize = 1.0 / txSize;
vec2 scaleFactor = (vsize - txSize) * texelSize;
samplePos += (vec2(1.0, -1.0) * texelSize) * scaleFactor;`),o?x.main.add(B`
      vec4 fillPixelColor = vcolor;

      // Get distance in output units (i.e. pixels)

      float sdf = texture(tex, samplePos).r;
      float pixelDistance = sdf * vsize.x;

      // Create smooth transition from the icon into its outline
      float fillAlphaFactor = clamp(0.5 - pixelDistance, 0.0, 1.0);
      fillPixelColor.a *= fillAlphaFactor;

      if (outlineSize > 0.25) {
        vec4 outlinePixelColor = outlineColor;
        float clampedOutlineSize = min(outlineSize, 0.5*vsize.x);

        // Create smooth transition around outline
        float outlineAlphaFactor = clamp(0.5 - (abs(pixelDistance) - 0.5*clampedOutlineSize), 0.0, 1.0);
        outlinePixelColor.a *= outlineAlphaFactor;

        if (
          outlineAlphaFactor + fillAlphaFactor < textureAlphaCutoff ||
          fillPixelColor.a + outlinePixelColor.a < alphaCutoff
        ) {
          discard;
        }

        // perform un-premultiplied over operator (see https://en.wikipedia.org/wiki/Alpha_compositing#Description)
        float compositeAlpha = outlinePixelColor.a + fillPixelColor.a * (1.0 - outlinePixelColor.a);
        vec3 compositeColor = vec3(outlinePixelColor) * outlinePixelColor.a +
                              vec3(fillPixelColor) * fillPixelColor.a * (1.0 - outlinePixelColor.a);

        ${z(!S,B`fragColor = vec4(compositeColor, compositeAlpha);`)}
      } else {
        if (fillAlphaFactor < textureAlphaCutoff) {
          discard;
        }

        ${z(!S,B`fragColor = premultiplyAlpha(fillPixelColor);`)}
      }

      // visualize SDF:
      // fragColor = vec4(clamp(-pixelDistance/vsize.x*2.0, 0.0, 1.0), clamp(pixelDistance/vsize.x*2.0, 0.0, 1.0), 0.0, 1.0);
      `):x.main.add(B`
        vec4 texColor = texture(tex, samplePos, -0.5);
        if (texColor.a < textureAlphaCutoff) {
          discard;
        }
        ${z(!S,B`fragColor = texColor * premultiplyAlpha(vcolor);`)}
      `),m&&!S&&x.main.add(B`
        float zSample = -linearizeDepth(texelFetch(depthMap, ivec2(gl_FragCoord.xy), 0).x);
        float zFragment = -linearizeDepth(gl_FragCoord.z);
        if (zSample < ${B.float(1-zn)} * zFragment) {
          fragColor *= occludedOpacity;
        }
      `),a&&x.main.add(`fragColor *= texelFetch(texOcclusion, ivec2(gl_FragCoord.xy), 0).r;`),!S&&u&&x.main.add(`fragColor = mix(fragColor, vec4(1.0, 0.0, 1.0, 1.0), isBorder * 0.5);`),i===2&&x.main.add(B`if (fragColor.a < alphaCutoff) {
discard;
}`),T&&x.main.add(B`fragColor = applyFocusAreaStyle(fragColor, focusAreaStyle);`),lt(i)&&c&&x.main.add(`fragEmission = vec4(0.0);`),i){case 1:x.main.add(`
        fragColor = vec4(fragColor.rgb * floatBlendOutputScale, fragColor.a);
        fragAlpha = fragColor.a * floatBlendOutputScale;
      `);break;case 2:x.main.add(`fragColor.rgb /= fragColor.a;`);break;case 11:x.main.add(`outputObjectAndLayerIdColor();`);break;case 10:n.include(rt,e),x.main.add(`outputHighlight(false);`)}return n}function Fn(e){return e.outlineColor[3]>0&&e.outlineSize>0}function In(e){return e.textureIsSignedDistanceField?Rn(e.anchorPosition,e.distanceFieldBoundingBox,Ln):le(Ln,e.anchorPosition),Ln}var Ln=te();function Rn(e,n,r){t(r,e[0]*(n[2]-n[0])+n[0],e[1]*(n[3]-n[1])+n[1])}var zn=.08,Bn=Object.freeze(Object.defineProperty({__proto__:null,anchorPosition:In,build:Pn},Symbol.toStringTag,{value:`Module`})),Vn=class extends qe{constructor(e,t){super(e,t,gt(Hn).concat(gt(Un(t)))),this.shader=new tt(Bn,()=>T(()=>import(`./HUDMaterial.glsl-BisSiuhh.js`),__vite__mapDeps([26,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25]),import.meta.url)),this.ignoreUnused=!0,this.primitiveType=m.TRIANGLE_STRIP}initializePipeline(e){let{draped:t,output:n,depthTestEnabled:r}=e,i=ut(n),a=r&&!t&&!i&&n!==10;return xt({blending:ze(n,!0),depthTest:r&&!t?{func:515}:null,depthWrite:a?St:null,colorWrite:bt,polygonOffset:Pe(e)})}};Vn=a([O(`esri.views.3d.webgl-engine.shaders.HUDMaterialTechnique`)],Vn);var Hn=ht().vec2u8(`uv0`,{glNormalized:!0});function Un(e){let t=ht().vec3f(`position`).vec3f(`normal`).f32(`groundDistance`);return e.hasVertexCenterOffset&&(t=t.vec3f(`centerOffset`)),e.hasVertexColor&&(t=t.vec4u8(`color`,{glNormalized:!0})),e.hasVertexSize&&(t=t.vec2f(`size`)),e.hasVertexRotation&&(t=t.f32(`rotation`)),(e.hasVVColor||e.hasVVSize)&&(t=t.vec4f(`featureAttribute`)),e.hasVertexUVi&&(t=t.vec4i16(`uvi`)),ke()?t.vec4u8(`olidColor`):t}function Wn(){return Kn??=Gn(),Kn}function Gn(){let e=new R([0,0,0,255,255,0,255,255],[0,1,2,3],2,!0);return new He([[`uv0`,e]])}var Kn=null,qn=[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,.5,-.5],[-.5,.5,-.5]],Jn=[0,0,1,-1,0,0,1,0,0,0,-1,0,0,1,0,0,0,-1],Yn=[0,0,1,0,1,1,0,1],Xn=[0,1,2,2,3,0,4,0,3,3,7,4,1,5,6,6,2,1,1,0,4,4,5,1,3,2,6,6,7,3,5,4,7,7,6,5],Zn=Array(36);for(let e=0;e<6;e++)for(let t=0;t<6;t++)Zn[e*6+t]=e;var q=Array(36);for(let e=0;e<6;e++)q[e*6]=0,q[e*6+1]=1,q[e*6+2]=2,q[e*6+3]=2,q[e*6+4]=3,q[e*6+5]=0;function Qn(e,t){Array.isArray(t)||(t=[t,t,t]);let n=Array(24);for(let e=0;e<8;e++)n[e*3]=qn[e][0]*t[0],n[e*3+1]=qn[e][1]*t[1],n[e*3+2]=qn[e][2]*t[2];return new L(e,[[`position`,new R(n,Xn,3,!0)],[`normal`,new R(Jn,Zn,3)],[`uv0`,new R(Yn,q,2)]])}var $n=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5],[0,-.5,0],[0,.5,0]],er=[0,1,-1,1,1,0,0,1,1,-1,1,0,0,-1,-1,1,-1,0,0,-1,1,-1,-1,0],tr=[5,1,0,5,2,1,5,3,2,5,0,3,4,0,1,4,1,2,4,2,3,4,3,0],nr=[0,0,0,1,1,1,2,2,2,3,3,3,4,4,4,5,5,5,6,6,6,7,7,7];function rr(e,t){Array.isArray(t)||(t=[t,t,t]);let n=Array(18);for(let e=0;e<6;e++)n[e*3]=$n[e][0]*t[0],n[e*3+1]=$n[e][1]*t[1],n[e*3+2]=$n[e][2]*t[2];return new L(e,[[`position`,new R(n,tr,3,!0)],[`normal`,new R(er,nr,3)]])}var ir=V(-.5,0,-.5),ar=V(.5,0,-.5),or=V(0,0,.5),sr=V(0,.5,0),J=H(),Y=H(),X=H(),Z=H(),Q=H();p(J,ir,sr),p(Y,ir,ar),M(X,J,Y),P(X,X),p(J,ar,sr),p(Y,ar,or),M(Z,J,Y),P(Z,Z),p(J,or,sr),p(Y,or,ir),M(Q,J,Y),P(Q,Q);var cr=[ir,ar,or,sr],lr=[0,-1,0,X[0],X[1],X[2],Z[0],Z[1],Z[2],Q[0],Q[1],Q[2]],ur=[0,1,2,3,1,0,3,2,1,3,0,2],dr=[0,0,0,1,1,1,2,2,2,3,3,3];function fr(e,t){Array.isArray(t)||(t=[t,t,t]);let n=Array(12);for(let e=0;e<4;e++)n[e*3]=cr[e][0]*t[0],n[e*3+1]=cr[e][1]*t[1],n[e*3+2]=cr[e][2]*t[2];return new L(e,[[`position`,new R(n,ur,3,!0)],[`normal`,new R(lr,dr,3)]])}function pr(e,t,n,r,i={uv:!0}){let a=-Math.PI,o=Math.PI*2,s=-Math.PI/2,c=Math.PI,l=Math.max(3,Math.floor(n)),u=Math.max(2,Math.floor(r)),d=(l+1)*(u+1),f=I(d*3),p=I(d*3),m=I(d*2),h=[],g=0;for(let e=0;e<=u;e++){let n=[],r=e/u,i=s+r*c,d=Math.cos(i);for(let e=0;e<=l;e++){let s=e/l,c=a+s*o,u=Math.cos(c)*d,h=Math.sin(i),_=-Math.sin(c)*d;f[3*g]=u*t,f[3*g+1]=h*t,f[3*g+2]=_*t,p[3*g]=u,p[3*g+1]=h,p[3*g+2]=_,m[2*g]=s,m[2*g+1]=r,n.push(g),++g}h.push(n)}let _=[];for(let e=0;e<u;e++)for(let t=0;t<l;t++){let n=h[e][t],r=h[e][t+1],i=h[e+1][t+1],a=h[e+1][t];e===0?(_.push(n),_.push(i),_.push(a)):e===u-1?(_.push(n),_.push(r),_.push(i)):(_.push(n),_.push(r),_.push(i),_.push(i),_.push(a),_.push(n))}let v=[[`position`,new R(f,_,3,!0)],[`normal`,new R(p,_,3,!0)]];return i.uv&&v.push([`uv0`,new R(m,_,2,!0)]),i.offset&&(v[0][0]=`offset`,v.push([`position`,new R(Float64Array.from(i.offset),we(_.length),3,!0)])),new L(e,v)}function mr(e,t,n,r){let i=hr(t,n,r);return new L(e,i)}function hr(e,t,n){let r=e,i,a;if(n)i=[0,-1,0,1,0,0,0,0,1,-1,0,0,0,0,-1,0,1,0],a=[0,1,2,0,2,3,0,3,4,0,4,1,1,5,2,2,5,3,3,5,4,4,5,1];else{let e=r*(1+Math.sqrt(5))/2;i=[-r,e,0,r,e,0,-r,-e,0,r,-e,0,0,-r,e,0,r,e,0,-r,-e,0,r,-e,e,0,-r,e,0,r,-e,0,-r,-e,0,r],a=[0,11,5,0,5,1,0,1,7,0,7,10,0,10,11,1,5,9,5,11,4,11,10,2,10,7,6,7,1,8,3,9,4,3,4,2,3,2,6,3,6,8,3,8,9,4,9,5,2,4,11,6,2,10,8,6,7,9,8,1]}for(let t=0;t<i.length;t+=3)xn(i,t,e/yn(i,t));let o={};function s(t,n){t>n&&([t,n]=[n,t]);let r=t.toString()+`.`+n.toString();if(o[r])return o[r];let a=i.length;return i.length+=3,Sn(i,t*3,i,n*3,i,a),xn(i,a,e/yn(i,a)),a/=3,o[r]=a,a}for(let e=0;e<t;e++){let e=a.length,t=Array(e*4);for(let n=0;n<e;n+=3){let e=a[n],r=a[n+1],i=a[n+2],o=s(e,r),c=s(r,i),l=s(i,e),u=n*4;t[u]=e,t[u+1]=o,t[u+2]=l,t[u+3]=r,t[u+4]=c,t[u+5]=o,t[u+6]=i,t[u+7]=l,t[u+8]=c,t[u+9]=o,t[u+10]=c,t[u+11]=l}a=t,o={}}let c=Fe(i);for(let e=0;e<c.length;e+=3)bn(c,e);return[[`position`,new R(Fe(i),a,3,!0)],[`normal`,new R(c,a,3,!0)]]}function gr(e,{normal:t,position:n,color:r,rotation:i,size:a,centerOffset:o,groundDistance:s,uvi:c,featureAttribute:l,olidColor:u=null}={}){let d=n?Ce(n):j(),f=t?Ce(t):ie(0,0,1),p=s==null?[1]:[s],m=we(1),h=[[`position`,new R(d,m,3,!0)],[`normal`,new R(f,m,3,!0)]],g=a!=null&&a.length===2?a:null;if(g&&h.push([`size`,new R(g,m,2)]),i!=null&&h.push([`rotation`,new R([i],m,1,!0)]),r){let e=[r[0],r[1],r[2],r.length>3?r[3]:255];h.push([`color`,new R(e,m,4,!0)])}if(c&&h.push([`uvi`,new R(c,m,c.length)]),o&&h.push([`centerOffset`,new R(o,m,3)]),h.push([`groundDistance`,new R(p,m,1)]),l){let e=[l[0],l[1],l[2],l[3]];h.push([`featureAttribute`,new R(e,m,4)])}return u!=null&&Gt(h,u,m),new L(e,h,null,void 0,Wn())}function _r(e,t,n,r,i=!0,a=!0){let o=0,s=t,c=e,l=V(0,o,0),u=V(0,o+c,0),d=V(0,-1,0),f=V(0,1,0);r&&(o=c,u=V(0,0,0),l=V(0,o,0),d=V(0,1,0),f=V(0,-1,0));let p=[u,l],m=[d,f],h=n+2,g=Math.sqrt(c*c+s*s);if(r)for(let e=n-1;e>=0;e--){let t=2*Math.PI/n*e,r=V(Math.cos(t)*s,o,Math.sin(t)*s);p.push(r);let i=V(c*Math.cos(t)/g,-s/g,c*Math.sin(t)/g);m.push(i)}else for(let e=0;e<n;e++){let t=2*Math.PI/n*e,r=V(Math.cos(t)*s,o,Math.sin(t)*s);p.push(r);let i=V(c*Math.cos(t)/g,s/g,c*Math.sin(t)/g);m.push(i)}let _=[],v=[];if(i){for(let e=3;e<p.length;e++)_.push(1),_.push(e-1),_.push(e),v.push(0),v.push(0),v.push(0);_.push(p.length-1),_.push(2),_.push(1),v.push(0),v.push(0),v.push(0)}if(a){for(let e=3;e<p.length;e++)_.push(e),_.push(e-1),_.push(0),v.push(e),v.push(e-1),v.push(1);_.push(0),_.push(2),_.push(p.length-1),v.push(1),v.push(2),v.push(m.length-1)}let y=I(h*3);for(let e=0;e<h;e++)y[e*3]=p[e][0],y[e*3+1]=p[e][1],y[e*3+2]=p[e][2];let b=I(h*3);for(let e=0;e<h;e++)b[e*3]=m[e][0],b[e*3+1]=m[e][1],b[e*3+2]=m[e][2];return[[`position`,new R(y,_,3,!0)],[`normal`,new R(b,v,3,!0)]]}function vr(e,t,n,r,i,a=!0,o=!0){return new L(e,_r(t,n,r,i,a,o))}function yr(e,t,n,r,a,o,s){let c=a?yt(a):V(1,0,0),l=o?yt(o):V(0,0,0);s??=!0;let u=H();P(u,c);let d=H();F(d,u,Math.abs(t));let f=H();F(f,d,-.5),g(f,f,l);let p=V(0,1,0);Math.abs(1-oe(u,p))<.2&&i(p,0,0,1);let m=H();M(m,u,p),P(m,m),M(p,m,u);let h=r*2+(s?2:0),_=r+(s?2:0),v=I(h*3),y=I(_*3),b=I(h*2),x=Array(r*3*(s?4:2)),S=Array(r*3*(s?4:2));s&&(v[(h-2)*3]=f[0],v[(h-2)*3+1]=f[1],v[(h-2)*3+2]=f[2],b[(h-2)*2]=0,b[(h-2)*2+1]=0,v[(h-1)*3]=v[(h-2)*3]+d[0],v[(h-1)*3+1]=v[(h-2)*3+1]+d[1],v[(h-1)*3+2]=v[(h-2)*3+2]+d[2],b[(h-1)*2]=1,b[(h-1)*2+1]=1,y[(_-2)*3]=-u[0],y[(_-2)*3+1]=-u[1],y[(_-2)*3+2]=-u[2],y[(_-1)*3]=u[0],y[(_-1)*3+1]=u[1],y[(_-1)*3+2]=u[2]);let C=(e,t,n)=>{x[e]=t,S[e]=n},w=0,T=H(),E=H();for(let e=0;e<r;e++){let t=2*Math.PI/r*e;F(T,p,Math.sin(t)),F(E,m,Math.cos(t)),g(T,T,E),y[e*3]=T[0],y[e*3+1]=T[1],y[e*3+2]=T[2],F(T,T,n),g(T,T,f),v[e*3]=T[0],v[e*3+1]=T[1],v[e*3+2]=T[2],b[e*2]=e/r,b[e*2+1]=0,v[(e+r)*3]=v[e*3]+d[0],v[(e+r)*3+1]=v[e*3+1]+d[1],v[(e+r)*3+2]=v[e*3+2]+d[2],b[(e+r)*2]=e/r,b[e*2+1]=1;let i=(e+1)%r;C(w++,e,e),C(w++,e+r,e),C(w++,i,i),C(w++,i,i),C(w++,e+r,e),C(w++,i+r,i)}if(s){for(let e=0;e<r;e++){let t=(e+1)%r;C(w++,h-2,_-2),C(w++,e,_-2),C(w++,t,_-2)}for(let e=0;e<r;e++){let t=(e+1)%r;C(w++,e+r,_-1),C(w++,h-1,_-1),C(w++,t+r,_-1)}}let D=[[`position`,new R(v,x,3,!0)],[`normal`,new R(y,S,3,!0)],[`uv0`,new R(b,x,2,!0)]];return new L(e,D)}function br(e,t,n,r,i,a){r||=10,i??=!0,mt(t.length>1);let o=[[0,0,0]],s=[],c=[];for(let e=0;e<r;e++){s.push([0,-e-1,-((e+1)%r)-1]);let t=e/r*2*Math.PI;c.push([Math.cos(t)*n,Math.sin(t)*n])}return xr(e,c,t,o,s,i,a)}function xr(t,n,r,a,o,s,c=V(0,0,0)){let l=n.length,u=I(r.length*l*3+(a.length*6||0)),d=I(r.length*l*3+(a?6:0)),f=[],m=[],h=0,_=0,v=j(),y=j(),b=j(),x=j(),S=j(),C=j(),w=j(),T=j(),E=j(),D=j(),O=j(),ee=j(),te=j(),ne=Se();i(E,0,1,0),p(y,r[1],r[0]),P(y,y),s?(g(T,r[0],c),P(b,T)):i(b,0,0,1),Dr(y,b,E,E,S,b,Or),A(x,b),A(ee,S);for(let e=0;e<a.length;e++)F(C,S,a[e][0]),F(T,b,a[e][2]),g(C,C,T),g(C,C,r[0]),u[h++]=C[0],u[h++]=C[1],u[h++]=C[2];d[_++]=-y[0],d[_++]=-y[1],d[_++]=-y[2];for(let e=0;e<o.length;e++)f.push(o[e][0]>0?o[e][0]:-o[e][0]-1+a.length),f.push(o[e][1]>0?o[e][1]:-o[e][1]-1+a.length),f.push(o[e][2]>0?o[e][2]:-o[e][2]-1+a.length),m.push(0),m.push(0),m.push(0);let k=a.length,re=a.length-1;for(let t=0;t<r.length;t++){let i=!1;t>0&&(A(v,y),t<r.length-1?(p(y,r[t+1],r[t]),P(y,y)):i=!0,g(D,v,y),P(D,D),g(O,r[t-1],x),e(r[t],D,ne),de(ne,pe(O,v),T)?(p(T,T,r[t]),P(b,T),M(S,D,b),P(S,S)):Dr(D,x,ee,E,S,b,Or),A(x,b),A(ee,S)),s&&(g(T,r[t],c),P(te,T));for(let e=0;e<l;e++)if(F(C,S,n[e][0]),F(T,b,n[e][1]),g(C,C,T),P(w,C),d[_++]=w[0],d[_++]=w[1],d[_++]=w[2],g(C,C,r[t]),u[h++]=C[0],u[h++]=C[1],u[h++]=C[2],!i){let t=(e+1)%l;f.push(k+e),f.push(k+l+e),f.push(k+t),f.push(k+t),f.push(k+l+e),f.push(k+l+t);for(let e=0;e<6;e++){let t=f.length-6;m.push(f[t+e]-re)}}k+=l}let ie=r[r.length-1];for(let e=0;e<a.length;e++)F(C,S,a[e][0]),F(T,b,a[e][1]),g(C,C,T),g(C,C,ie),u[h++]=C[0],u[h++]=C[1],u[h++]=C[2];let ae=_/3;d[_++]=y[0],d[_++]=y[1],d[_++]=y[2];let oe=k-l;for(let e=0;e<o.length;e++)f.push(o[e][0]>=0?k+o[e][0]:-o[e][0]-1+oe),f.push(o[e][2]>=0?k+o[e][2]:-o[e][2]-1+oe),f.push(o[e][1]>=0?k+o[e][1]:-o[e][1]-1+oe),m.push(ae),m.push(ae),m.push(ae);let se=[[`position`,new R(u,f,3,!0)],[`normal`,new R(d,m,3,!0)]];return new L(t,se)}function Sr(e,t,n,r,i){let a=ve(t.length*3),o=Array(2*(t.length-1)),s=0,c=0;for(let e=0;e<t.length;e++){for(let n=0;n<3;n++)a[s++]=t[e][n];e>0&&(o[c++]=e-1,o[c++]=e)}let l=[[`position`,new R(a,o,3,!0)]];if(n?.length===t.length&&n[0].length===3){let e=I(n.length*3),r=0;for(let i=0;i<t.length;i++)for(let t=0;t<3;t++)e[r++]=n[i][t];l.push([`normal`,new R(e,o,3,!0)])}if(r&&l.push([`color`,new R(r,Te(r.length/4),4)]),i?.length===t.length){let e=vn(i,1);l.push([`timeStamps`,new R(e,o,4,!0)])}return new L(e,l,null)}function Cr(e,t,n,r,i,a=0){let o=Array(18),s=[[-n,a,i/2],[r,a,i/2],[0,t+a,i/2],[-n,a,-i/2],[r,a,-i/2],[0,t+a,-i/2]],c=[0,1,2,3,0,2,2,5,3,1,4,5,5,2,1,1,0,3,3,4,1,4,3,5];for(let e=0;e<6;e++)o[e*3]=s[e][0],o[e*3+1]=s[e][1],o[e*3+2]=s[e][2];return new L(e,[[`position`,new R(o,c,3,!0)]])}function wr(e,t){let n=e.getMutableAttribute(`position`).data;for(let e=0;e<n.length;e+=3){let r=n[e],a=n[e+1],o=n[e+2];i($,r,a,o),N($,$,t),n[e]=$[0],n[e+1]=$[1],n[e+2]=$[2]}}function Tr(e,t=e){let n=e.attributes,r=n.get(`position`).data,i=n.get(`normal`).data;if(i){let e=t.getMutableAttribute(`normal`).data;for(let t=0;t<i.length;t+=3){let n=i[t+1];e[t+1]=-i[t+2],e[t+2]=n}}if(r){let e=t.getMutableAttribute(`position`).data;for(let t=0;t<r.length;t+=3){let n=r[t+1];e[t+1]=-r[t+2],e[t+2]=n}}}function Er(e,t,n,r,i){return Math.abs(oe(t,e))>i?!1:(M(n,e,t),P(n,n),M(r,n,e),P(r,r),!0)}function Dr(e,t,n,r,i,a,o){return Er(e,t,i,a,o)||Er(e,n,i,a,o)||Er(e,r,i,a,o)}var Or=.99619469809,$=j();export{$t as A,En as C,rn as D,Cn as E,Ht as F,zt as I,It as L,Kt as M,Gt as N,Xt as O,Wt as P,Pt as R,On as S,Tn as T,Hn as _,pr as a,Pn as b,vr as c,fr as d,xr as f,Un as g,Sr as h,Cr as i,nn as j,Qt as k,mr as l,wr as m,Qn as n,gr as o,Dr as p,br as r,yr as s,Tr as t,rr as u,Vn as v,wn as w,Dn as x,In as y,Tt as z};