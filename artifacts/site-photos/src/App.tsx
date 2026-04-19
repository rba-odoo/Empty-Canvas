import { useEffect, useRef, useState } from "react";

type Photo = {
  id: string;
  dataUrl: string;
  caption: string;
  project: string;
  takenAt: string;
};

const PROJECTS = [
  "Phase 1 - 101 Kumar Residence",
  "Phase 2 - 303C2 Sharma Villa",
  "Phase 2 - 412 Singh Apartment",
  "Phase 3 - 105 Sales Office",
];

const STORAGE_KEY = "site-photos-demo:v1";

function loadPhotos(): Photo[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as Photo[];
  } catch {
    return [];
  }
}

function savePhotos(photos: Photo[]): { ok: true } | { ok: false; reason: string } {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(photos));
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const isQuota =
      /quota|exceeded|QuotaExceededError/i.test(msg) ||
      (e as { name?: string })?.name === "QuotaExceededError";
    return {
      ok: false,
      reason: isQuota
        ? "Phone storage for this demo is full. Delete some photos and try again."
        : `Couldn't save photo (${msg}).`,
    };
  }
}

function fileToDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString();
}

export default function App() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [project, setProject] = useState(PROJECTS[0]);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [filterProject, setFilterProject] = useState<string>("all");
  const [viewerId, setViewerId] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotos(loadPhotos());
  }, []);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setBusy(true);
    setNotice(null);
    let added = 0;
    let failed = 0;
    let storageError: string | null = null;
    let working = photos;
    try {
      for (const file of Array.from(files)) {
        try {
          const dataUrl = await fileToDataUrl(file);
          const photo: Photo = {
            id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            dataUrl,
            caption: caption.trim(),
            project,
            takenAt: new Date().toISOString(),
          };
          const candidate = [photo, ...working];
          const result = savePhotos(candidate);
          if (result.ok) {
            working = candidate;
            added += 1;
          } else {
            storageError = result.reason;
            break;
          }
        } catch {
          failed += 1;
        }
      }
      setPhotos(working);
      if (added > 0) setCaption("");
      const parts: string[] = [];
      if (added > 0) parts.push(`Saved ${added} photo${added === 1 ? "" : "s"}.`);
      if (failed > 0) parts.push(`${failed} couldn't be read.`);
      if (storageError) parts.push(storageError);
      if (parts.length > 0) setNotice(parts.join(" "));
    } finally {
      setBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  }

  function deletePhoto(id: string) {
    const next = photos.filter((p) => p.id !== id);
    const result = savePhotos(next);
    if (!result.ok) {
      setNotice(result.reason);
      return;
    }
    setPhotos(next);
    if (viewerId === id) setViewerId(null);
  }

  const visible =
    filterProject === "all"
      ? photos
      : photos.filter((p) => p.project === filterProject);

  const viewerPhoto = photos.find((p) => p.id === viewerId) || null;

  const counts = photos.reduce<Record<string, number>>((acc, p) => {
    acc[p.project] = (acc[p.project] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-md px-4 pb-32 pt-5">
        <header className="mb-4">
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-500">
            XX · Site Companion
          </div>
          <h1 className="text-xl font-semibold mt-0.5">Site Photos</h1>
          <p className="text-xs text-slate-500 mt-1">
            Capture project photos from your phone. Tap a tile to view or
            delete. Demo — saved on this device only.
          </p>
        </header>

        <section className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm">
          <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 mb-1">
            Project
          </label>
          <select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            {PROJECTS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <label className="block text-[10px] font-medium uppercase tracking-wider text-slate-500 mt-3 mb-1">
            Caption (optional)
          </label>
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="e.g. Wardrobe carcass installed"
            className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
              className="h-12 rounded-xl bg-slate-900 text-white text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              Take Photo
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => galleryRef.current?.click()}
              className="h-12 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
              Upload
            </button>
          </div>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />

          {busy && (
            <div className="mt-2 text-[11px] text-slate-500">Saving…</div>
          )}
          {notice && !busy && (
            <div className="mt-2 flex items-start justify-between gap-2 rounded-md bg-slate-100 px-2.5 py-1.5 text-[11px] text-slate-700">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-slate-400"
                aria-label="Dismiss"
              >
                ×
              </button>
            </div>
          )}
        </section>

        <section className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-700">
              Recent ({visible.length})
            </h2>
            <select
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
              className="text-xs h-7 rounded-md border border-slate-300 bg-white px-2"
            >
              <option value="all">All projects</option>
              {PROJECTS.map((p) => (
                <option key={p} value={p}>
                  {p} {counts[p] ? `(${counts[p]})` : ""}
                </option>
              ))}
            </select>
          </div>

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center">
              <div className="text-slate-400 text-sm">No photos yet</div>
              <div className="text-slate-400 text-[11px] mt-1">
                Tap "Take Photo" above to start.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {visible.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setViewerId(p.id)}
                  className="aspect-square overflow-hidden rounded-lg bg-slate-200 relative active:opacity-80"
                >
                  <img
                    src={p.dataUrl}
                    alt={p.caption || p.project}
                    className="w-full h-full object-cover"
                  />
                  {p.caption && (
                    <div className="absolute bottom-0 inset-x-0 px-1.5 py-1 bg-gradient-to-t from-black/70 to-transparent text-[10px] text-white truncate">
                      {p.caption}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {viewerPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col"
          onClick={() => setViewerId(null)}
        >
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setViewerId(null);
              }}
              className="text-sm"
            >
              Close
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                deletePhoto(viewerPhoto.id);
              }}
              className="text-sm text-red-400"
            >
              Delete
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center px-4">
            <img
              src={viewerPhoto.dataUrl}
              alt={viewerPhoto.caption}
              className="max-h-full max-w-full object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
          <div className="px-5 py-4 text-white text-xs space-y-0.5">
            <div className="font-medium">{viewerPhoto.project}</div>
            {viewerPhoto.caption && <div>{viewerPhoto.caption}</div>}
            <div className="text-white/60">{formatTime(viewerPhoto.takenAt)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
