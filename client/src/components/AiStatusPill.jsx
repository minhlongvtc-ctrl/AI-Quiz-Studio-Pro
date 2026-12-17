import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAnimationConfig } from '../context/AnimationConfigContext';

export const PRESET_PALETTES = {
  cobalt: {
    label: 'Cobalt Blue',
    c0: [0.025, 0.16, 0.56],
    c1: [0.06, 0.40, 0.92],
    c2: [0.22, 0.74, 1.00],
    c3: [0.95, 0.99, 1.00],
    rim: [0.44, 0.82, 1.00],
    bleed: 'rgba(59, 130, 246, 0.25)',
    shadow: 'rgba(29, 111, 242, 0.36)',
    css0: '#051d52',
    css1: '#0a3a9c',
    css2: '#2563eb',
    css3: '#93c5fd'
  },
  indigo: {
    label: 'Indigo Violet',
    c0: [0.14, 0.08, 0.48],
    c1: [0.36, 0.24, 0.92],
    c2: [0.64, 0.48, 1.00],
    c3: [0.97, 0.95, 1.00],
    rim: [0.76, 0.66, 1.00],
    bleed: 'rgba(124, 58, 237, 0.24)',
    shadow: 'rgba(109, 40, 217, 0.36)',
    css0: '#241063',
    css1: '#4c1d95',
    css2: '#7c3aed',
    css3: '#c4b5fd'
  },
  emerald: {
    label: 'Emerald Teal',
    c0: [0.02, 0.24, 0.26],
    c1: [0.04, 0.56, 0.52],
    c2: [0.18, 0.85, 0.72],
    c3: [0.94, 1.00, 0.98],
    rim: [0.42, 0.95, 0.84],
    bleed: 'rgba(16, 185, 129, 0.24)',
    shadow: 'rgba(5, 150, 105, 0.35)',
    css0: '#042f2e',
    css1: '#0f766e',
    css2: '#10b981',
    css3: '#99f6e4'
  },
  amber: {
    label: 'Amber Solar',
    c0: [0.42, 0.14, 0.02],
    c1: [0.88, 0.40, 0.04],
    c2: [1.00, 0.72, 0.18],
    c3: [1.00, 0.98, 0.90],
    rim: [1.00, 0.84, 0.44],
    bleed: 'rgba(245, 158, 11, 0.24)',
    shadow: 'rgba(217, 119, 6, 0.34)',
    css0: '#451a03',
    css1: '#b45309',
    css2: '#f59e0b',
    css3: '#fde68a'
  }
};

const SIZES = {
  sm: { orb: 32, font: 15, py: 10, pl: 12, pr: 20, gap: 12, radius: 16 },
  md: { orb: 48, font: 21, py: 14, pl: 18, pr: 32, gap: 18, radius: 22 },
  lg: { orb: 60, font: 25, py: 18, pl: 22, pr: 38, gap: 22, radius: 26 }
};

function hexToRgb01(hex, fallback) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255
  ];
}

