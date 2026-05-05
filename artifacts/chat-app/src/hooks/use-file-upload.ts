import { useState } from "react";

const API_BASE = "/api";

export interface UploadResult {
  objectPath: string;
  fileName: string;
  fileMimeType: string;
  fileSize: number;
}

export function useFileUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const uploadFile = async (file: File): Promise<UploadResult> => {
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const token = localStorage.getItem("chatsphere_token");

      // Step 1: Request a presigned upload URL
      const urlRes = await fetch(`${API_BASE}/storage/uploads/request-url`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          name: file.name,
          size: file.size,
          contentType: file.type || "application/octet-stream",
        }),
      });

      if (!urlRes.ok) {
        const err = await urlRes.json().catch(() => ({ error: "Upload failed" }));
        throw new Error((err as any).error ?? "Failed to get upload URL");
      }

      const { uploadURL, objectPath } = await urlRes.json() as { uploadURL: string; objectPath: string };

      // Step 2: Upload file directly to GCS presigned URL using XHR for progress
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", uploadURL);
        xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            setUploadProgress(Math.round((e.loaded / e.total) * 100));
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Upload failed with status ${xhr.status}`));
          }
        };

        xhr.onerror = () => reject(new Error("Upload network error"));
        xhr.send(file);
      });

      setUploadProgress(100);

      return {
        objectPath,
        fileName: file.name,
        fileMimeType: file.type || "application/octet-stream",
        fileSize: file.size,
      };
    } finally {
      setIsUploading(false);
    }
  };

  return { uploadFile, isUploading, uploadProgress };
}
