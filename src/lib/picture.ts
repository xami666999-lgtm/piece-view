const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 1.0 - (aPos.y * 0.5 + 0.5));
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `
precision mediump float;
uniform sampler2D uTex;
uniform vec2 uSize;
uniform float uAnime;
varying vec2 vUv;
void main() {
  vec2 px = 1.0 / max(uSize, vec2(1.0));
  vec3 c = texture2D(uTex, vUv).rgb;
  vec3 n = texture2D(uTex, vUv + vec2(0.0, -px.y)).rgb;
  vec3 s = texture2D(uTex, vUv + vec2(0.0, px.y)).rgb;
  vec3 e = texture2D(uTex, vUv + vec2(px.x, 0.0)).rgb;
  vec3 w = texture2D(uTex, vUv + vec2(-px.x, 0.0)).rgb;
  vec3 blur = (n + s + e + w) * 0.25;
  float gain = 0.7 + uAnime * 0.55;
  vec3 sharp = clamp(c + (c - blur) * gain, 0.0, 1.0);
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  float edge = abs(luma - dot(n, vec3(0.299, 0.587, 0.114)))
    + abs(luma - dot(s, vec3(0.299, 0.587, 0.114)))
    + abs(luma - dot(e, vec3(0.299, 0.587, 0.114)))
    + abs(luma - dot(w, vec3(0.299, 0.587, 0.114)));
  float line = smoothstep(0.05, 0.22, edge) * uAnime * step(luma, 0.62);
  gl_FragColor = vec4(sharp * (1.0 - 0.38 * line), 1.0);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/** Live sharpen. A higher gain darkens thin lines. It is not an offline 4K upscaler. */
export function paintVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement, gain = 0.7) {
  const gl = canvas.getContext("webgl", { premultipliedAlpha: false, alpha: false });
  if (!gl) return () => undefined;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return () => undefined;
  const program = gl.createProgram();
  if (!program) return () => undefined;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => undefined;
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sizeLoc = gl.getUniformLocation(program, "uSize");
  const animeLoc = gl.getUniformLocation(program, "uAnime");
  let raf = 0;
  let stopped = false;
  const draw = () => {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      const width = Math.min(1280, video.videoWidth);
      const height = Math.max(1, Math.round(width * (video.videoHeight / video.videoWidth)));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(sizeLoc, width, height);
      gl.uniform1f(animeLoc, Math.max(0, Math.min(1.6, gain)));
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } catch {
        /* a cross-origin frame cannot be sampled */
      }
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
