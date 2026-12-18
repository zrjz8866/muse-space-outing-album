import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import { MuseCompanion, POSES, type Pose } from "./companion";

const FIELDS = actionFields<typeof Actions>();

type Photo = ApiResponse<typeof api, "listPhotos">["photos"][number];

const MOODS = ["开心", "放松", "兴奋", "治愈", "感动", "平静", "想家", "累但值得"];

function todayStr(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatDate(value: string): string {
  const [y = "", m = "", d = ""] = value.split("-");
  return `${y}.${m}.${d}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

interface StudioState {
  pose: Pose;
  flip: boolean;
  pos: { x: number; y: number };
  size: number;
  bubbleOn: boolean;
  bubbleText: string;
  place: string;
  mood: string;
  caption: string;
  takenAt: string;
}

/** Renders the finished polaroid: photo, Muse, bubble, stamp, handwriting. */
async function compositePolaroid(
  photoImg: HTMLImageElement,
  aspect: number,
  svgEl: SVGSVGElement,
  s: StudioState,
): Promise<Blob> {
  await document.fonts.load('64px "Zhi Mang Xing"').catch(() => undefined);
  const W = 1200;
  const pad = 64;
  const photoW = W - pad * 2;
  const photoH = Math.round(photoW / aspect);
  const bottom = 310;
  const H = pad + photoH + bottom;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");

  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, W, H);

  // photo, cover-cropped into the frame
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, photoW, photoH);
  ctx.clip();
  const scale = Math.max(photoW / photoImg.naturalWidth, photoH / photoImg.naturalHeight);
  const dw = photoImg.naturalWidth * scale;
  const dh = photoImg.naturalHeight * scale;
  ctx.drawImage(photoImg, pad + (photoW - dw) / 2, pad + (photoH - dh) / 2, dw, dh);

  // Muse companion
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute("style");
  clone.removeAttribute("class");
  clone.setAttribute("width", "480");
  clone.setAttribute("height", "524");
  const svgUrl = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml;charset=utf-8" }),
  );
  try {
    const museImg = await loadImage(svgUrl);
    const museW = s.size * photoW;
    const museH = (museW * 262) / 240;
    const cx = pad + s.pos.x * photoW;
    const cy = pad + s.pos.y * photoH;
    ctx.save();
    ctx.translate(cx, cy);
    if (s.flip) ctx.scale(-1, 1);
    ctx.drawImage(museImg, -museW / 2, -museH / 2, museW, museH);
    ctx.restore();

    // speech bubble
    if (s.bubbleOn && s.bubbleText.trim()) {
      const text = s.bubbleText.trim();
      ctx.font = '46px "Zhi Mang Xing", cursive';
      const textW = ctx.measureText(text).width;
      const bw = textW + 56;
      const bh = 78;
      let bx = cx + museW * 0.28;
      let by = cy - museH / 2 - bh + 18;
      bx = Math.min(bx, pad + photoW - bw - 12);
      bx = Math.max(bx, pad + 12);
      by = Math.max(by, pad + 12);
      ctx.fillStyle = "#fffdf6";
      ctx.strokeStyle = "#26332f";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 26);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx + 34, by + bh - 4);
      ctx.lineTo(bx + 18, by + bh + 26);
      ctx.lineTo(bx + 66, by + bh - 4);
      ctx.closePath();
      ctx.fillStyle = "#fffdf6";
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#26332f";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, bx + bw / 2, by + bh / 2 + 4);
    }
  } finally {
    URL.revokeObjectURL(svgUrl);
  }

  // mood stamp, top-right of the photo
  if (s.mood.trim()) {
    ctx.save();
    ctx.translate(pad + photoW - 92, pad + 92);
    ctx.rotate(-0.21);
    ctx.strokeStyle = "rgba(232,90,60,0.92)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(232,90,60,0.95)";
    ctx.font = '44px "Zhi Mang Xing", cursive';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const mood = s.mood.trim();
    if (mood.length <= 2) {
      ctx.fillText(mood, 0, 4);
    } else {
      ctx.fillText(mood.slice(0, 2), 0, -24);
      ctx.fillText(mood.slice(2, 4), 0, 26);
    }
    ctx.restore();
  }
  ctx.restore();

  // handwritten caption + meta on the white border
  ctx.fillStyle = "#26332f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (s.caption.trim()) {
    ctx.font = '72px "Zhi Mang Xing", cursive';
    ctx.fillText(s.caption.trim(), W / 2, pad + photoH + 118, photoW - 40);
  }
  ctx.fillStyle = "#7a8577";
  ctx.font = '46px "Zhi Mang Xing", cursive';
  const meta = [s.place.trim(), formatDate(s.takenAt)].filter(Boolean).join("  ·  ");
  ctx.fillText(meta, W / 2, pad + photoH + (s.caption.trim() ? 216 : 150), photoW - 40);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("export failed"))),
      "image/jpeg",
      0.92,
    );
  });
}

/** Downscaled JPEG of the picked photo, for the illustration action to look at. */
async function downscaleForModel(img: HTMLImageElement): Promise<{ dataBase64: string; mimeType: string }> {
  const max = 1024;
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("export failed"))), "image/jpeg", 0.82),
  );
  const { dataBase64 } = await fileToBase64(blob);
  return { dataBase64, mimeType: "image/jpeg" };
}

export function App() {
  const queryClient = useQueryClient();
  const album = useQuery({ queryKey: ["photos"], queryFn: () => api.listPhotos({}) });
  const photos = album.data?.photos ?? [];
  const placeCount = new Set(photos.map((p) => p.place)).size;

  // --- studio state ---
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [aspect, setAspect] = useState(4 / 3);
  const photoImgRef = useRef<HTMLImageElement | null>(null);
  const photoDataRef = useRef<{ dataBase64: string; mimeType: string } | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const museSvgRef = useRef<SVGSVGElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{ pointerId: number } | null>(null);

  const [pose, setPose] = useState<Pose>("wave");
  const [flip, setFlip] = useState(false);
  const [pos, setPos] = useState({ x: 0.76, y: 0.7 });
  const [size, setSize] = useState(0.36);
  const [bubbleOn, setBubbleOn] = useState(true);
  const [bubbleText, setBubbleText] = useState("我也在！");
  const [place, setPlace] = useState("");
  const [mood, setMood] = useState("开心");
  const [caption, setCaption] = useState("");
  const [note, setNote] = useState("");
  const [takenAt, setTakenAt] = useState(todayStr());
  const [notice, setNotice] = useState("");
  const [placeError, setPlaceError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const albumRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const studio: StudioState = { pose, flip, pos, size, bubbleOn, bubbleText, place, mood, caption, takenAt };

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      photoImgRef.current = img;
      photoDataRef.current = await downscaleForModel(img).catch(() => null);
      setAspect(Math.min(1.7, Math.max(0.72, img.naturalWidth / img.naturalHeight)));
      setPhotoUrl(url);
      setPos({ x: 0.76, y: 0.7 });
      setNotice("照片就位，拖一拖 Muse，把它放到你喜欢的位置");
    } catch {
      URL.revokeObjectURL(url);
      setNotice("这张图打不开，换一张试试");
    }
  }

  function moveMuse(clientX: number, clientY: number) {
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    setPos({
      x: Math.min(0.94, Math.max(0.06, (clientX - rect.left) / rect.width)),
      y: Math.min(0.95, Math.max(0.14, (clientY - rect.top) / rect.height)),
    });
  }

  function onMusePointerDown(event: PointerEvent<HTMLDivElement>) {
    dragRef.current = { pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    moveMuse(event.clientX, event.clientY);
  }
  function onMusePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId === event.pointerId) moveMuse(event.clientX, event.clientY);
  }
  function onMuseKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = 0.03;
    const moves: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setPos((p) => ({
      x: Math.min(0.94, Math.max(0.06, p.x + move.x)),
      y: Math.min(0.95, Math.max(0.14, p.y + move.y)),
    }));
  }

  function requirePlace(): boolean {
    if (!place.trim()) {
      setPlaceError("先写下地点吧，纪念照要有出处");
      return false;
    }
    setPlaceError("");
    return true;
  }

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["photos"] });

  const save = useMutation({
    mutationFn: async () => {
      const img = photoImgRef.current;
      const svg = museSvgRef.current;
      if (!img || !svg) throw new Error("先拍一张或选一张照片");
      const blob = await compositePolaroid(img, aspect, svg, studio);
      const { dataBase64 } = await fileToBase64(blob);
      return api.savePhoto({
        dataBase64,
        pose,
        place: place.trim(),
        mood: mood.trim() || "开心",
        caption: caption.trim(),
        note: note.trim(),
        takenAt,
      });
    },
    onSuccess: () => {
      setNotice("存好啦，已经贴进纪念册");
      albumRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "保存失败，再试一次"),
    onSettled: invalidate,
  });

  const suggest = useMutation({
    mutationFn: () => api.suggestCaption({ place: place.trim(), mood: mood.trim(), note: note.trim() }),
    onSuccess: ({ caption: text }) => {
      setCaption(text);
      setNotice("Muse 想了一句，不喜欢可以改");
    },
    onError: () => setNotice("Muse 一时没想出来，你先自己写一句吧"),
  });

  const illustrate = useMutation({
    mutationFn: () =>
      api.generateIllustration({
        pose,
        ...(photoDataRef.current ? { photo: photoDataRef.current } : {}),
        place: place.trim(),
        mood: mood.trim() || "开心",
        caption: caption.trim(),
        note: note.trim(),
        takenAt,
      }),
    onSuccess: ({ photo, error }) => {
      if (photo) {
        setNotice("插画版画好啦，在纪念册里");
        albumRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        setNotice(error ?? "这次没画出来，等一会儿再试试");
      }
    },
    onError: () => setNotice("这次没画出来，等一会儿再试试"),
    onSettled: invalidate,
  });

  async function download() {
    const img = photoImgRef.current;
    const svg = museSvgRef.current;
    if (!img || !svg) return;
    try {
      const blob = await compositePolaroid(img, aspect, svg, studio);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `外出纪念照-${place.trim() || takenAt}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setNotice("导出失败，再试一次");
    }
  }

  const selected = photos.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="journal-bg min-h-screen text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-hand whitespace-nowrap text-[2.55rem] leading-tight sm:text-5xl">带 Muse 一起出门</h1>
            <p className="mt-1 text-sm text-[var(--dim)]">
              拍一张或选一张照片，记下地点和心情，让 Muse 也出现在合照里。
            </p>
          </div>
          {photos.length > 0 && (
            <p className="font-hand text-2xl text-[var(--teal)]">
              已收集 {photos.length} 张 · 去过 {placeCount} 个地方
            </p>
          )}
        </header>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          {/* ---------- polaroid studio ---------- */}
          <section aria-label="纪念照画布">
            <div className="relative mx-auto max-w-[560px] -rotate-1 bg-[#fffdf6] p-3 pb-4 shadow-[0_18px_40px_rgb(0_0_0/0.25)] sm:p-4">
              <div className="tape absolute -top-3 left-1/2 z-20 h-7 w-28 -translate-x-1/2 -rotate-2 rounded-[2px]" />
              <div
                ref={frameRef}
                className="relative w-full overflow-hidden bg-[#bfe3da]"
                style={{ aspectRatio: String(aspect) }}
              >
                {photoUrl ? (
                  <img src={photoUrl} alt="你选的外出照片" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <PlaceholderScene />
                )}

                {mood.trim() && (
                  <div
                    aria-hidden
                    className="font-hand pointer-events-none absolute right-3 top-3 z-10 flex h-16 w-16 -rotate-12 items-center justify-center rounded-full border-[3px] border-[#e85a3c]/90 text-center text-lg leading-tight text-[#e85a3c] sm:h-[4.5rem] sm:w-[4.5rem]"
                    style={{ boxShadow: "inset 0 0 0 2px #fffdf6, inset 0 0 0 4px rgb(232 90 60 / 0.55)" }}
                  >
                    <span className="max-w-[3.2rem]">{mood.trim().slice(0, 4)}</span>
                  </div>
                )}

                {bubbleOn && bubbleText.trim() && (
                  <div
                    aria-hidden
                    className="font-hand pointer-events-none absolute z-10 max-w-[70%] -translate-y-full whitespace-nowrap rounded-2xl border-2 border-[#26332f] bg-[#fffdf6] px-3 py-1 text-xl leading-snug text-[#26332f] shadow-sm"
                    style={{
                      left: `min(calc(${pos.x * 100}% + ${size * 14}%), 63%)`,
                      top: `calc(${pos.y * 100}% - ${size * 38}%)`,
                    }}
                  >
                    {bubbleText.trim()}
                  </div>
                )}

                <div
                  role="slider"
                  aria-label="Muse 的位置，可拖动或用方向键移动"
                  aria-valuetext={`横向 ${Math.round(pos.x * 100)}%，纵向 ${Math.round(pos.y * 100)}%`}
                  tabIndex={0}
                  className="absolute z-10 cursor-grab touch-none select-none outline-none focus-visible:ring-4 focus-visible:ring-[#ffb84d] active:cursor-grabbing"
                  style={{
                    left: `${pos.x * 100}%`,
                    top: `${pos.y * 100}%`,
                    width: `${size * 100}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                  onPointerDown={onMusePointerDown}
                  onPointerMove={onMusePointerMove}
                  onPointerUp={() => (dragRef.current = null)}
                  onPointerCancel={() => (dragRef.current = null)}
                  onKeyDown={onMuseKeyDown}
                >
                  <div style={flip ? { transform: "scaleX(-1)" } : undefined}>
                    <MuseCompanion pose={pose} svgRef={museSvgRef} className="block h-auto w-full drop-shadow-[0_6px_10px_rgb(0_0_0/0.25)]" />
                  </div>
                </div>
              </div>

              <div className="px-2 pt-3 text-center">
                <p className="font-hand min-h-10 text-3xl leading-tight text-[#26332f]">
                  {caption.trim() || "在这里题一句字"}
                </p>
                <p className="font-hand text-xl text-[#7a8577]">
                  {[place.trim() || "某个地方", formatDate(takenAt)].join("  ·  ")}
                </p>
              </div>
            </div>

            <div className="mx-auto mt-5 flex max-w-[560px] flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="rounded-full bg-[var(--teal)] px-5 py-2.5 font-medium text-white shadow-sm transition hover:brightness-110 dark:text-[#0e2a2b]"
              >
                {photoUrl ? "重新拍一张" : "拍照"}
              </button>
              <button
                type="button"
                onClick={() => albumInputRef.current?.click()}
                className="rounded-full border-2 border-[var(--teal)] bg-[var(--surface)] px-5 py-2.5 font-medium text-[var(--teal)] transition hover:bg-[var(--surface-alt)]"
              >
                从相册选
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                aria-label="拍照"
                className="hidden"
                onChange={handleFile}
              />
              <input
                ref={albumInputRef}
                type="file"
                accept="image/*"
                aria-label="从相册选照片"
                className="hidden"
                onChange={handleFile}
              />
            </div>
            <p className="mt-3 text-center text-xs text-[var(--dim)]">拖动 Muse 可以换位置，选中它后也能用方向键微调</p>
          </section>

          {/* ---------- controls ---------- */}
          <section aria-label="记录这次外出" className="space-y-6">
            <div>
              <h2 className="font-display mb-2 text-lg font-semibold">Muse 摆什么姿势</h2>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">
                {POSES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={pose === p.id}
                    onClick={() => setPose(p.id)}
                    className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-2 transition ${
                      pose === p.id
                        ? "border-[var(--accent)] bg-[var(--surface)] shadow-sm"
                        : "border-transparent bg-[var(--surface-alt)] hover:border-[var(--border)]"
                    }`}
                  >
                    <MuseCompanion pose={p.id} className="h-14 w-auto" />
                    <span className="text-xs">{p.label}</span>
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
                <label className="flex items-center gap-2 text-sm">
                  Muse 大小
                  <input
                    type="range"
                    min={0.18}
                    max={0.6}
                    step={0.01}
                    value={size}
                    aria-label="Muse 大小"
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-32 accent-[#e85a3c]"
                  />
                </label>
                <button
                  type="button"
                  aria-pressed={flip}
                  onClick={() => setFlip((f) => !f)}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm"
                >
                  翻转方向
                </button>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={bubbleOn}
                    onChange={(e) => setBubbleOn(e.target.checked)}
                    className="h-5 w-5 accent-[#e85a3c]"
                  />
                  Muse 说句话
                </label>
              </div>
              {bubbleOn && (
                <input
                  value={bubbleText}
                  aria-label="Muse 说的话"
                  placeholder="比如：我也在！"
                  onChange={(e) => setBubbleText(e.target.value.slice(0, 16))}
                  className="mt-2 w-full max-w-xs rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                />
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="place" className="font-display mb-1 block text-base font-semibold">
                  地点
                </label>
                <input
                  id="place"
                  {...FIELDS.savePhoto.place}
                  value={place}
                  placeholder="比如：西湖边、楼下咖啡馆"
                  onChange={(e) => {
                    setPlace(e.target.value);
                    if (e.target.value.trim()) setPlaceError("");
                  }}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
                />
                {placeError && (
                  <p role="alert" className="mt-1 text-sm text-[var(--accent)]">
                    {placeError}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="takenAt" className="font-display mb-1 block text-base font-semibold">
                  日期
                </label>
                <input
                  id="takenAt"
                  type="date"
                  value={takenAt}
                  onChange={(e) => setTakenAt(e.target.value || todayStr())}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <span className="font-display mb-2 block text-base font-semibold" id="mood-label">
                心情
              </span>
              <div className="flex flex-wrap gap-2" role="group" aria-labelledby="mood-label">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={mood === m}
                    onClick={() => setMood(m)}
                    className={`font-hand rounded-full px-4 py-1 text-xl transition ${
                      mood === m
                        ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-sm"
                        : "bg-[var(--surface)] text-[var(--dim)] ring-1 ring-[var(--border)] hover:text-[var(--text)]"
                    }`}
                  >
                    {m}
                  </button>
                ))}
                <input
                  {...FIELDS.savePhoto.mood}
                  value={MOODS.includes(mood) ? "" : mood}
                  aria-label="自己写一个心情"
                  placeholder="自己写…"
                  onChange={(e) => setMood(e.target.value)}
                  className="font-hand w-28 rounded-full border border-dashed border-[var(--border)] bg-transparent px-4 py-1 text-xl outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="caption" className="font-display mb-1 block text-base font-semibold">
                题字
              </label>
              <div className="flex gap-2">
                <input
                  id="caption"
                  {...FIELDS.savePhoto.caption}
                  value={caption}
                  placeholder="写在拍立得白边上的一句话"
                  onChange={(e) => setCaption(e.target.value)}
                  className="font-hand min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-2xl outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  disabled={suggest.isPending}
                  onClick={() => {
                    if (requirePlace()) suggest.mutate();
                  }}
                  className="shrink-0 rounded-xl bg-[var(--amber)] px-4 py-2 font-medium text-[#4a2c00] shadow-sm transition hover:brightness-105 disabled:opacity-60"
                >
                  {suggest.isPending ? "想一想…" : "让 Muse 想一句"}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="note" className="font-display mb-1 block text-base font-semibold">
                备注 <span className="text-sm font-normal text-[var(--dim)]">（可选，只记在纪念册里）</span>
              </label>
              <textarea
                id="note"
                {...FIELDS.savePhoto.note}
                value={note}
                rows={2}
                placeholder="那天发生了什么小事…"
                onChange={(e) => setNote(e.target.value)}
                className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                disabled={save.isPending}
                onClick={() => {
                  if (!photoUrl) {
                    setNotice("先拍一张或从相册选一张，Muse 才能站进去");
                    return;
                  }
                  if (requirePlace()) save.mutate();
                }}
                className="w-full rounded-2xl bg-[var(--accent)] px-6 py-3.5 text-lg font-semibold text-[var(--on-accent)] shadow-md transition hover:brightness-110 disabled:opacity-60"
              >
                {save.isPending ? "正在贴进纪念册…" : "存进纪念册"}
              </button>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!photoUrl) {
                      setNotice("先选一张照片，才能下载这张纪念照");
                      return;
                    }
                    void download();
                  }}
                  className="flex-1 rounded-2xl border-2 border-[var(--teal)] bg-[var(--surface)] px-4 py-2.5 font-medium text-[var(--teal)]"
                >
                  下载这张
                </button>
                <button
                  type="button"
                  disabled={illustrate.isPending}
                  onClick={() => {
                    if (requirePlace()) illustrate.mutate();
                  }}
                  className="flex-1 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] px-4 py-2.5 font-medium text-[var(--accent)] disabled:opacity-60"
                >
                  {illustrate.isPending ? "Muse 正在画…" : "生成插画版"}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[var(--dim)]">
                插画版会按地点和心情画一张带 Muse 的旅行插画{photoUrl ? "，也会参考你这张照片的景色" : ""}，画好自动存进纪念册，大约需要半分钟。
              </p>
              {notice && (
                <p role="status" className="font-hand text-2xl text-[var(--teal)]">
                  {notice}
                </p>
              )}
            </div>
          </section>
        </div>

        {/* ---------- album ---------- */}
        <section ref={albumRef} aria-label="纪念册" className="mt-16 scroll-mt-6">
          <h2 className="font-hand text-4xl">纪念册</h2>
          {album.isPending ? (
            <p className="mt-4 text-sm text-[var(--dim)]">正在翻开纪念册…</p>
          ) : album.isError ? (
            <div className="mt-4">
              <p className="text-sm text-[var(--dim)]">纪念册没打开。</p>
              <button
                type="button"
                onClick={() => void album.refetch()}
                className="mt-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-sm"
              >
                再试一次
              </button>
            </div>
          ) : photos.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-[var(--border)] px-6 py-10 text-center">
              <MuseCompanion pose="map" className="h-28 w-auto" />
              <p className="font-hand text-3xl">还没有纪念照</p>
              <p className="max-w-sm text-sm text-[var(--dim)]">
                下次出门拍一张，把 Muse 放进画面里，写下地点和心情，第一张就贴在这里。
              </p>
            </div>
          ) : (
            <ul className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
              {photos.map((photo, i) => (
                <li key={photo.id} className={i % 2 === 0 ? "-rotate-1" : "rotate-1"}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(photo.id)}
                    aria-label={`打开纪念照：${photo.place}，${photo.mood}`}
                    className="relative block w-full bg-[#fffdf6] p-2 pb-3 text-left shadow-[0_10px_24px_rgb(0_0_0/0.2)] transition hover:-translate-y-1 hover:shadow-[0_16px_32px_rgb(0_0_0/0.28)]"
                  >
                    <span className="tape absolute -top-2 left-1/2 z-10 h-5 w-16 -translate-x-1/2 -rotate-3 rounded-[2px]" />
                    <img
                      src={photo.url}
                      alt={`${photo.place}的纪念照`}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    {photo.kind === "illustration" && (
                      <span className="absolute left-3 top-3 rounded-full bg-[#14524e]/90 px-2 py-0.5 text-[11px] font-medium text-white">
                        插画版
                      </span>
                    )}
                    <span className="font-hand mt-2 block truncate px-1 text-2xl leading-tight text-[#26332f]">
                      {photo.caption || photo.place}
                    </span>
                    <span className="block truncate px-1 text-xs text-[#7a8577]">
                      {photo.place} · {photo.mood} · {formatDate(photo.takenAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {selected && (
        <PhotoDetail
          key={selected.id}
          photo={selected}
          onClose={() => setSelectedId(null)}
          onChanged={invalidate}
        />
      )}
    </div>
  );
}

function PlaceholderScene() {
  return (
    <svg viewBox="0 0 800 600" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffe3b3" />
          <stop offset="55%" stopColor="#ffd1a9" />
          <stop offset="100%" stopColor="#ffb3a0" />
        </linearGradient>
      </defs>
      <rect width="800" height="600" fill="url(#sky)" />
      <circle cx="640" cy="130" r="58" fill="#ffb84d" />
      <circle cx="640" cy="130" r="80" fill="#ffb84d" opacity="0.25" />
      <ellipse cx="180" cy="120" rx="90" ry="26" fill="#fffdf6" opacity="0.85" />
      <ellipse cx="430" cy="80" rx="70" ry="20" fill="#fffdf6" opacity="0.7" />
      <path d="M0 430 Q200 330 420 410 T800 380 L800 600 L0 600 Z" fill="#7fb8a4" />
      <path d="M0 500 Q260 420 520 480 T800 470 L800 600 L0 600 Z" fill="#14524e" />
      <path d="M330 600 Q400 520 470 600 Z" fill="#f4e3bb" />
      <g fill="#0e3a37">
        <path d="M110 470 l16 -44 l16 44 Z" />
        <path d="M150 486 l13 -36 l13 36 Z" />
        <path d="M660 452 l16 -44 l16 44 Z" />
        <path d="M700 470 l13 -36 l13 36 Z" />
      </g>
    </svg>
  );
}

function PhotoDetail({
  photo,
  onClose,
  onChanged,
}: {
  photo: Photo;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [place, setPlace] = useState(photo.place);
  const [mood, setMood] = useState(photo.mood);
  const [caption, setCaption] = useState(photo.caption);
  const [note, setNote] = useState(photo.note);
  const [takenAt, setTakenAt] = useState(photo.takenAt);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState("");

  const update = useMutation({
    mutationFn: () =>
      api.updatePhoto({ id: photo.id, place: place.trim(), mood: mood.trim(), caption: caption.trim(), note: note.trim(), takenAt }),
    onSuccess: () => setMessage("改好啦"),
    onError: (e) => setMessage(e instanceof Error ? e.message : "没改上，再试一次"),
    onSettled: onChanged,
  });

  const remove = useMutation({
    mutationFn: () => api.deletePhoto({ id: photo.id }),
    onSuccess: onClose,
    onError: () => setMessage("没删掉，再试一次"),
    onSettled: onChanged,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${photo.place}的纪念照详情`}
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-[#fffdf6] p-2.5 pb-3 shadow-md">
          <div className="tape absolute -top-2.5 left-1/2 z-10 h-6 w-20 -translate-x-1/2 -rotate-2 rounded-[2px]" />
          <img src={photo.url} alt={`${photo.place}的纪念照`} className="w-full object-contain" />
          {photo.kind === "illustration" && (
            <span className="absolute left-4 top-4 rounded-full bg-[#14524e]/90 px-2.5 py-0.5 text-xs font-medium text-white">
              插画版
            </span>
          )}
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="detail-place" className="mb-1 block text-sm font-medium">地点</label>
            <input
              id="detail-place"
              {...FIELDS.updatePhoto.place}
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="detail-date" className="mb-1 block text-sm font-medium">日期</label>
            <input
              id="detail-date"
              type="date"
              value={takenAt}
              onChange={(e) => setTakenAt(e.target.value || photo.takenAt)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="detail-mood" className="mb-1 block text-sm font-medium">心情</label>
            <input
              id="detail-mood"
              {...FIELDS.updatePhoto.mood}
              value={mood}
              onChange={(e) => setMood(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label htmlFor="detail-caption" className="mb-1 block text-sm font-medium">题字</label>
            <input
              id="detail-caption"
              {...FIELDS.updatePhoto.caption}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="font-hand w-full rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] px-3 py-1.5 text-2xl outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>
        <div className="mt-3">
          <label htmlFor="detail-note" className="mb-1 block text-sm font-medium">备注</label>
          <textarea
            id="detail-note"
            {...FIELDS.updatePhoto.note}
            value={note}
            rows={2}
            onChange={(e) => setNote(e.target.value)}
            className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--surface-alt)] px-3 py-2 outline-none focus:border-[var(--accent)]"
          />
        </div>

        {message && (
          <p role="status" className="font-hand mt-3 text-2xl text-[var(--teal)]">
            {message}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={update.isPending || !place.trim() || !mood.trim()}
            onClick={() => update.mutate()}
            className="flex-1 rounded-2xl bg-[var(--accent)] px-4 py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-60"
          >
            {update.isPending ? "保存中…" : "保存修改"}
          </button>
          <a
            href={photo.url}
            download={`外出纪念照-${photo.place}.jpg`}
            className="flex-1 rounded-2xl border-2 border-[var(--teal)] px-4 py-2.5 text-center font-medium text-[var(--teal)]"
          >
            下载这张
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-[var(--border)] px-4 py-2.5"
          >
            关闭
          </button>
        </div>

        <div className="mt-4 border-t border-[var(--border)] pt-4">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">这张纪念照删掉就找不回来了，确定吗？</p>
              <button
                type="button"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
                className="rounded-full bg-[#c0392b] px-4 py-1.5 text-sm font-medium text-white disabled:opacity-60"
              >
                {remove.isPending ? "删除中…" : "确定删除"}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm">
                先留着
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="text-sm text-[#c0392b] underline underline-offset-4"
            >
              删除这张纪念照
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