function hexToRgba(hex, alpha, fallback) {
  if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function buildPalette(cfg) {
  if (cfg.colorMode === 'custom' && cfg.customColors) {
    const { deep, mid, bright, highlight } = cfg.customColors;
    const c0 = hexToRgb01(deep, PRESET_PALETTES.cobalt.c0);
    const c1 = hexToRgb01(mid, PRESET_PALETTES.cobalt.c1);
    const c2 = hexToRgb01(bright, PRESET_PALETTES.cobalt.c2);
    const c3 = hexToRgb01(highlight, PRESET_PALETTES.cobalt.c3);
    const rim = [
      Math.min(1, c2[0] * 0.7 + 0.3),
      Math.min(1, c2[1] * 0.7 + 0.3),
      Math.min(1, c2[2] * 0.7 + 0.3)
    ];
    return {
      c0,
      c1,
      c2,
      c3,
      rim,
      bleed: hexToRgba(mid, 0.25, 'rgba(59, 130, 246, 0.25)'),
      shadow: hexToRgba(mid, 0.36, 'rgba(29, 111, 242, 0.36)'),
      css0: deep || '#06298f',
      css1: mid || '#0f66eb',
      css2: bright || '#38bdf8',
      css3: highlight || '#f2fbff'
    };
  }
  return PRESET_PALETTES[cfg.theme] || PRESET_PALETTES.cobalt;
}

const VERT = 'attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }';

const FRAG = `
precision highp float;
uniform vec2 u_res; uniform float u_time;
uniform vec3 u_c0; uniform vec3 u_c1; uniform vec3 u_c2; uniform vec3 u_c3; uniform vec3 u_rim;
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod(i,289.0);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=1.0/7.0; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
mat2 rot2(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
void main(){
  vec2 uv=(gl_FragCoord.xy/u_res)*2.0-1.0; uv*=1.04;
  float r2=dot(uv,uv); float alpha=smoothstep(1.01,0.955,sqrt(r2));
  if(alpha<=0.001){gl_FragColor=vec4(0.0);return;}
  float z=sqrt(max(0.0,1.0-min(r2,1.0))); vec3 n=vec3(uv,z);
  float t=u_time; vec3 p=n*0.78;
  p.xz=rot2(t*0.45)*p.xz; p.yz=rot2(t*0.28)*p.yz;
  vec3 warp=vec3(snoise(p*0.85+vec3(0.0,t*0.34,t*0.22)),snoise(p*0.85+vec3(3.1,-t*0.29,t*0.19)),snoise(p*0.85+vec3(-2.4,t*0.25,-t*0.31)));
  vec3 wp=p+0.52*warp;
  float wave1=snoise(wp*1.05+vec3(t*0.26,-t*0.18,0.0));
  float wave2=sin(wp.x*2.6+wp.y*2.1+t*0.95)*cos(wp.z*2.2-wp.y*1.8-t*0.72);
  vec3 b1=normalize(vec3(cos(t*0.78),sin(t*0.62)*0.85,0.65+0.25*sin(t*0.5)));
  vec3 b2=normalize(vec3(sin(t*0.58+2.1),cos(t*0.74+1.2)*0.8,0.55+0.3*cos(t*0.43)));
  float pool1=pow(max(0.0,dot(normalize(n+0.28*warp),b1)),2.8);
  float pool2=pow(max(0.0,dot(normalize(n-0.25*warp),b2)),3.2);
  float v=clamp(0.46+0.34*wave1+0.18*wave2+0.44*pool1+0.34*pool2,0.0,1.0);
  vec3 col=mix(u_c0,u_c1,smoothstep(0.10,0.52,v));
  col=mix(col,u_c2,smoothstep(0.44,0.78,v));
  col=mix(col,u_c3,smoothstep(0.66,0.93,v)*0.96);
  col*=mix(0.80,1.06,z);
  col=mix(col,u_rim,pow(1.0-z,2.2)*0.78)+u_c3*pow(1.0-z,4.2)*0.32;
  col+=vec3(1.0)*pow(max(0.0,dot(n,normalize(vec3(-0.32,0.52,0.79)))),10.0)*0.22;
  gl_FragColor=vec4(col,alpha);
}`;

export default function AiStatusPill({
  contextKey = 'default',
  text,
  size: sizeProp,
  overrideConfig = null,
  className = ''
}) {
  const { config: globalCfg, resolveLabel } = useAnimationConfig();
  const cfg = overrideConfig || globalCfg;

  const displayText = overrideConfig
    ? overrideConfig.overrideAllTexts
      ? overrideConfig.defaultText
      : overrideConfig.contextLabels?.[contextKey] || text || overrideConfig.defaultText
    : resolveLabel(contextKey, text);

  const sz = SIZES[sizeProp || cfg.size] || SIZES.md;
  const pal = useMemo(() => buildPalette(cfg), [cfg]);
  const dark = cfg.surface === 'dark';
  const speed = Math.min(2.2, Math.max(0.4, Number(cfg.speed) || 1.0));

  const canvasRef = useRef(null);
  const palRef = useRef(pal);
  const speedRef = useRef(speed);
  const [webglFailed, setWebglFailed] = useState(false);

  // Cập nhật ref động trực tiếp để KHÔNG BAO GIỜ re-mount WebGL Context khi đổi màu/tốc độ/chữ
  palRef.current = pal;
  speedRef.current = speed;

  const useWebGL = cfg.engine !== 'css' && !webglFailed;

  useEffect(() => {
    if (!useWebGL) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const onContextLost = (ev) => {
      ev.preventDefault();
      setWebglFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance'
    });
    if (!gl) {
      setWebglFailed(true);
      return () => canvas.removeEventListener('webglcontextlost', onContextLost);
    }

    const makeShader = (type, src) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = makeShader(gl.VERTEX_SHADER, VERT);
    const fs = makeShader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      setWebglFailed(true);
      return () => canvas.removeEventListener('webglcontextlost', onContextLost);
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return () => canvas.removeEventListener('webglcontextlost', onContextLost);
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const pos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uC0 = gl.getUniformLocation(prog, 'u_c0');
    const uC1 = gl.getUniformLocation(prog, 'u_c1');
    const uC2 = gl.getUniformLocation(prog, 'u_c2');
    const uC3 = gl.getUniformLocation(prog, 'u_c3');
    const uRim = gl.getUniformLocation(prog, 'u_rim');

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(sz.orb * dpr);
    canvas.height = Math.round(sz.orb * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);

    let raf = 0;
    let simTime = 0;
    let prev = performance.now();

    const render = (now) => {
      // Giới hạn deltaTime <= 50ms để chống nhảy hình khi chuyển tab hoặc máy bận
      const dt = Math.min(Math.max(now - prev, 0), 50) * 0.001;
      prev = now;
      simTime += dt * speedRef.current;

      const p = palRef.current;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, simTime);
      gl.uniform3fv(uC0, p.c0);
      gl.uniform3fv(uC1, p.c1);
      gl.uniform3fv(uC2, p.c2);
      gl.uniform3fv(uC3, p.c3);
      gl.uniform3fv(uRim, p.rim);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      try {
        gl.deleteBuffer(buf);
        gl.deleteProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      } catch {
        // ignore cleanup error
      }
    };
  }, [sz.orb, useWebGL]);

  if (cfg.enabled === false) return null;

  const cssSpinDuration = `${(3.8 / speed).toFixed(2)}s`;
  const shimmerClass = cfg.shimmer
    ? dark
      ? 'liquid-orb-shimmer-dark'
      : 'liquid-orb-shimmer-light'
    : '';

  return (
    <div
      role="status"
      aria-live="polite"
      className={className}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        gap: sz.gap,
        padding: `${sz.py}px ${sz.pr}px ${sz.py}px ${sz.pl}px`,
        borderRadius: sz.radius,
        overflow: 'hidden',
        isolation: 'isolate',
        maxWidth: '100%',
        background: dark
          ? 'linear-gradient(105deg, rgba(18,36,68,0.94), rgba(15,23,42,0.98))'
          : 'linear-gradient(105deg, rgba(232,244,255,0.96) 0%, rgba(246,250,255,0.98) 28%, #fff 65%)',
        border: dark ? '1px solid rgba(148,163,184,0.18)' : '1px solid rgba(255,255,255,0.92)',
        boxShadow: dark
          ? '0 14px 36px -6px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08)'
          : '0 8px 24px -4px rgba(15,23,42,0.08), 0 18px 42px -12px rgba(37,99,235,0.14), inset 0 1px 0 #fff'
      }}
    >
      {/* Ánh sáng tỏa mềm bên trái thanh pill */}
      <div
        style={{
          position: 'absolute',
          left: -18,
          top: '50%',
          width: 150,
          height: 150,
          transform: 'translate3d(0, -50%, 0)',
          pointerEvents: 'none',
          zIndex: 0,
          background: `radial-gradient(circle, ${pal.bleed} 0%, transparent 74%)`
        }}
      />

      {/* Quả cầu lỏng 3D (WebGL GPU Shader hoặc Pure CSS GPU Fallback) */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: sz.orb,
          height: sz.orb,
          flexShrink: 0,
          filter: `drop-shadow(0 4px 12px ${pal.shadow})`
        }}
      >
        {useWebGL ? (
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%', borderRadius: '9999px', display: 'block' }}
          />
        ) : (
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              borderRadius: '9999px',
              overflow: 'hidden',
              background: `radial-gradient(circle at 35% 30%, ${pal.css2}, ${pal.css1} 58%, ${pal.css0} 100%)`,
              boxShadow: `inset 0 0 10px ${pal.css3 || '#ffffff'}`
            }}
          >
            <div
              className="liquid-orb-css-spin"
              style={{
                position: 'absolute',
                inset: '-30%',
                background: `conic-gradient(from 0deg, transparent 0%, ${pal.css3 || '#ffffff'} 25%, ${pal.css2} 50%, transparent 75%, ${pal.css1} 100%)`,
                opacity: 0.72,
                filter: 'blur(4px)',
                animationDuration: cssSpinDuration
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: '12%',
                left: '16%',
                width: '36%',
                height: '28%',
                borderRadius: '9999px',
                background: 'radial-gradient(circle, rgba(255,255,255,0.85) 0%, transparent 75%)',
                transform: 'translate3d(0, 0, 0)'
              }}
            />
          </div>
        )}
      </div>

      {/* Nhãn trạng thái */}
      <span
        className={shimmerClass}
        style={{
          position: 'relative',
          zIndex: 1,
          fontSize: sz.font,
          fontWeight: 500,
          letterSpacing: '-0.02em',
          color: cfg.shimmer ? undefined : dark ? '#f1f5f9' : '#1e293b',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis'
        }}
      >
        {displayText}
      </span>
    </div>
  );
}
