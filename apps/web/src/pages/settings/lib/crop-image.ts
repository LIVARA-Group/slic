export async function cropImage(
  file: File,
  area: { x: number; y: number; width: number; height: number },
): Promise<File> {
  const bitmap = await createImageBitmap(file);

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Could not create canvas context');
    }

    context.drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, 512, 512);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Could not crop image'));
        },
        'image/webp',
        0.9,
      );
    });

    return new File([blob], 'avatar.webp', {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}
