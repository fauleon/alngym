// Reduz a foto antes de enviar: menor que 3 MB e sem metadados (a nova imagem não leva EXIF/GPS).

export async function prepareImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
  } catch {
    bitmap = null
  }
  if (!bitmap) {
    const url = URL.createObjectURL(file)
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const i = new Image()
        i.onload = () => resolve(i)
        i.onerror = reject
        i.src = url
      })
      return drawToBlob(img, img.naturalWidth, img.naturalHeight, maxSide, quality)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const out = await drawToBlob(bitmap, bitmap.width, bitmap.height, maxSide, quality)
  bitmap.close()
  return out
}

async function drawToBlob(src: CanvasImageSource, w: number, h: number, maxSide: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const cw = Math.round(w * scale)
  const ch = Math.round(h * scale)
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível processar a imagem.')
  ctx.drawImage(src, 0, 0, cw, ch)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('Não foi possível processar a imagem.')
  return blob
}
