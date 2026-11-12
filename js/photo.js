// Foto's clientside verkleinen vóór upload: max ~1500px lange zijde, JPEG ~0.85.
// Houdt de payload onder de serverless-limiet en de AI-kosten laag.

const MAX_SIDE = 1500;
const QUALITY = 0.85;

async function loadBitmap(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch { /* val terug op <img> */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Kon ${file.name || 'foto'} niet lezen`)); };
    img.src = url;
  });
}

/** @returns {Promise<{data: string, mediaType: string}>} base64 zonder data:-prefix */
export async function resizeImage(file) {
  const img = await loadBitmap(file);
  const w = img.width || img.naturalWidth;
  const h = img.height || img.naturalHeight;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  if (img.close) img.close();
  const dataUrl = canvas.toDataURL('image/jpeg', QUALITY);
  return { data: dataUrl.slice(dataUrl.indexOf(',') + 1), mediaType: 'image/jpeg' };
}
