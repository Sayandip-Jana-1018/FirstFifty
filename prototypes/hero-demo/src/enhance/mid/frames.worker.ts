// Decodes frame-sequence images off the main thread and hands back transferable ImageBitmaps.
self.onmessage = async (e: MessageEvent<{ id: number; url: string }>) => {
  const { id, url } = e.data;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status}`);
    const bmp = await createImageBitmap(await res.blob());
    (self as unknown as Worker).postMessage({ id, bmp, bytes: Number(res.headers.get('content-length') || 0) }, [bmp]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
export {};
