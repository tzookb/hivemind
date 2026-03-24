import { useState, useCallback, useRef } from 'react';
import Cropper from 'react-easy-crop';
import type { Area, Point } from 'react-easy-crop';
import getCroppedImg from '../utils/cropImage';

interface ImageCropUploadProps {
  /** Called with the cropped image blob and a preview data URL */
  onCropComplete: (blob: Blob, previewUrl: string) => void;
  /** Existing image URL to show as current avatar */
  currentImage?: string;
  /** Size of the output image in px (default 400) */
  outputSize?: number;
  /** Label text above the upload area */
  label?: string;
}

export default function ImageCropUpload({
  onCropComplete,
  currentImage,
  outputSize = 400,
  label = 'Upload Photo',
}: ImageCropUploadProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [preview, setPreview] = useState<string | null>(currentImage ?? null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(reader.result as string);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
    };
    reader.readAsDataURL(file);
  }, []);

  const onCropChange = useCallback((location: Point) => {
    setCrop(location);
  }, []);

  const onZoomChange = useCallback((z: number) => {
    setZoom(z);
  }, []);

  const onCropAreaComplete = useCallback((_: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels);
  }, []);

  const handleSaveCrop = useCallback(async () => {
    if (!imageSrc || !croppedAreaPixels) return;
    setSaving(true);
    try {
      const blob = await getCroppedImg(imageSrc, croppedAreaPixels, outputSize);
      const previewUrl = URL.createObjectURL(blob);
      setPreview(previewUrl);
      setImageSrc(null);
      onCropComplete(blob, previewUrl);
    } catch {
      // silently fail — user can retry
    } finally {
      setSaving(false);
    }
  }, [imageSrc, croppedAreaPixels, outputSize, onCropComplete]);

  const handleCancel = useCallback(() => {
    setImageSrc(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  // Cropping modal overlay
  if (imageSrc) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div
          className="flex flex-col gap-4 rounded-2xl p-6"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            width: 'min(90vw, 480px)',
          }}
        >
          <h3
            className="text-lg font-semibold"
            style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}
          >
            Crop to Face
          </h3>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Drag and zoom to frame the face in the circle.
          </p>

          {/* Cropper area */}
          <div className="relative overflow-hidden rounded-xl" style={{ height: 320 }}>
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={onCropChange}
              onZoomChange={onZoomChange}
              onCropComplete={onCropAreaComplete}
            />
          </div>

          {/* Zoom slider */}
          <div className="flex items-center gap-3">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>-</span>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1"
              style={{ accentColor: 'var(--accent-blue)' }}
            />
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>+</span>
          </div>

          {/* Action buttons */}
          <div className="flex justify-end gap-3">
            <button
              onClick={handleCancel}
              className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              style={{
                color: 'var(--text-secondary)',
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleSaveCrop}
              disabled={saving}
              className="rounded-lg px-4 py-2 text-sm font-medium transition-colors"
              style={{
                color: '#fff',
                background: 'var(--accent-blue)',
                opacity: saving ? 0.6 : 1,
              }}
            >
              {saving ? 'Saving…' : 'Save Crop'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Default state: upload trigger + preview
  return (
    <div className="flex flex-col items-center gap-3">
      {label && (
        <span
          className="text-sm font-medium"
          style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-display)' }}
        >
          {label}
        </span>
      )}

      {/* Preview circle or placeholder */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="group relative flex items-center justify-center overflow-hidden rounded-full transition-all"
        style={{
          width: 120,
          height: 120,
          background: preview ? 'transparent' : 'var(--bg-elevated)',
          border: `2px dashed ${preview ? 'transparent' : 'var(--border-subtle)'}`,
        }}
      >
        {preview ? (
          <>
            <img
              src={preview}
              alt="Cropped preview"
              className="h-full w-full object-cover"
            />
            {/* Hover overlay */}
            <div
              className="absolute inset-0 flex items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100"
              style={{ background: 'rgba(0,0,0,0.5)' }}
            >
              <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <svg width="32" height="32" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} style={{ color: 'var(--text-muted)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-8m0 0l-3 3m3-3l3 3M3 16.5V18a2.25 2.25 0 002.25 2.25h13.5A2.25 2.25 0 0021 18v-1.5" />
            </svg>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Upload
            </span>
          </div>
        )}
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={onFileChange}
        className="hidden"
      />

      {preview && (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="text-xs font-medium transition-colors hover:underline"
          style={{ color: 'var(--accent-blue)' }}
        >
          Change Photo
        </button>
      )}
    </div>
  );
}
