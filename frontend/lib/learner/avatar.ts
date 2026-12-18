export interface CropPosition { zoom: number; x: number; y: number }

export async function loadAvatarFile(file: File): Promise<HTMLImageElement> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("请选择 JPG、PNG 或 WebP 图片。");
  if (file.size > 8 * 1024 * 1024) throw new Error("请选择小于 8 MB 的图片。");
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try { await image.decode(); }
  catch { URL.revokeObjectURL(url); throw new Error("这张图片无法读取，请换一张。"); }
  return image;
}

export function drawAvatar(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: CropPosition) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("浏览器无法处理图片，请尝试更新浏览器。");
  const edge = Math.min(image.naturalWidth, image.naturalHeight) / crop.zoom;
  const sx = (image.naturalWidth - edge) * crop.x / 100;
  const sy = (image.naturalHeight - edge) * crop.y / 100;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, sx, sy, edge, edge, 0, 0, canvas.width, canvas.height);
}
