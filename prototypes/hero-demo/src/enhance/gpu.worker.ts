// Reads the WebGL renderer string off the main thread (creating a GL context can block for hundreds of ms).
const out: { ok: boolean; renderer: string; webgl2: boolean } = { ok: false, renderer: '', webgl2: false };
try {
  const c = new OffscreenCanvas(1, 1);
  const gl2 = c.getContext('webgl2') as WebGL2RenderingContext | null;
  const gl = (gl2 || c.getContext('webgl')) as WebGLRenderingContext | null;
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    out.ok = true;
    out.webgl2 = Boolean(gl2);
    out.renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
} catch {
  /* reported as no WebGL */
}
(self as unknown as Worker).postMessage(out);
export {};
