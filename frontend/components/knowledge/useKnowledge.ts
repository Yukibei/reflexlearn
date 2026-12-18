"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { getDocument, getDocuments, type DocumentDetail, type DocumentRecord, type DocumentUpdate } from "@/lib/knowledge/api";

export function useKnowledge(token: string, initialDocument: string) {
  const [items, setItems] = useState<DocumentRecord[]>([]);
  const [selected, setSelected] = useState(initialDocument);
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [revision, setRevision] = useState(0);
  const sequence = useRef(0);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setError("");
    try {
      const result = await getDocuments(token);
      if (sequence.current !== request) return;
      setItems(result);
    } catch (cause: unknown) {
      if (sequence.current === request) setError(getErrorMessage(cause));
    } finally { if (sequence.current === request) setLoading(false); }
  }, [token]);

  useEffect(() => {
    setItems([]); setLoading(true); setDetail(null);
    void reload();
    return () => { sequence.current += 1; };
  }, [reload]);

  const pending = items.some((item) => item.status === "processing" || item.status === "queued");
  useEffect(() => {
    if (!pending) return;
    const interval = window.setInterval(() => { if (!document.hidden) void reload(); }, 5000);
    return () => window.clearInterval(interval);
  }, [pending, reload]);

  const status = items.find((item) => item.doc_id === selected)?.status;
  useEffect(() => {
    setDetail((current) => current?.doc_id === selected ? current : null); setDetailError("");
    if (!selected) { setReading(false); return; }
    const controller = new AbortController();
    setReading(true);
    getDocument(token, selected, controller.signal).then((result) => {
      if (!controller.signal.aborted) setDetail(result);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setDetailError(getErrorMessage(cause));
    }).finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [token, selected, status, revision]);

  const update = (value: DocumentUpdate) => {
    setDetail((current) => current?.doc_id === value.doc_id ? { ...current, ...value } : current);
    setItems((current) => current.map((item) => item.doc_id === value.doc_id ? { ...item, ...value } : item));
  };
  return { items, selected, setSelected, detail, loading, reading, error, detailError, reload, update,
    retryDetail: () => setRevision((value) => value + 1) };
}
