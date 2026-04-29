"use client";

import * as React from "react";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED = "image/jpeg,image/png,image/webp,image/heic";

const STRINGS = {
  fr: {
    label: "Photo (optionnel)",
    placeholder: "Glisser une image ici, ou cliquer pour parcourir",
    limits: "JPG, PNG, WebP ou HEIC · 5 Mo max",
    remove: "Retirer",
    tooLarge: "Image trop grande — 5 Mo maximum.",
    badType: "Format non supporté.",
  },
  en: {
    label: "Photo (optional)",
    placeholder: "Drop an image here, or click to browse",
    limits: "JPG, PNG, WebP or HEIC · 5 MB max",
    remove: "Remove",
    tooLarge: "Image too large — 5 MB maximum.",
    badType: "Unsupported format.",
  },
} as const;

type Props = {
  value: File | null;
  onChange: (file: File | null) => void;
  locale: "fr" | "en";
};

function readableSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function PhotoUpload({ value, onChange, locale }: Props) {
  const t = STRINGS[locale];
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!value) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const validate = (file: File): string | null => {
    if (file.size > MAX_BYTES) return t.tooLarge;
    if (!ACCEPTED.split(",").includes(file.type) && !file.name.match(/\.(heic|heif|jpe?g|png|webp)$/i)) {
      return t.badType;
    }
    return null;
  };

  const onPick = (file: File | null) => {
    setError(null);
    if (!file) {
      onChange(null);
      return;
    }
    const err = validate(file);
    if (err) {
      setError(err);
      return;
    }
    onChange(file);
  };

  return (
    <div>
      <label className="block text-sm font-mono uppercase tracking-wider text-[color:var(--color-text-muted)] mb-2">
        {t.label}
      </label>
      {value && previewUrl ? (
        <div className="flex items-center gap-3 rounded-lg border border-[color:var(--color-border)] p-3 bg-[color:var(--color-surface)]">
          <img
            src={previewUrl}
            alt=""
            className="w-20 h-20 object-cover rounded"
          />
          <div className="flex-1 text-sm">
            <div className="font-mono">{value.name}</div>
            <div className="text-xs text-[color:var(--color-text-muted)]">
              {readableSize(value.size)} · {value.type || "?"}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onPick(null)}
            className="text-xs font-mono uppercase tracking-wider text-[color:var(--color-danger)] hover:underline"
          >
            {t.remove}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) onPick(f);
          }}
          className="w-full rounded-lg border-2 border-dashed border-[color:var(--color-border)] p-6 text-center hover:border-[color:var(--color-accent)] transition-colors"
        >
          <div className="text-sm">{t.placeholder}</div>
          <div className="text-xs text-[color:var(--color-text-muted)] mt-1">
            {t.limits}
          </div>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        onChange={(e) => onPick(e.currentTarget.files?.[0] ?? null)}
      />
      {error && (
        <p className="mt-2 text-xs text-[color:var(--color-danger)]">{error}</p>
      )}
    </div>
  );
}

export default PhotoUpload;
