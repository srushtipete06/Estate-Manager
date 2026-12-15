import { useState } from "react";
import api from "../api/axios";

const desktop = import.meta.env.VITE_DESKTOP === "true";

export default function FileUpload({
  onUploaded,
}: {
  onUploaded: (data: { url: string; fileName: string }) => void;
}) {
  const [loading, setLoading] = useState(false);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;

    try {
      setLoading(true);

      if (desktop) {
        const form = new FormData();
        form.append("file", file);
        const res = await api.post("/upload", form);
        onUploaded({
          url: res.data.url,
          fileName: res.data.fileName || file.name,
        });
      } else {
        const { ref, uploadBytes, getDownloadURL } = await import(
          "firebase/storage"
        );
        const { storage } = await import("../firebase");
        const fileRef = ref(storage, `documents/${Date.now()}-${file.name}`);
        await uploadBytes(fileRef, file);
        const url = await getDownloadURL(fileRef);
        onUploaded({
          url,
          fileName: file.name,
        });
      }

      alert("Upload successful");
    } catch (err) {
      console.error(err);
      alert("Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <input type="file" onChange={handleUpload} />

      {loading && <p>Uploading...</p>}
    </div>
  );
}
