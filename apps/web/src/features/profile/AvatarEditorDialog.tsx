import { Button } from '@heroui/react';
import { useCallback, useEffect, useState } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import { cropImage } from '@/pages/settings/lib/crop-image';

interface AvatarEditorDialogProps {
  file: File;
  onCancel: () => void;
  onSave: (file: File) => Promise<void>;
}

export function AvatarEditorDialog({ file, onCancel, onSave }: AvatarEditorDialogProps) {
  const [imageUrl, setImageUrl] = useState<string>();
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedArea, setCroppedArea] = useState<Area>();
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setImageUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSaving, onCancel]);

  const handleCropComplete = useCallback((_: Area, areaPixels: Area) => {
    setCroppedArea(areaPixels);
  }, []);

  const handleSave = async () => {
    if (!croppedArea || isSaving) return;

    setIsSaving(true);

    try {
      const croppedFile = await cropImage(file, croppedArea);
      await onSave(croppedFile);
    } finally {
      setIsSaving(false);
    }
  };

  if (!imageUrl) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close avatar editor"
        className="absolute inset-0 cursor-default bg-black/60"
        onClick={onCancel}
        disabled={isSaving}
      />

      {/* Dialog */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-editor-title"
        aria-describedby="avatar-editor-description"
        className="relative z-10 w-full max-w-md rounded-xl border border-separator bg-surface p-5 shadow-xl"
      >
        <div className="mb-4">
          <h2 id="avatar-editor-title" className="text-base font-semibold">
            Adjust profile picture
          </h2>

          <p id="avatar-editor-description" className="mt-1 text-sm text-muted">
            Move and resize your photo to get the perfect crop.
          </p>
        </div>

        <div className="relative aspect-square overflow-hidden rounded-lg bg-black">
          <Cropper
            image={imageUrl}
            crop={crop}
            zoom={zoom}
            aspect={1}
            minZoom={1}
            maxZoom={3}
            zoomSpeed={0.1}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={handleCropComplete}
          />
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="avatar-zoom" className="text-sm font-medium">
              Zoom
            </label>

            <span className="text-xs tabular-nums text-muted">{Math.round(zoom * 100)}%</span>
          </div>

          <input
            id="avatar-zoom"
            type="range"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            className="w-full accent-current"
            disabled={isSaving}
          />
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="tertiary" onPress={onCancel} isDisabled={isSaving}>
            Cancel
          </Button>

          <Button
            type="button"
            variant="primary"
            onPress={handleSave}
            isDisabled={!croppedArea || isSaving}
          >
            {isSaving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </section>
    </div>
  );
}
