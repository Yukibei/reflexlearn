"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { Camera, Check } from "lucide-react";
import { UserAvatar } from "@/components/learner/UserAvatar";
import { drawAvatar, loadAvatarFile, type CropPosition } from "@/lib/learner/avatar";
import type { AvatarKind } from "@/lib/learner/types";
import styles from "./AccountEditor.module.css";

const INITIAL_CROP: CropPosition = { zoom: 1, x: 50, y: 50 };

export function AvatarEditor({ name, kind, value, disabled, onChange }: {
  name: string; kind: AvatarKind; value: string; disabled: boolean; onChange: (image: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const request = useRef(0);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<CropPosition>(INITIAL_CROP);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => () => { request.current += 1; }, []);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.src); }, [image]);
  useEffect(() => {
    if (open && image && canvas.current) drawAvatar(canvas.current, image, crop);
  }, [open, image, crop]);

  return <>
    <div className={styles.upload}>
      <button type="button" ref={trigger} className={styles.photoButton} disabled={disabled || loading} aria-label="上传或更换头像" onClick={() => input.current?.click()}>
        <UserAvatar name={name} kind={kind} image={value} size={112} />
      </button><span className={styles.camera}><Camera size={15} aria-hidden /></span>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (event) => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (!file) return;
        const id = ++request.current;
        setLoading(true); setError("");
        try {
          const next = await loadAvatarFile(file);
          if (id !== request.current) { URL.revokeObjectURL(next.src); return; }
          setImage(next); setCrop(INITIAL_CROP); setOpen(true);
        } catch (cause: unknown) { if (id === request.current) setError(cause instanceof Error ? cause.message : "图片读取失败"); }
        finally { if (id === request.current) setLoading(false); }
      }} />
    </div>
    <span className={styles.photoCaption}>{loading ? "正在读取图片…" : "点击照片，更换头像"}</span>
    {value ? <button type="button" className={styles.remove} disabled={disabled} onClick={() => onChange("")}>移除照片</button> : null}
    {error ? <span className={styles.photoError} role="alert">{error}</span> : null}
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal><Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.dialog} onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
          <Dialog.Title>调整你的头像</Dialog.Title><Dialog.Description>缩放与移动，让照片出现在合适的位置。</Dialog.Description>
          <canvas ref={(node) => { canvas.current = node; if (node && image) drawAvatar(node, image, crop); }} className={styles.crop} width={384} height={384} aria-label="裁切后的头像预览" />
          <div className={styles.sliders}>
            <label>缩放<input type="range" min={1} max={3} step={.01} value={crop.zoom} onChange={(event) => setCrop({ ...crop, zoom: Number(event.target.value) })} /></label>
            <label>左右<input type="range" min={0} max={100} value={crop.x} onChange={(event) => setCrop({ ...crop, x: Number(event.target.value) })} /></label>
            <label>上下<input type="range" min={0} max={100} value={crop.y} onChange={(event) => setCrop({ ...crop, y: Number(event.target.value) })} /></label>
          </div>
          <div className={styles.dialogActions}><Dialog.Close asChild><button type="button" className={`${styles.button} ${styles.quiet}`}>取消</button></Dialog.Close><button type="button" className={styles.button} onClick={() => {
            if (!canvas.current) return;
            const result = canvas.current.toDataURL("image/jpeg", .86);
            if (result.length > 240_023) { setError("这张图片处理后仍过大，请换一张。"); setOpen(false); return; }
            onChange(result); setOpen(false);
          }}><Check size={14} aria-hidden />使用这张照片</button></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
